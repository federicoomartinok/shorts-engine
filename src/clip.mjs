import { spawn } from 'node:child_process'
import { createReadStream, readdirSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { extname, join } from 'node:path'
import { setPriority } from 'node:os'
import { hash } from '../scripts/reglas.mjs'
import { cancelado, comprobar, conjunto, diagnostico, error } from './errores.mjs'
import { proceso } from './proceso.mjs'
import { MODULOS } from './modulos.mjs'

export const carpetaClips=Symbol('clips/')
const EXTENSIONES=/^\.(mp4|mov|m4v|webm|mkv)$/i
// La ficha va a la línea y se guarda. La ruta, el tamaño y con qué abrirlo no.
const archivos=new WeakMap()

function buscar(dir) {
  let lista
  try { lista=readdirSync(dir).sort() }
  catch(e) { return ()=>({codigo:e.code==='ENOENT'?'CLIP_FALTA':'CLIP_ILEGIBLE'}) }
  return nombre=>{
    const candidatas=lista.filter(n=>n.slice(0,n.length-extname(n).length)===nombre)
    const admitidas=candidatas.filter(n=>EXTENSIONES.test(extname(n)))
    if (admitidas.length>1) return {codigo:'CLIP_REPETIDO',archivos:admitidas.join(', ')}
    if (admitidas.length) return {ruta:join(dir,admitidas[0])}
    return {codigo:'CLIP_FALTA',archivos:candidatas.join(', ')}
  }
}

function huellaDe(ruta) {
  return new Promise((resolve,reject)=>{
    const h=createHash('sha256')
    createReadStream(ruta).on('data',b=>h.update(b)).on('error',reject).on('end',()=>resolve(h.digest('hex')))
  })
}

const micros=s=>Math.round(s*1e6)/1e6
const razon=texto=>{
  const [n,d=1]=String(texto).split('/').map(Number)
  return n/d
}

// Lo que hace falta saber de un clip antes de pedirle cuadros.
async function leer({ruta,codigo,archivos:nombres},config) {
  if (!ruta) return {codigo:codigo??'CLIP_FALTA',archivos:nombres}
  let dato
  try { dato=statSync(ruta) } catch { return {codigo:'CLIP_FALTA'} }
  let sondeo
  try {
    // Los paquetes dicen dónde está el último cuadro: la duración del archivo es
    // la de su pista más larga, que suele ser el sonido.
    const {datos}=await proceso('sondeo',['-v','error','-select_streams','v:0','-show_entries',
      'packet=pts_time,duration_time:stream=width,height,avg_frame_rate,time_base,sample_aspect_ratio,'+
      'color_space,color_transfer,color_primaries,color_range:stream_side_data=rotation:format=start_time',
      '-of','json',ruta],{...config,bin:config.ffprobe??'ffprobe',alAvanzar:undefined})
    sondeo=JSON.parse(datos)
  } catch(e) {
    if (e.codigo==='PROGRAMA_AUSENTE' || e.name==='AbortError') throw e
    return {codigo:'CLIP_ILEGIBLE'}
  }
  const v=sondeo.streams?.[0], fps=razon(v?.avg_frame_rate)
  // FFmpeg cuenta el tiempo desde el comienzo del archivo.
  const arranque=Number(sondeo.format?.start_time)||0
  let fin=-Infinity, paso
  for (const p of sondeo.packets??[]) {
    const t=Number(p.pts_time)
    if (t>fin) [fin,paso]=[t,Number(p.duration_time)]
  }
  const ultimo=micros(fin-arranque)
  // El mayor tiempo entre dos cuadros seguidos: hay clips que solo guardan los cambios.
  const tiempos=(sondeo.packets??[]).map(p=>Number(p.pts_time)).filter(Number.isFinite).sort((a,b)=>a-b)
  const hueco=micros(tiempos.reduce((m,t,i)=>i ? Math.max(m,t-tiempos[i-1]) : m,0))
  if (!v || !(v.width>0 && v.height>0 && ultimo>=0 && fps>0)) return {codigo:'CLIP_ILEGIBLE'}
  if (v.color_space?.startsWith('bt2020') || v.color_primaries==='bt2020' ||
    ['smpte2084','arib-std-b67'].includes(v.color_transfer)) return {codigo:'CLIP_HDR'}
  // Con píxeles no cuadrados el clip se estira a como se ve.
  const pixel=razon(String(v.sample_aspect_ratio??'1').replace(':','/'))
  const estirado=pixel>0 && Math.abs(pixel-1)>1e-3
  const [w,h]=!estirado ? [v.width,v.height] : pixel>1 ? [Math.round(v.width*pixel),v.height] : [v.width,Math.round(v.height/pixel)]
  // FFmpeg endereza el clip al decodificar: las medidas son las que se ven.
  const girado=Math.abs(Number(v.side_data_list?.find(d=>d.rotation!==undefined)?.rotation??0))%180===90
  const [ancho,alto]=girado ? [h,w] : [w,h]
  const [num,den]=String(v.time_base).split('/').map(Number)
  // duracion es hasta donde hay imagen y ultimo, el momento del último cuadro.
  const ficha={sha256:await huellaDe(ruta),ancho,alto,duracion:micros(ultimo+(paso>0 ? paso : 1/fps)),ultimo,
    fps:Math.round(fps*1000)/1000,...(estirado && {estirado}),...(hueco>MARGEN/2 && {hueco}),
    ...(num>0 && den>0 && {base:[num,den],arranque:Math.round(arranque*1e6)}),
    // Sin color declarado, lo usual: BT.709 desde 720 líneas y BT.601 por debajo.
    matriz:['bt709','bt470bg','smpte170m'].includes(v.color_space) ? v.color_space : alto>=720 ? 'bt709' : 'smpte170m',
    rango:v.color_range==='pc' ? 'pc' : 'tv'}
  archivos.set(ficha,{ruta,bytes:dato.size,mtime:dato.mtimeMs,ffmpeg:config.ffmpeg,signal:config.signal,plazo:config.plazo})
  return ficha
}

// How many clips are probed at once.
const PROBES_AT_ONCE=4
// Runs run over the list in order, at most n at once. After a failure nothing else starts;
// it waits for what is running and throws the failure that comes first in the list, the one
// that would come out going one at a time.
async function atMost(n,list,run) {
  const results=[], failures=[]
  let next=0
  await Promise.all(Array.from({length:Math.min(n,list.length)},async()=>{
    while (!failures.length && next<list.length) {
      const i=next++
      try { results[i]=await run(list[i]) }
      catch(e) { failures[i]=e }
    }
  }))
  const [failure]=Object.values(failures)
  if (failure) throw failure
  return results
}

// Los clips que nombran los fondos del guion, una vez cada uno.
export async function cargarClips(datos,modulos=MODULOS,rutas={},dir,config={}) {
  const asked=datos.escenas.flatMap(({id,anim,parametros})=>{
    const nombres=new Set(datos.salidas.flatMap(s=>
      (modulos[anim].fondo?.(parametros,s.formato)??[]).map(p=>p.clip).filter(c=>c!==undefined)))
    return [...nombres].map(clip=>({id,clip}))
  })
  const names=[...new Set(asked.map(p=>p.clip))]
  const encontrar=names.length && (dir ? buscar(dir) : nombre=>({ruta:Object.hasOwn(rutas,nombre)?rutas[nombre]:undefined}))
  const found=await atMost(PROBES_AT_ONCE,names,clip=>leer(encontrar(clip),config))
  const usados=new Map(names.map((clip,i)=>[clip,found[i]])), errores=[]
  for (const {id,clip} of asked) {
    const {codigo,...detalle}=usados.get(clip)
    if (codigo) errores.push(diagnostico(codigo,{escena:id,clip,...detalle}))
  }
  if (errores.length) throw conjunto(errores)
  if (usados.size) {
    datos.clips=Object.fromEntries(usados)
    datos.huella=hash(JSON.stringify([datos.huella,datos.clips]))
  }
  return datos
}

// Cuántos segundos antes del cuadro pedido se empieza a decodificar al reabrir.
// Si el clip tiene cuadros más separados que la mitad de esto, se suma esa separación.
const MARGEN=1
// El paso de microsegundos a unidades de la pista, con el redondeo de FFmpeg.
const unidades=(us,[num,den])=>Math.sign(us)*Math.round(Math.abs(us)*den/(num*1e6))

// Los argumentos de FFmpeg para sacar cuadros RGBA de un tramo, desde su cuadro
// salto. El cuadro k sale siempre del mismo momento del clip, se lea seguido o
// se vuelva a abrir más adelante: al reabrir se busca un poco antes, se corren
// los tiempos lo mismo que corrió la búsqueda y se descartan los cuadros previos.
export function argumentos(ruta,ficha,{inicio,velocidad,fps,recorte,ancho,alto,ventana,cuadros,salto=0}) {
  const micro=s=>Math.round(s*1e6)
  const pedido=micro(Math.min(inicio+salto*velocidad/fps,ficha.ultimo??ficha.duracion)-MARGEN-(ficha.hueco??0))
  // Sin la unidad de tiempo de la pista se lee desde el inicio del plano.
  const desde=salto && ficha.base && pedido>micro(inicio) ? pedido : micro(inicio)
  const corrido=desde===micro(inicio) ? 0 :
    unidades(desde+ficha.arranque,ficha.base)-unidades(micro(inicio)+ficha.arranque,ficha.base)
  const filtros=[
    // El último cuadro se repite sin fin: el largo lo decide quien pide. Va
    // primero para que a los demás filtros nunca se les termine el clip.
    'tpad=stop_mode=clone:stop=-1',
    ...(ficha.estirado ? ['scale='+ficha.ancho+':'+ficha.alto,'setsar=1'] : []),
    'setpts='+(corrido ? '(PTS+'+corrido+')' : 'PTS')+'/'+velocidad,'fps='+fps+':start_time=0',
    ...(salto ? ['trim=start_frame='+salto] : []),
    ...(recorte ? ['crop='+[recorte.w,recorte.h,recorte.x,recorte.y].join(':')] : []),
    // Sin accurate_rnd y full_chroma_int la conversión a RGB sale dos niveles oscura.
    'scale='+ancho+':'+alto+':flags=bicubic+accurate_rnd+full_chroma_int:in_color_matrix='+ficha.matriz+':in_range='+ficha.rango,'format=rgba',
    'crop='+[ventana.w,ventana.h,ventana.x,ventana.y].join(':')]
  return ['-hide_banner','-v','error','-ss',(desde/1e6).toFixed(6),'-i',ruta,'-map','0:v:0','-an','-sn',
    // Los cuadros salen tal como los deja el filtro. Si FFmpeg los acomoda a un
    // ritmo fijo, tras descartar los previos rellena el hueco repitiendo el primero
    // y los siguientes salen atrasados.
    '-vf',filtros.join(','),'-fps_mode','passthrough','-frames:v',String(cuadros),'-f','rawvideo','-']
}

// Cuadros de un clip, de a uno y en orden. FFmpeg espera mientras nadie pide.
export function abrir(ficha,tramo) {
  const origen=archivos.get(ficha)
  if (!origen) throw error('CLIP_ILEGIBLE',{})
  const {ruta,bytes,mtime,ffmpeg='ffmpeg',signal,plazo=30000}=origen
  comprobar(signal)
  const ahora=statSync(ruta,{throwIfNoEntry:false})
  if (!ahora || ahora.size!==bytes || ahora.mtimeMs!==mtime) throw error('CLIP_MODIFICADO',{})
  const largo=tramo.ventana.w*tramo.ventana.h*4
  const hijo=spawn(ffmpeg,argumentos(ruta,ficha,tramo),{windowsHide:true,stdio:['ignore','pipe','pipe']})
  let detalle='', fallo, cerrado=false
  // Qué clip y qué escena se estaban leyendo, para que el error lo diga.
  const donde={...(tramo.clip!==undefined && {clip:tramo.clip}),...(tramo.escena!==undefined && {escena:tramo.escena})}
  hijo.stderr.on('data',b=>{ detalle=(detalle+b).slice(-4000) })
  hijo.on('error',e=>{ fallo=e })
  if (hijo.pid) {
    try { setPriority(hijo.pid,10) } catch {}
  }
  // Mientras FFmpeg vive tiene abierto el clip: en Windows no se puede borrar ni
  // reemplazar. cerrar espera a que termine.
  const terminado=new Promise(listo=>{
    hijo.once('close',listo)
    hijo.once('error',listo)
  })
  const cerrar=()=>{
    cerrado=true
    signal?.removeEventListener('abort',cerrar)
    hijo.stdout.destroy()
    if (hijo.pid && hijo.exitCode===null && hijo.signalCode===null) hijo.kill('SIGKILL')
    return terminado
  }
  signal?.addEventListener('abort',cerrar)
  const partes=hijo.stdout[Symbol.asyncIterator]()
  let partesLeidas=[], leido=0
  async function siguiente() {
    while (leido<largo) {
      let timer
      const vencido=new Promise((_,reject)=>{ timer=setTimeout(()=>reject(error('PLAZO_VENCIDO',
        {programa:ffmpeg,paso:'clip decoding',ms:plazo,etapa:'clip',...donde})),plazo) })
      let parte
      try { parte=await Promise.race([partes.next(),vencido]) }
      catch(e) {
        cerrar()
        if (signal?.aborted) throw cancelado(signal,'clip')
        throw e.codigo ? e : error('PROCESO_FALLIDO',{programa:ffmpeg,paso:'clip decoding',etapa:'clip',...donde},'clip '+(fallo?.message??e.message))
      }
      finally { clearTimeout(timer) }
      if (parte.done) {
        cerrar()
        if (signal?.aborted) throw cancelado(signal,'clip')
        const tipo=fallo?.code==='ENOENT' ? 'PROGRAMA_AUSENTE' : 'PROCESO_FALLIDO'
        throw error(tipo,{programa:ffmpeg,paso:'clip decoding',etapa:'clip',...donde},'clip '+(fallo?.message??(detalle.trim() || 'FFmpeg ended before giving the frames asked for')))
      }
      partesLeidas.push(parte.value)
      leido+=parte.value.length
    }
    // Una sola copia por cuadro; lo que sobra es el comienzo del siguiente.
    const todo=partesLeidas.length===1 ? partesLeidas[0] : Buffer.concat(partesLeidas,leido)
    partesLeidas=leido>largo ? [todo.subarray(largo)] : []
    leido-=largo
    return todo.subarray(0,largo)
  }
  return {siguiente,cerrar,get cerrado() { return cerrado }}
}
