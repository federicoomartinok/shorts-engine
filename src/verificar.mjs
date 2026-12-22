import { error, inesperado } from './errores.mjs'
import { readFileSync,renameSync } from 'node:fs'
import { dirname } from 'node:path'
import { huella } from './huella.mjs'
import { comparar,lector,TAM } from './firma.mjs'
import { bandas,VENTANA,frases,desvioMaximo } from './voz.mjs'
import { proceso, etapaAudio } from './proceso.mjs'
import { FPS,porCuadro } from './reloj.mjs'
import { LUFS,TOLERANCIA_LUFS,PICO } from './volumen.mjs'
import { FORMATOS,marcasDemo } from './formatos.mjs'
import { patron } from './audio.mjs'

function exigir(ok,motivo,codigo,datos) {
  if (!ok) throw error(codigo,datos,'QA '+motivo)
}

// Side data que cambia cómo se muestra la imagen sin tocar los cuadros.
const PRESENTACION=['Display Matrix','Stereo 3D','Spherical Mapping','Frame Cropping']

// Lo esperado sale de la línea compuesta: tamaño, fps y cantidad de cuadros.
export function pistas({streams,frames},linea) {
  const {ancho,alto}=FORMATOS[linea.formato], {cuadros,fps}=linea
  exigir(FPS.includes(fps),'fps fuera de la lista '+fps,'VIDEO_FPS',{fps,lista:FPS.join(", ")})
  const paso=porCuadro(fps), total=cuadros*paso
  const v=streams.find(s=>s.codec_type==='video')
  const a=streams.find(s=>s.codec_type==='audio')
  exigir(streams.length===2 && a && v,'dos pistas','PISTAS_INVALIDAS',{n:streams.length})
  exigir(v.codec_name==='h264' && v.width===ancho && v.height===alto &&
    v.pix_fmt==='yuv420p' && v.avg_frame_rate===fps+'/1','formato de video',
    'VIDEO_FORMATO',{ancho,alto,fps,formato:[v.codec_name,v.width,v.height,v.avg_frame_rate,v.pix_fmt].join(' ')})
  // Sin declarar (ausente o 0:1) se reproduce como 1:1.
  exigir([undefined,'0:1','1:1'].includes(v.sample_aspect_ratio),'aspecto '+v.sample_aspect_ratio,
    'VIDEO_ASPECTO',{aspecto:v.sample_aspect_ratio})
  exigir(!v.side_data_list?.some(d=>PRESENTACION.includes(d.side_data_type)),'orientación o recorte','VIDEO_RECORTADO')
  exigir(a.codec_name==='aac' && +a.sample_rate===48000 && a.channels===1,'formato de audio',
    'AUDIO_FORMATO',{formato:[a.codec_name,a.sample_rate,a.channels].join(' ')})
  exigir(v.color_range==='tv' && [v.color_space,v.color_transfer,v.color_primaries]
    .every(x=>x==='bt709'),'color','VIDEO_COLOR')
  for(const s of [v,a]) {
    const [num,den]=s.time_base.split('/').map(Number)
    const lista=frames.filter(f=>f.stream_index===s.index)
    exigir(s.start_pts===0 && s.duration_ts*num*fps===cuadros*den,'inicio o fin '+s.codec_type,
      'PISTA_TIEMPO',{pista:s.codec_type,inicio:s.start_pts,duracion:s.duration_ts,fin:cuadros*den/(fps*num)})
    if (s===v) exigir(lista.length===cuadros,'cuadros','VIDEO_CUADROS',{n:lista.length,cuadros})
    let muestra=0
    for(const f of lista) {
      exigir(f.pts*num*48000===muestra*den,'PTS '+s.codec_type,
        'PISTA_PTS',{pista:s.codec_type,pts:f.pts,esperado:muestra*den/(48000*num)})
      muestra+=s===v?paso:f.nb_samples
    }
    // AAC puede entregar relleno en el último bloque de 1024 muestras.
    exigir(muestra>=total && muestra-total<(s===a?1024:1),'fin decodificado',
      'PISTA_FIN',{n:muestra,pista:s.codec_type,total,extra:s===a?1023:0})
  }
}

