import { readFileSync,writeFileSync,renameSync } from 'node:fs'
import { hash } from '../scripts/reglas.mjs'
import { dibujante } from './lienzo.mjs'
import { FORMATOS } from './formatos.mjs'
import { firmar,CELDAS } from './firma.mjs'
import { mezclar } from './audio.mjs'
import { proceso } from './proceso.mjs'

export async function componer(l,dir) {
  const mezcla=await mezclar(l,dir)
  const d=dibujante(l)
  const {ancho,alto}=FORMATOS[l.formato]
  const firmas=Buffer.alloc(l.cuadros*CELDAS)
  const dibujar=f=>{
    const rgba=d.dibujar(f).data()
    firmar(rgba,ancho).copy(firmas,f*CELDAS)
    return rgba
  }
  const args=['-hide_banner','-y','-f','rawvideo','-pix_fmt','rgba','-s',ancho+'x'+alto,
    '-r',String(l.fps),'-i','pipe:0','-i',mezcla,'-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',
    '-c:v','libx264','-preset','veryfast','-threads:v','4','-crf','16',
    '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709',
    '-c:a','aac','-b:a','192k','-ar','48000','-metadata','comment='+l.corrida,dir+'/salida.part.mp4']
  await proceso('CODIFICADOR',args,{cuadros:{total:l.cuadros,dibujar}})
  writeFileSync(dir+'/firmas.bin',firmas)
  // La línea se escribe al final: solo describe una composición terminada.
  const linea={...l,hashAudio:hash(readFileSync(mezcla)),hashFirmas:hash(firmas)}
  writeFileSync(dir+'/linea.part.json',JSON.stringify(linea,null,2))
  renameSync(dir+'/linea.part.json',dir+'/linea.json')
}
