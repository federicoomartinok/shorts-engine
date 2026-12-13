import { leer } from '../src/leer.mjs'
import { trabajo } from '../src/trabajo.mjs'
import { componer } from '../src/componer.mjs'
import { FORMATOS, marcasDemo } from '../src/formatos.mjs'
import { proceso } from '../src/proceso.mjs'

export const MARCAS_DEMO = marcasDemo(30)

export const EN_PRUEBA = Object.keys(FORMATOS)
export const salidaDe = (formato,datos=leer())=>datos.salidas.find(s=>s.formato===formato)
export const solo = (formato,datos=leer())=>({...datos,salidas:[salidaDe(formato,datos)]})
// La demo, con sus ráfagas y marcas.
export const demo = (dir,datos=leer(),render=componer)=>trabajo(dir,datos,render,{marcas:MARCAS_DEMO})

// Recodifica el máster con otra imagen y deja el audio intacto.
export const otraImagen = (master,part,filtro)=>proceso('copia',['-y','-i',master,'-vf',filtro,
  '-fps_mode','passthrough','-c:v','libx264','-preset','veryfast','-threads:v','4','-crf','16',
  '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',
  '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709','-c:a','copy',part])
