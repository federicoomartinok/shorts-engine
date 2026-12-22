import { escribir, VISIBLE } from './texto.mjs'
import { conDestacado, marco, titular, entrada } from './rotulos.mjs'
import { estiloDe } from './formatos.mjs'

export { estado } from './capas.mjs'
export { colores } from './formatos.mjs'

// Lo más que se achica el texto: en un cartel no hay otra cosa que mirar. Una
// mayúscula a 86 px mide 60 de alto, lo mismo que una minúscula a 112.
const MINIMO = 86

// Un cartel sin foto: el texto grande sobre el color de fondo, con un rótulo
// opcional encima.
function componer(p,zona,rec) {
  const {parametros:{rotulo,texto,destacado},escena:e,fps}=p
  const m=marco(p,zona,rec), dy=entrada(e,fps,e.inicio)
  const arriba=rotulo===undefined ? [] : [{textos:[m.texto('etiqueta',m.mayusculas(rotulo),
    {nominal:m.medida.etiqueta,minimo:m.minimos.etiqueta,dy,color:m.colores.resaltado})]}]
  const antes=arriba.length ? 26 : 0
  const titulo=titular(m,'texto',texto,destacado,{dy,minimo:MINIMO,maximo:m.vertical?4:3,alto:m.sobra(arriba,{antes,conjunto:true})})
  return m.cerrar([...arriba,{textos:[titulo],antes}],'conjunto')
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
