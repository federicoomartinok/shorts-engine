import { readFileSync,writeFileSync,renameSync } from 'node:fs'
import { hash } from '../scripts/reglas.mjs'
import { dibujante } from './tarjeta.mjs'
import { mezclar } from './audio.mjs'
import { proceso } from './proceso.mjs'

export async function componer(l,dir) {
  const mezcla=await mezclar(l,dir)
  writeFileSync(dir+'/linea.part.json',JSON.stringify({...l,hashAudio:hash(readFileSync(mezcla))},null,2))
  renameSync(dir+'/linea.part.json',dir+'/linea.json')
  const d=dibujante(l)
  const args=['-hide_banner','-y','-f','rawvideo','-pix_fmt','rgba','-s','1920x1080',
    '-r','30','-i','pipe:0','-i',mezcla,'-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',
    '-c:v','libx264','-preset','veryfast','-threads:v','4','-crf','16',
    '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709',
    '-c:a','aac','-b:a','192k','-ar','48000',dir+'/salida.part.mp4']
  await proceso('CODIFICADOR',args,{cuadros:{total:l.cuadros,dibujar:f=>d.dibujar(f).data()}})
}
