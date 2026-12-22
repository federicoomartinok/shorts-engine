import { escribir, VISIBLE } from './texto.mjs'
import { conDestacado, marco, titular, entrada } from './rotulos.mjs'
import { estiloDe } from './formatos.mjs'

export { estado } from './capas.mjs'
export { colores } from './formatos.mjs'

// Un cartel sin foto: el texto grande sobre el color de fondo, con un rótulo
// opcional encima.
function componer(p,zona,rec) {
  const {parametros:{rotulo,texto,destacado},escena:e,fps}=p
  const m=marco(p,zona,rec), dy=entrada(e,fps,e.inicio)
  const filas=[{textos:[titular(m,'texto',texto,destacado,{dy})],antes:rotulo===undefined?0:26}]
  if (rotulo!==undefined) filas.unshift({textos:[m.texto('etiqueta',m.mayusculas(rotulo),{nominal:m.medida.etiqueta,dy,color:m.colores.resaltado})]})
  return m.cerrar(filas,'conjunto')
}

function dibujar(ctx,f,disposicion,{escena,linea}) {
  ctx.fillStyle=estiloDe(linea).colores.fondo
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height)
  for (const t of disposicion) escribir(ctx,t,f,escena)
}

const esquema = {type:'object',additionalProperties:false,required:['texto'],properties:{
  rotulo:{type:'string',pattern:VISIBLE},texto:{type:'string',pattern:VISIBLE}
}}
const ejemplo = {rotulo:'Rótulo',texto:'Texto'}

componer.campos={texto:'texto',etiqueta:'rotulo',subtitulos:true}

export const tarjeta = conDestacado('texto',{nombre:'tarjeta',version:1,dibujaCapas:true,esquema,ejemplo,
  componer:Object.freeze({horizontal:componer,vertical:componer}),dibujar})
