import { escribir, VISIBLE } from './texto.mjs'
import { componer, tinta } from './rotulos.mjs'
import { HACIA } from './fondo.mjs'

// Lo que un formato dice de un plano pisa lo general. Otra foto u otro clip no
// heredan el encuadre: era del primero.
const ENCUADRE=['imagen','clip','modo','proteger','recorte','centro','inicio','velocidad','final','transicion','movimiento']
function eleccion(p,formato) {
  const {vertical,horizontal,planos,titulo,lugar,titleEnd,titleSize,...general}=p
  const propia=p[formato]??{}
  if (['imagen','clip'].some(k=>propia[k]!==undefined && propia[k]!==p[k]))
    for (const k of ENCUADRE) delete general[k]
  return {modo:'entera',...general,...propia}
}

// Los planos del fondo en un formato. Sin planos, la escena entera es uno.
const fondo=(p,formato)=>(p.planos??[p]).map(q=>eleccion(q,formato))

// Las franjas de la zona sin textos en toda la escena, de mayor a menor.
function franjas(textos,{y0,y1},e,rec) {
  const lista=[]
  let c=y0
  for (const t of [...textos.map(t=>t.rect??tinta(t,e,rec)).sort((p,q)=>p.c-q.c),{c:y1,d:y1}]) {
    lista.push({c,d:t.c})
    c=Math.max(c,t.d)
  }
  return lista.sort((p,q)=>q.d-q.c-p.d+p.c)
}

const fraccion={type:'number',minimum:0,maximum:1}
const rectangulo={type:'object',additionalProperties:false,required:['x','y','ancho','alto'],properties:{
  x:{type:'number'},y:{type:'number'},ancho:{type:'number'},alto:{type:'number'}}}
const encuadres={
  imagen:{type:'string',pattern:VISIBLE},clip:{type:'string',pattern:VISIBLE},modo:{enum:['entera','llena']},
  proteger:rectangulo,recorte:rectangulo,
  centro:{type:'object',additionalProperties:false,properties:{x:fraccion,y:fraccion}},
  inicio:{type:'number',minimum:0},velocidad:{type:'number',minimum:0.1,maximum:4},final:{enum:['congelar']},
  transicion:{enum:['golpe']},
  movimiento:{type:'object',additionalProperties:false,required:['tipo'],properties:{
    tipo:{enum:['acercar','alejar',...Object.keys(HACIA)]},velocidad:{type:'number',minimum:1,maximum:10}}}
}
const propio={type:'object',additionalProperties:false,properties:encuadres}
// Hace falta uno de estos. Ajv estricto pide nombrar el campo en cada rama.
const alguno=(...campos)=>campos.map(c=>({required:[c],properties:{[c]:{}}}))
// Un plano es una foto o un tramo de clip. en dice desde cuándo se ve.
const plano={type:'object',additionalProperties:false,anyOf:alguno('imagen','clip'),
  properties:{...encuadres,vertical:propio,horizontal:propio,en:{ancla:true}}}

// Lo que otro módulo con fondo suma a su esquema.
export const conFondo={anyOf:alguno('imagen','clip','planos'),
  properties:{...encuadres,vertical:propio,horizontal:propio,planos:{type:'array',minItems:1,items:plano}}}

// El fondo lo dibuja el motor (src/fondo.mjs) antes de llamar a dibujar: acá
// solo van los textos.
export const imagen=Object.freeze({
  nombre:'imagen',version:1,dibujaCapas:true,ejemplo:{imagen:'foto'},
  fondo,
  imagen:(p,formato)=>fondo(p,formato).map(q=>q.imagen).filter(n=>n!==undefined),
  // Un clip, o una foto que se mueve, cambia cuadro a cuadro: su escena lleva el control de orden para movimiento.
  mueve:(p,formato)=>fondo(p,formato).some(q=>q.clip!==undefined || q.movimiento),
  esquema:{type:'object',additionalProperties:false,anyOf:conFondo.anyOf,
    properties:{
      ...conFondo.properties,
      titulo:{type:'string',pattern:VISIBLE},lugar:{enum:['arriba','centro','abajo']},titleEnd:{ancla:true},titleSize:{type:'integer',minimum:38,maximum:200}
    }},
  // Las franjas libres de texto, para ubicar la región protegida.
  franjas,
  componer:{horizontal:componer,vertical:componer},
  dibujar(ctx,f,textos,{escena}) {
    for (const t of textos) escribir(ctx,t,f,escena)
  }
})
