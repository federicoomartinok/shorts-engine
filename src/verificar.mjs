import { readFileSync,renameSync } from 'node:fs'
import { dirname } from 'node:path'
import { hash } from '../scripts/reglas.mjs'
import { comparar,CELDA } from './firma.mjs'
import { FORMATOS,marcasDemo } from './formatos.mjs'
import { comprobarVoz,desvioMaximo } from './voz.mjs'
import { FPS,porCuadro } from './reloj.mjs'
import { LUFS,TOLERANCIA_LUFS,PICO } from './volumen.mjs'
import { proceso, ffprobe, etapaAudio } from './proceso.mjs'
import { patron } from './audio.mjs'

function exigir(ok,motivo) {
  if (!ok) throw Error('QA '+motivo)
}

// Lo esperado sale de la línea compuesta: tamaño, fps y cantidad de cuadros.
export function pistas({streams,frames},linea) {
  const {ancho,alto}=FORMATOS[linea.formato], {cuadros,fps}=linea
  exigir(FPS.includes(fps),'fps fuera de la lista '+fps)
  const paso=porCuadro(fps), total=cuadros*paso
  const v=streams.find(s=>s.codec_type==='video')
  const a=streams.find(s=>s.codec_type==='audio')
  exigir(streams.length===2 && a && v,'dos pistas')
  exigir(v.codec_name==='h264' && v.width===ancho && v.height===alto &&
    v.pix_fmt==='yuv420p' && v.avg_frame_rate===fps+'/1','formato de video')
  exigir(a.codec_name==='aac' && +a.sample_rate===48000 && a.channels===1,'formato de audio')
  exigir(v.color_range==='tv' && [v.color_space,v.color_transfer,v.color_primaries]
    .every(x=>x==='bt709'),'color')
  for(const s of [v,a]) {
    const [num,den]=s.time_base.split('/').map(Number)
    const lista=frames.filter(f=>f.stream_index===s.index)
    exigir(s.start_pts===0 && s.duration_ts*num*fps===cuadros*den,'inicio o fin '+s.codec_type)
    if (s===v) exigir(lista.length===cuadros,'cuadros')
    let muestra=0
    for(const f of lista) {
      exigir(f.pts*num*48000===muestra*den,'PTS '+s.codec_type)
      muestra+=s===v?paso:f.nb_samples
    }
    // AAC puede entregar relleno en el último bloque de 1024 muestras.
    exigir(muestra>=total && muestra-total<(s===a?1024:1),'fin decodificado')
  }
}

export function nivel(log,objetivo=LUFS) {
  const resumen=log.slice(log.lastIndexOf('Summary:'))
  const lufs=Number(resumen.match(/I:\s*([-\d.]+) LUFS/)?.[1])
  const pico=Number(resumen.match(/Peak:\s*([-\d.]+) dB/)?.[1])
  exigir(Math.abs(lufs-objetivo)<=TOLERANCIA_LUFS,'LUFS '+lufs+' con objetivo '+objetivo)
  exigir(pico<=PICO,'pico '+pico)
  return {lufs,pico}
}

// Correlación normalizada del comienzo del chirrido. Se explora cada muestra
// en cuatro cuadros a cada lado y se descartan máximos ambiguos.
export function localizar(audio,k,centro) {
  const ref=patron(k,9600)
  let energia=0
  for(let j=0;j<ref.length;j+=8) energia+=ref[j]**2
  const valores=[]
  let mejor=-1, offset=0
  for(let i=-6400;i<=6400;i++) {
    let suma=0,potencia=0
    for(let j=0;j<ref.length;j+=8) {
      const x=audio[centro+i+j]
      suma+=x*ref[j]
      potencia+=x*x
    }
    const r=suma/Math.sqrt(energia*potencia||1)
    valores.push(r)
    if (r>mejor) {mejor=r; offset=i}
  }
  exigir(mejor>0.75 && !valores.some((v,i)=>Math.abs(i-6400-offset)>800 && v>mejor*0.85),
    'INCONCLUSA ráfaga '+k)
  return centro+offset
}

