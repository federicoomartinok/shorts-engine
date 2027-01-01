import { writeFileSync,renameSync } from 'node:fs'
import { huella } from './huella.mjs'
import { dibujante } from './lienzo.mjs'
import { FORMATOS } from './formatos.mjs'
import { firmar,escritor } from './firma.mjs'
import { mezclar } from './audio.mjs'
import { claves } from './claves.mjs'
import { proceso,modoAAC } from './proceso.mjs'

export async function componer(l,dir,config={},senal) {
  const mezcla=await mezclar(l,dir,config,senal)
  const aac=config.aac??await modoAAC(config)
  const sueltos=await claves(l,config)
  const d=dibujante(l,config.modulos)
  const {ancho,alto}=FORMATOS[l.formato]
  const ruta=dir+'/firmas.bin'
  const dibujar=f=>{
    const rgba=d.dibujar(f).data()
    firmas.guardar(firmar(rgba,ancho))
    return rgba
  }
  // FFmpeg 8 redondea a milésimas la duración de la lista de edición. Con 48000
  // por segundo, múltiplo de los cinco fps, queda exacta en muestras y cuadros.
  const args=['-hide_banner','-y','-f','rawvideo','-pix_fmt','rgba','-s',ancho+'x'+alto,
    '-r',String(l.fps),'-i','pipe:0','-i',mezcla,'-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',
    '-c:v','libx264','-preset','veryfast','-threads:v','4','-crf','16',
    // Sin el filtro de bloques: suaviza el borde de las letras grandes mientras
    // entran, y la verificación rechaza esos cuadros. Más suave (deblock -3:-3)
    // pasa, pero a veces cerca del límite.
    '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709:no-deblock=1',
    ...(sueltos.length ? ['-force_key_frames','expr:'+sueltos.map(f=>'eq(n,'+f+')').join('+')] : []),
    // El AAC de FFmpeg 9.1 falla de dos maneras a 192k en mono. El modo
    // predeterminado puede colgarse al salir del silencio
    // (https://code.ffmpeg.org/FFmpeg/FFmpeg/issues/25580) y -aac_coder fast
    // recorta los graves fuertes. -aac_rc abr no hizo ninguna de las dos.
    '-c:a','aac',...aac,'-b:a','192k','-ar','48000','-metadata','comment='+l.corrida,
    // The index goes before the media, so the file can be read while it arrives.
    // FFmpeg rewrites the file once at the end for this.
    '-movflags','+faststart','-movie_timescale','48000',dir+'/salida.part.mp4']
  const firmas=escritor(ruta)
  const cuadros={total:l.cuadros,dibujar}
  if (l.imagenes || l.clips) cuadros.preparar=f=>d.preparar(l.escenas.find(e=>e.inicio<=f && f<e.fin),f)
  try { await proceso('CODIFICADOR',args,{...config,cuadros}) }
  finally {
    firmas.cerrar()
    await d.cerrar()
  }
  // La línea se escribe al final: solo describe una composición terminada.
  const linea={...l,hashAudio:await huella(mezcla),hashFirmas:await huella(ruta)}
  writeFileSync(dir+'/linea.part.json',JSON.stringify(linea,null,2))
  renameSync(dir+'/linea.part.json',dir+'/linea.json')
}
