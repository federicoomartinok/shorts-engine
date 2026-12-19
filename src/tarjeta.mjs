import { escribir, VISIBLE } from './texto.mjs'
import * as capas from './capas.mjs'

export { estado } from './capas.mjs'
export { colores } from './formatos.mjs'

// Rebote de entrada, en píxeles respecto del lugar de lectura. Dura un segundo.
export function preparar(e,fps) {
  return Object.freeze(Array.from({length:e.duracion},(_,f)=>{
    const t = Math.min(1,f/fps)
    return Math.round(100*Math.sin(Math.PI*t)*(1-t)*2)
  }))
}

// La disposición es una lista de textos: con qué id, cuándo se ven, con qué
// tamaño, en qué renglones, con qué fondo y por dónde se mueven. La usan el
// chequeo y el dibujo.
function horizontal(p,zona,rec) {
  const {parametros,escena:e,fps} = p
  const {uno,cx,cy,marcador,subtitulos,sello} = capas.horizontal(p,zona,rec)
  const dx=preparar(e,fps)
  // El rebote s?lo avanza a la derecha. Respetar la tinta asim?trica del original.
  const m=rec.medir(parametros.texto,174)
  const avance=dx.reduce((a,b)=>Math.max(a,b),0)
  const cabe=m.actualBoundingBoxLeft<=cx-zona.x0 && m.actualBoundingBoxRight+avance<=zona.x1-cx
  const titulo=uno('texto',parametros.texto,174,cx,cy+2)
  if (!cabe) {
    const ancho=zona.x1-zona.x0-2*avance
    const {size,renglones,pasos}=rec.ajustar(parametros.texto,{ancho,nominal:144,piso:112,maximo:2})
    let y=cy+2-pasos.reduce((a,b)=>a+b,0)
    Object.assign(titulo,{size,maximo:2,renglones:renglones.map((texto,i)=>
      ({texto,x:cx,y:y+=pasos[i-1]??0}))})
  }
  return [
    uno('etiqueta',parametros.rotulo,36,
      zona.x0+Math.max(184,Math.ceil(rec.anchoDe(parametros.rotulo,36)/2)),zona.y0+88),
    ...marcador(),
    {...titulo,dx},
    ...subtitulos(),
    ...sello()
  ]
}

// Una columna: rótulo y marcador arriba, el texto en varios renglones al centro,
// el sello debajo y el subtítulo al pie.
function vertical(p,zona,rec) {
  const {parametros,escena:e,fps} = p
  const {bloque,alturas,alto,marcador,subtitulos,sello} = capas.vertical(p,zona,rec)
  return [
    bloque('etiqueta',parametros.rotulo,{nominal:56,piso:38},alturas(0.05)),
    ...marcador(),
    {...bloque('texto',parametros.texto,{nominal:176,piso:112,maximo:4,alto:alto*0.42},alturas(0.45)),
      dy:preparar(e,fps)},
    ...subtitulos(),
    ...sello()
  ]
}

function dibujar(ctx,f,disposicion,{escena}) {
  for (const t of disposicion) escribir(ctx,t,f,escena)
}

const esquema = {type:'object',additionalProperties:false,required:['rotulo','texto'],properties:{
  rotulo:{type:'string',pattern:VISIBLE},texto:{type:'string',pattern:VISIBLE}
}}
const ejemplo = {rotulo:'Rótulo',texto:'Texto'}

horizontal.campos=vertical.campos={texto:'texto',etiqueta:'rotulo',subtitulos:true}

export const tarjeta = Object.freeze({nombre:'tarjeta',version:1,dibujaCapas:true,esquema,ejemplo,
  componer:Object.freeze({horizontal,vertical}),dibujar})
