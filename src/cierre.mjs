import { conFondo } from './imagen.mjs'
import { sobreFondo } from './dato.mjs'
import { marco, titular, entrada, conCredito, conDestacado } from './rotulos.mjs'
import { VISIBLE } from './texto.mjs'
import { guiarPregunta } from './guia.mjs'

// Segundos entre una entrada y la que sigue. En una escena corta se juntan para
// que todas lleguen a verse.
const PASO=0.4

function componer(p,zona,rec) {
  const {parametros,escena:e,fps}=p
  const {pregunta,destacado,opciones=[],indicacion,lugar,en=e.inicio}=parametros
  const m=marco(p,zona,rec), {medida,colores,ancho,x,vertical}=m
  const entradas=1+opciones.length+(indicacion===undefined?0:1)
  const paso=Math.max(1,Math.floor(Math.min(PASO*fps,(e.fin-en)/(entradas+1))))
  let orden=0
  const turno=()=>{ const desde=en+paso*orden++; return {desde,dy:entrada(e,fps,desde)} }
  const primera=turno(), filas=[]
  if (opciones.length) {
    // Dos columnas iguales, con la letra de la que menos entra.
    const separacion=28, relleno=26, w=(ancho-separacion)/2, comun={maximo:2,w:w-2*relleno}
    const nominal=Math.min(...opciones.map(o=>m.texto('opcion',o,{...comun,nominal:medida.subtitulo}).size))
    filas.push({antes:44,relleno,textos:opciones.map((o,i)=>{
      const cx=Math.round(x+(i?1:-1)*(separacion+w)/2)
      return {...m.texto('opcion-'+(i+1),o,{...comun,...turno(),nominal,cx}),borde:0,placa:colores.contorno+'d9',ancho:w}
    })})
  }
  if (indicacion!==undefined)
    filas.push({antes:40,textos:[m.texto('indicacion',indicacion,{...turno(),nominal:medida.etiqueta})]})
  const q=titular(m,'pregunta',pregunta,destacado,{...primera,minimo:vertical?56:44,alto:m.sobra(filas,{desde:en})})
  return m.cerrar([{textos:[q]},...filas],lugar)
}

componer.campos={pregunta:'pregunta',indicacion:'indicacion',fuente:'fuente',subtitulos:true}

const texto={type:'string',pattern:VISIBLE}

export const cierre=conDestacado('pregunta',conCredito({
  nombre:'cierre',version:1,dibujaCapas:true,...sobreFondo,guiar:guiarPregunta,
  ejemplo:{imagen:'foto',pregunta:'¿Pregunta?'},
  esquema:{type:'object',additionalProperties:false,required:['pregunta'],anyOf:conFondo.anyOf,properties:{
    ...conFondo.properties,pregunta:texto,opciones:{type:'array',items:texto,minItems:2,maxItems:2},indicacion:texto,
    lugar:{enum:['arriba','centro','abajo']},en:{ancla:true}
  }},
  componer:Object.freeze({horizontal:componer,vertical:componer})
}))
