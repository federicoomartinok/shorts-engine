import { writeFileSync,renameSync } from 'node:fs'
import { huella } from './huella.mjs'
import { dibujante } from './lienzo.mjs'
import { FORMATOS } from './formatos.mjs'
import { firmar,escritor } from './firma.mjs'
import { mezclar } from './audio.mjs'
import { proceso } from './proceso.mjs'

// En FFmpeg 9.1, nmr puede colgarse al salir de un silencio en mono a 192k.
// Correcciones posteriores a 9.1: 72844226eb y 1003be3c6d.
export const audioAAC=Object.freeze(['-c:a','aac','-aac_coder','twoloop','-b:a','192k','-ar','48000'])

export async function componer(l,dir,config={}) {
  const mezcla=await mezclar(l,dir,config)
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
    '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709',
    ...audioAAC,'-metadata','comment='+l.corrida,
    '-movie_timescale','48000',dir+'/salida.part.mp4']
  const firmas=escritor(ruta)
  try { await proceso('CODIFICADOR',args,{...config,cuadros:{total:l.cuadros,dibujar}}) }
  finally { firmas.cerrar() }
  // La línea se escribe al final: solo describe una composición terminada.
  const linea={...l,hashAudio:await huella(mezcla),hashFirmas:await huella(ruta)}
  writeFileSync(dir+'/linea.part.json',JSON.stringify(linea,null,2))
  renameSync(dir+'/linea.part.json',dir+'/linea.json')
}