// Solo para la demo: tres ráfagas conocidas con su marca visual.
export function sincronia(audio,luma,esperadas=marcasDemo(30),cuadros=360,fps=30) {
  const paso=porCuadro(fps), tope=desvioMaximo(fps)
  const marcas=[]
  exigir(luma.length===cuadros,'INCONCLUSA luminancia')
  luma.forEach((y,i)=>{if(y>180) marcas.push(i)})
  exigir(marcas.length===esperadas.length,'INCONCLUSA marcas')
  return esperadas.map((f,k)=>{
    const muestra=localizar(audio,k,f*paso)
    const desvio=muestra/paso-marcas[k]
    exigir(marcas[k]===f && Math.abs(muestra-marcas[k]*paso)<=tope,'SINCRONIA '+f+' desvío '+desvio)
    return desvio
  })
}

export async function inspeccionar(ruta) {
  const {datos}=await proceso('sondeo',['-v','error','-show_streams','-show_frames',
    '-show_entries','frame=stream_index,pts,nb_samples:stream:format_tags=comment','-of','json',ruta],{bin:ffprobe()})
  return JSON.parse(datos)
}

// Lo que la composición declaró haber producido junto al candidato.
function compuesto(dir) {
  const linea=JSON.parse(readFileSync(dir+'/linea.json'))
  const firmas=readFileSync(dir+'/firmas.bin')
  exigir(hash(firmas)===linea.hashFirmas,'IMAGEN firmas de otra composición')
  const mezcla=dir+'/mezcla.wav'
  exigir(hash(readFileSync(mezcla))===linea.hashAudio,'AUDIO mezcla de otra composición')
  return {linea,firmas,mezcla}
}

const flotantes=b=>new Float32Array(b.buffer,b.byteOffset,b.length/4)

// Cada frase va de su primera palabra al final de la última.
const frases=linea=>linea.escenas.map(e=>({id:e.id,desde:e.voz[0].muestra,
  hasta:e.voz.at(-1).muestra+e.voz.at(-1).largo}))

export async function verificar(ruta,dir=dirname(ruta),corrida) {
  // Tras verificar PTS desde cero y continuidad, cada índice corresponde
  // a su instante de presentación. No se duplican ni eliminan cuadros.
  const sondeo=await inspeccionar(ruta)
  exigir(!corrida || sondeo.format?.tags?.comment===corrida,'candidato de otra corrida')
  const {linea,firmas,mezcla}=compuesto(dir)
  pistas(sondeo,linea)
  const {ancho,alto}=FORMATOS[linea.formato], marca=FORMATOS[linea.formato].marca(linea.zona)
  const entrada=['-hide_banner','-copyts','-i',ruta]
  const {log}=await etapaAudio('volumen',[...entrada,'-vn','-af','ebur128=peak=true','-f','null','-'])
  const niveles=nivel(log,linea.lufs)
  const pcm=await proceso('audio',[...entrada,'-vn','-f','f32le','-'])
  const audio=flotantes(pcm.datos)
  let desvios=[]
  if (linea.marcas.length) {
    const y=await proceso('marcas',[...entrada,'-an','-vf',
      'crop=48:48:'+(marca.x+8)+':'+(marca.y+8)+',extractplanes=y,scale=1:1:flags=area',
      '-fps_mode','passthrough','-f','rawvideo','-'])
    desvios=sincronia(audio,y.datos,linea.marcas,linea.cuadros,linea.fps)
  }
  const esperado=await proceso('mezcla',['-hide_banner','-i',mezcla,'-f','f32le','-'])
  const voz=comprobarVoz(audio,flotantes(esperado.datos),frases(linea),linea.fps)
  const vistas=await proceso('firmas',[...entrada,'-an','-vf','extractplanes=y,scale='+ancho/CELDA+':'+alto/CELDA+':flags=area',
    '-fps_mode','passthrough','-f','rawvideo','-'])
  const peorNivel=comparar(firmas,vistas.datos,linea.cuadros,linea.fps)
  return {cuadros:linea.cuadros,...niveles,desvios,peorNivel,...voz}
}

export async function publicar(dir,corrida) {
  const candidato=dir+'/salida.part.mp4'
  const informe=await verificar(candidato,dir,corrida)
  try { renameSync(candidato,dir+'/salida.mp4') }
  catch (e) { throw Error('No se pudo reemplazar el máster. Se conserva '+candidato+' '+e.code) }
  return informe
}