export function nivel(log,objetivo=LUFS) {
  const resumen=log.slice(log.lastIndexOf('Summary:'))
  const lufs=Number(resumen.match(/I:\s*([-\d.]+) LUFS/)?.[1])
  const pico=Number(resumen.match(/Peak:\s*([-\d.]+) dB/)?.[1])
  exigir(Math.abs(lufs-objetivo)<=TOLERANCIA_LUFS,'LUFS '+lufs+' con objetivo '+objetivo,
    'VOLUMEN_INVALIDO',{lufs,objetivo,margen:TOLERANCIA_LUFS})
  exigir(pico<=PICO,'pico '+pico,'PICO_ALTO',{pico,max:PICO})
  return {lufs,pico}
}

// Correlación normalizada del comienzo del chirrido. Se explora cada muestra
// en cuatro cuadros a cada lado y se descartan máximos ambiguos.
export function localizar(audio,k,centro,margen=4*porCuadro(30)) {
  const ref=patron(k,9600)
  let energia=0
  for(let j=0;j<ref.length;j+=8) energia+=ref[j]**2
  const valores=[]
  let mejor=-1, offset=0
  for(let i=-margen;i<=margen;i++) {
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
  exigir(mejor>0.75 && !valores.some((v,i)=>Math.abs(i-margen-offset)>800 && v>mejor*0.85),
    'INCONCLUSA ráfaga '+k,'RAFAGA_AMBIGUA',{k,mejor})
  return centro+offset
}

export function sincronia(audio,luma,marcas,cuadros,fps=30) {
  const paso=porCuadro(fps)
  return sincronizar(luma,marcas??marcasDemo(fps),cuadros??12*fps,fps,(k,f)=>localizar(audio,k,f*paso,4*paso))
}

function sincronizar(luma,marcasVideo,cuadros,fps,posicion) {
  const paso=porCuadro(fps)
  const marcas=[]
  exigir(luma.length===cuadros,'INCONCLUSA luminancia','LUMINANCIA_INCOMPLETA',{n:luma.length,cuadros})
  luma.forEach((y,i)=>{if(y>180) marcas.push(i)})
  exigir(marcas.length===marcasVideo.length,'INCONCLUSA marcas',
    'MARCAS_INVALIDAS',{n:marcas.length,total:marcasVideo.length})
  return marcasVideo.map((f,k)=>{
    const muestra=posicion(k,f)
    const desvio=muestra/paso-marcas[k]
    exigir(marcas[k]===f && Math.abs(muestra-marcas[k]*paso)<=desvioMaximo(fps),'SINCRONIA '+f+' desvío '+desvio,
      'SINCRONIA_INVALIDA',{f,marca:marcas[k],delta:muestra-marcas[k]*paso,max:desvioMaximo(fps)})
    return desvio
  })
}

export async function inspeccionar(ruta,config={}) {
  const {datos}=await proceso('sondeo',['-v','error','-show_streams','-show_frames',
    '-show_entries','frame=stream_index,pts,nb_samples:stream:format_tags=comment','-of','json',ruta],{...config,bin:config.ffprobe??'ffprobe'})
  return JSON.parse(datos)
}

// Lo que la composición declaró haber producido junto al candidato.
async function compuesto(dir,corrida) {
  const linea=JSON.parse(readFileSync(dir+'/linea.json'))
  exigir(!corrida || linea.corrida===corrida,'línea de otra corrida','LINEA_AJENA')
  const firmas=dir+'/firmas.bin'
  exigir(await huella(firmas)===linea.hashFirmas,'IMAGEN firmas de otra composición','FIRMAS_AJENAS')
  const mezcla=dir+'/mezcla.wav'
  exigir(await huella(mezcla)===linea.hashAudio,'AUDIO mezcla de otra composición','MEZCLA_AJENA')
  return {linea,firmas,mezcla}
}

// Solo se guardan los cuatro cuadros de margen y el patrón de cada marca.
function analizador({escenas,marcas:marcasVideo,cuadros,fps}) {
  const paso=porCuadro(fps), margen=4*paso
  const voz=frases(escenas,fps)
  const ventanas=marcasVideo.map(()=>new Float32Array(margen*2+9600))
  const error=bandas()
  let muestra=0
  return {
    recibir(b) {
      const pares=new Float32Array(b.buffer,b.byteOffset,b.length/4)
      error.medir(pares)
      voz.medir(pares)
      marcasVideo.forEach((f,k)=>{
        const base=f*paso-margen
        const fin=Math.min(muestra+pares.length/2,base+ventanas[k].length)
        for(let j=Math.max(base,muestra);j<fin;j++) ventanas[k][j-base]=pares[2*(j-muestra)]
      })
      muestra+=pares.length/2
    },
    terminar(luma) {
      exigir(muestra===cuadros*paso,'AUDIO cantidad de muestras','AUDIO_MUESTRAS',{muestra,total:cuadros*paso})
      const desvios=!marcasVideo.length ? [] : sincronizar(luma,marcasVideo,cuadros,fps,(k,f)=>localizar(ventanas[k],k,margen,margen)+f*paso-margen)
      if(!marcasVideo.length) voz.terminar()
      const maximos=error.terminar()
      if(marcasVideo.length) voz.terminar()
      return {desvios,bandas:maximos}
    }
  }
}

// Los cuadros del video, cada uno reducido a las celdas de su firma.
export function vistas(ruta,formato,recibir,config={}) {
  const {ancho,alto}=FORMATOS[formato]
  return proceso('firmas',['-hide_banner','-copyts','-i',ruta,'-an','-vf','scale='+ancho/8+':'+alto/8+':flags=area:in_h_chr_pos=128:in_v_chr_pos=128,format=yuv444p',
    '-fps_mode','passthrough','-f','rawvideo','-'],{...config,bloque:TAM,recibir})
}

export async function verificar(ruta,dir=dirname(ruta),corrida,config={}) {
  // Tras verificar PTS desde cero y continuidad, cada índice corresponde
  // a su instante de presentación. No se duplican ni eliminan cuadros.
  const sondeo=await inspeccionar(ruta,config)
  exigir(!corrida || sondeo.format?.tags?.comment===corrida,'candidato de otra corrida','VIDEO_AJENO')
  const {linea,firmas,mezcla}=await compuesto(dir,corrida)
  pistas(sondeo,linea)
  const {ancho,marca}=FORMATOS[linea.formato]
  const {x,y}=marca(linea.zona)
  const entrada=['-hide_banner','-copyts','-i',ruta]
  const {log}=await etapaAudio('volumen',[...entrada,'-vn','-af','ebur128=peak=true','-f','null','-'],config)
  const niveles=nivel(log,linea.lufs)
  const audio=analizador(linea)
  await proceso('mezcla',[...entrada,'-i',mezcla,'-filter_complex',
    '[0:a][1:a]amerge=inputs=2','-vn','-f','f32le','-'],{...config,bloque:VENTANA*8,cola:(linea.cuadros*porCuadro(linea.fps)%VENTANA)*8,recibir:audio.recibir})
  const marcas=linea.marcas.length && await proceso('marcas',[...entrada,'-an','-vf','crop=48:48:'+(x+8)+':'+(y+8)+',extractplanes=y,scale=1:1:flags=area',
    '-fps_mode','passthrough','-f','rawvideo','-'],config)
  const sonido=audio.terminar(marcas.datos)
  const referencia=lector(firmas)
  try {
    const imagen=comparar(referencia,linea.cuadros,ancho/8,linea.fps,linea.escenas.filter(e=>e.movimiento))
    await vistas(ruta,linea.formato,imagen.recibir,config)
    return {cuadros:linea.cuadros,...niveles,...sonido,imagen:imagen.terminar(),orden:imagen.orden()}
  } finally { referencia.cerrar() }
}

export async function publicar(dir,corrida,config) {
  const candidato=dir+'/salida.part.mp4'
  // La verificación abre el candidato varias veces por su ruta.
  const antes=await huella(candidato)
  const informe=await verificar(candidato,dir,corrida,config)
  exigir(await huella(candidato)===antes,'candidato cambió durante la verificación','VIDEO_MODIFICADO')
  try { renameSync(candidato,dir+'/salida.mp4') }
  catch (e) { throw inesperado(e,'No se pudo reemplazar el máster. Se conserva '+candidato+' '+e.code) }
  return informe
}
