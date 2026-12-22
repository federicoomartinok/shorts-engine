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
    const {datos}=await proceso('sondeo',['-v','error','-select_streams','v:0','-show_entries',
      'stream=width,height,avg_frame_rate,color_space,color_range:stream_side_data=rotation:format=duration',
      '-of','json',ruta],{...config,bin:config.ffprobe??'ffprobe',alAvanzar:undefined})
    sondeo=JSON.parse(datos)
  } catch(e) {
    if (e.codigo==='PROGRAMA_AUSENTE' || e.name==='AbortError') throw e
    return {codigo:'CLIP_ILEGIBLE'}
  }
  const v=sondeo.streams?.[0], duracion=Number(sondeo.format?.duration)
  const fps=razon(v?.avg_frame_rate)
  if (!v || !(v.width>0 && v.height>0 && duracion>0 && fps>0)) return {codigo:'CLIP_ILEGIBLE'}
  // FFmpeg endereza el clip al decodificar: las medidas son las que se ven.
  const girado=Math.abs(Number(v.side_data_list?.find(d=>d.rotation!==undefined)?.rotation??0))%180===90
  const [ancho,alto]=girado ? [v.height,v.width] : [v.width,v.height]
  const ficha={sha256:await huellaDe(ruta),ancho,alto,duracion,fps:Math.round(fps*1000)/1000,
    // Sin color declarado, lo usual: BT.709 desde 720 líneas y BT.601 por debajo.
    matriz:['bt709','bt470bg','smpte170m'].includes(v.color_space) ? v.color_space : alto>=720 ? 'bt709' : 'smpte170m',
    rango:v.color_range==='pc' ? 'pc' : 'tv'}
  archivos.set(ficha,{ruta,bytes:dato.size,mtime:dato.mtimeMs,ffmpeg:config.ffmpeg,signal:config.signal,plazo:config.plazo})
  return ficha
}

// Los clips que nombran los fondos del guion, una vez cada uno.
export async function cargarClips(datos,modulos=MODULOS,rutas={},dir,config={}) {
  const usados=new Map(), errores=[]
  let encontrar
  for (const {id,anim,parametros} of datos.escenas) {
    const nombres=new Set(datos.salidas.flatMap(s=>
      (modulos[anim].fondo?.(parametros,s.formato)??[]).map(p=>p.clip).filter(c=>c!==undefined)))
    for (const clip of nombres) {
      encontrar??=dir ? buscar(dir) : nombre=>({ruta:Object.hasOwn(rutas,nombre)?rutas[nombre]:undefined})
      if (!usados.has(clip)) usados.set(clip,await leer(encontrar(clip),config))
      const {codigo,...detalle}=usados.get(clip)
      if (codigo) errores.push(diagnostico(codigo,{escena:id,clip,...detalle}))
    }
  }
  if (errores.length) throw conjunto(errores)
  if (usados.size) {
    datos.clips=Object.fromEntries(usados)
    datos.huella=hash(JSON.stringify([datos.huella,datos.clips]))
  }
  return datos
}

// Los argumentos de FFmpeg para sacar cuadros RGBA de un tramo. La entrada se
// busca por tiempo y ese instante queda en cero: el cuadro k sale siempre del
// mismo momento del clip, se lea seguido o se vuelva a abrir más adelante.
export function argumentos(ruta,ficha,{inicio,velocidad,fps,recorte,ancho,alto,ventana,cuadros}) {
  const filtros=['setpts=PTS/'+velocidad,'fps='+fps+':start_time=0',
    ...(recorte ? ['crop='+[recorte.w,recorte.h,recorte.x,recorte.y].join(':')] : []),
    // Sin accurate_rnd y full_chroma_int la conversión a RGB sale dos niveles oscura.
    'scale='+ancho+':'+alto+':flags=bicubic+accurate_rnd+full_chroma_int:in_color_matrix='+ficha.matriz+':in_range='+ficha.rango,'format=rgba',
    'crop='+[ventana.w,ventana.h,ventana.x,ventana.y].join(':'),
    // El último cuadro se repite: el largo lo decide quien pide.
    'tpad=stop_mode=clone:stop=-1']
  return ['-hide_banner','-v','error','-ss',inicio.toFixed(6),'-i',ruta,'-map','0:v:0','-an','-sn',
    '-vf',filtros.join(','),'-frames:v',String(cuadros),'-f','rawvideo','-']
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
        {programa:ffmpeg,paso:'clip decoding',ms:plazo,etapa:'clip'})),plazo) })
      let parte
      try { parte=await Promise.race([partes.next(),vencido]) }
      catch(e) {
        cerrar()
        if (signal?.aborted) throw cancelado(signal,'clip')
        throw e.codigo ? e : error('PROCESO_FALLIDO',{programa:ffmpeg,paso:'clip decoding',etapa:'clip'},'clip '+(fallo?.message??e.message))
      }
      finally { clearTimeout(timer) }
      if (parte.done) {
        cerrar()
        if (signal?.aborted) throw cancelado(signal,'clip')
        const tipo=fallo?.code==='ENOENT' ? 'PROGRAMA_AUSENTE' : 'PROCESO_FALLIDO'
        throw error(tipo,{programa:ffmpeg,paso:'clip decoding',etapa:'clip'},'clip '+(fallo?.message??detalle.trim()))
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
