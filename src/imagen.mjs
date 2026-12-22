import { caja, escribir, trozos, VISIBLE } from './texto.mjs'
import { colores, FORMATOS } from './formatos.mjs'
import * as capas from './capas.mjs'

// Lo que un formato dice de un plano pisa lo general. Otra foto u otro clip no
// heredan el encuadre: era del primero.
const ENCUADRE=['imagen','clip','modo','proteger','recorte','centro','inicio','velocidad','final','transicion']
function eleccion(p,formato) {
  const {vertical,horizontal,planos,titulo,lugar,placa,...general}=p
  const propia=p[formato]??{}
  if (['imagen','clip'].some(k=>propia[k]!==undefined && propia[k]!==p[k]))
    for (const k of ENCUADRE) delete general[k]
  return {modo:'entera',...general,...propia}
}

// Los planos del fondo en un formato. Sin planos, la escena entera es uno.
const fondo=(p,formato)=>(p.planos??[p]).map(q=>eleccion(q,formato))

// Lo que ocupa la tinta de un texto.
function tinta(t,e,rec) {
  const cajas=trozos(t,t.desde,e).map(r=>caja(rec.medir(r.texto,t.size),r.x,r.y))
  const borde=(k,f)=>f(...cajas.map(r=>r[k]))
  return {a:borde('a',Math.min),b:borde('b',Math.max),c:borde('c',Math.min),d:borde('d',Math.max)}
}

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

// La línea reserva siempre el acento y el descendente, incluso sin placa.
function medidas(size,lineas) {
  const ascenso=Math.ceil(size*0.92), descenso=Math.ceil(size*0.24)
  const paso=ascenso+descenso
  return {base:ascenso+8,paso,alto:lineas*paso+16}
}

function componer(p,z,rec) {
  const {linea:{formato},escena:e,parametros:{titulo,lugar='arriba',placa=true}}=p
  const {marcador,sello}=capas[formato](p,z,rec)
  const vertical=formato==='vertical', piso=FORMATOS[formato].minimo
  const x=Math.round((z.x0+z.x1)/2), ancho=2*Math.min(x-z.x0,z.x1-x)-48
  const nominal=vertical?72:60, aire=16
  const textos=marcador(), sellos=sello()
  const pie=z.y1-medidas(nominal,2).alto
  const limite=Math.min(pie,...sellos.map(t=>t.rect.c))
  let inicio=z.y0

  function ubicar(t,c) {
    const {base,paso,alto}=medidas(t.size,t.renglones.length)
    t.renglones.forEach((r,i)=>r.y=c+base+i*paso)
    if (placa) {
      const {a,b}=tinta(t,e,rec)
      t.rect={a:Math.floor(a)-24,b:Math.ceil(b)+24,c,d:c+alto}
      t.placa=colores.fondo+'eb'
      t.color=colores.tinta
    }
    return c+alto
  }

  for (const t of textos) {
    const borde=ubicar(t,t.renglones[0].y-medidas(t.size,1).base)
    inicio=Math.max(inicio,borde+aire)
  }
  if (titulo) {
    const {size,renglones}=rec.ajustar(titulo,{ancho,nominal:vertical?76:84,piso,maximo:2})
    const {alto}=medidas(size,renglones.length)
    const t={id:'titulo',desde:e.inicio,hasta:e.fin,size,maximo:2,renglones:renglones.map(texto=>({texto,x}))}
    ubicar(t,{arriba:inicio,centro:Math.round((z.y0+z.y1-alto)/2),abajo:limite-aire-alto}[lugar])
    textos.push(t)
  }
  e.subtitulos.forEach((s,i)=>{
    const t=capas.grupo({...s,renglones:s.renglones??1,enfasis:s.enfasis??[]},i,{x,y:z.y1,ancho,nominal,piso},rec)
    ubicar(t,z.y1-medidas(t.size,t.renglones.length).alto)
    textos.push(t)
  })
  return [...textos,...sellos]
}

const fraccion={type:'number',minimum:0,maximum:1}
const rectangulo={type:'object',additionalProperties:false,required:['x','y','ancho','alto'],properties:{
  x:{type:'number'},y:{type:'number'},ancho:{type:'number'},alto:{type:'number'}}}
const encuadres={
  imagen:{type:'string',pattern:VISIBLE},clip:{type:'string',pattern:VISIBLE},modo:{enum:['entera','llena']},
  proteger:rectangulo,recorte:rectangulo,
  centro:{type:'object',additionalProperties:false,properties:{x:fraccion,y:fraccion}},
  inicio:{type:'number',minimum:0},velocidad:{type:'number',minimum:0.1,maximum:4},final:{enum:['congelar']},
  transicion:{enum:['golpe']}
}
const propio={type:'object',additionalProperties:false,properties:encuadres}
// Un plano es una foto o un tramo de clip. en dice desde cuándo se ve.
// Hace falta uno de estos. Ajv estricto pide nombrar el campo en cada rama.
const alguno=(...campos)=>campos.map(c=>({required:[c],properties:{[c]:{}}}))
const plano={type:'object',additionalProperties:false,anyOf:alguno('imagen','clip'),
  properties:{...encuadres,vertical:propio,horizontal:propio,en:{ancla:true}}}

componer.campos={titulo:'titulo',subtitulos:true}

export const imagen=Object.freeze({
  nombre:'imagen',version:1,dibujaCapas:true,ejemplo:{imagen:'foto'},
  fondo,
  imagen:(p,formato)=>fondo(p,formato).map(q=>q.imagen).filter(n=>n!==undefined),
  mueve:(p,formato)=>fondo(p,formato).some(q=>q.clip!==undefined),
  esquema:{type:'object',additionalProperties:false,
    anyOf:alguno('imagen','clip','planos'),
    properties:{
      ...encuadres,vertical:propio,horizontal:propio,planos:{type:'array',minItems:1,items:plano},
      titulo:{type:'string',pattern:VISIBLE},lugar:{enum:['arriba','centro','abajo']},placa:{type:'boolean'}
    }},
  // Las franjas libres de texto, para ubicar la región protegida.
  franjas,
  componer:{horizontal:componer,vertical:componer},
  dibujar(ctx,f,textos,{escena}) {
    for (const t of textos) escribir(ctx,t,f,escena)
  }
})
