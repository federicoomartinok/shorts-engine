import { comprobar, conjunto } from './errores.mjs'
import { errorTexto } from './errores.mjs'
import { createCanvas } from '@napi-rs/canvas'
import { caja, cajas, conBorde, escribir, escribiendo, filtrando, formato, visible } from './texto.mjs'

const PROTOTIPO = Object.getPrototypeOf(createCanvas(1,1).getContext('2d'))

// Mientras corre dibujar, ningún contexto pinta texto: cada intento se anota,
// venga del lienzo de la escena o de uno aparte.
export function espiar(anotar,dibujar) {
  const {fillText,strokeText} = PROTOTIPO
  PROTOTIPO.fillText = function(texto,x,y) { anotar(this,texto,x,y) }
  PROTOTIPO.strokeText = function(texto,x,y) { anotar(this,texto,x,y,true) }
  try { return dibujar() }
  finally { Object.assign(PROTOTIPO,{fillText,strokeText}) }
}

const TOLERANCIA_CAJA = 0.5

// Lo que un contorno puede sobresalir de la letra. Solo el redondeado se queda en
// la mitad del grosor; los otros llegan más lejos en las puntas.
const grosor = ctx=>ctx.lineWidth/2*(ctx.lineJoin==='round' ? 1 : ctx.miterLimit)

// La caja donde el texto cae de verdad, con la transformación aplicada.
function real(ctx,texto,x,y,trazo,fallo) {
  const t = ctx.getTransform()
  const sx = Math.hypot(t.a,t.b), sy = Math.hypot(t.c,t.d)
  if (!(Math.abs(sx-sy)<=1e-6*sx && Math.abs(t.a*t.c+t.b*t.d)<=1e-6*sx*sy && t.a*t.d-t.b*t.c>0))
    fallo('ESCALA_DESPAREJA',{sx:sx.toFixed(3),sy:sy.toFixed(3)})
  const {a,b,c,d} = conBorde(caja(ctx.measureText(texto),x,y),trazo ? grosor(ctx) : 0)
  const puntos = [[a,c],[b,c],[a,d],[b,d]].map(([px,py])=>[t.a*px+t.c*py+t.e,t.b*px+t.d*py+t.f])
  const xs = puntos.map(p=>p[0]), ys = puntos.map(p=>p[1])
  return {a:Math.min(...xs),b:Math.max(...xs),c:Math.min(...ys),d:Math.max(...ys)}
}

// Dibuja cada cuadro y exige que lo pintado sea, texto por texto, lo declarado:
// declarados[f] lista los trozos que el chequeo midió para ese cuadro.
export async function comparar(l,lienzo,declarados) {
  const {x0,y0,x1,y1} = l.zona
  const desbordes=[]
  for (const e of l.escenas) for (let f=e.inicio;f<e.fin;f++) {
    if ((l.imagenes || l.clips) && f===e.inicio) await lienzo.preparar(e)
    const faltan = new Set(declarados[f])
    const error = (id,...args)=>errorTexto(l,e,id,f,...args)
    espiar((ctx,texto,x,y,trazo=false)=>{
      const id = escribiendo()
      if (id===undefined || ctx!==lienzo.ctx) throw error(texto,'TEXTO_POR_OTRO_CAMINO')
      const fallo = (...args)=>{ throw error(id,...args) }
      const propios = declarados[f].filter(d=>d.id===id && d.texto===texto && d.trazo===trazo)
      if (!propios.length) fallo('TEXTO_SIN_DECLARAR',{texto})
      const r = real(ctx,texto,x,y,trazo,fallo)
      if (r.a<x0 || r.b>x1 || r.c<y0 || r.d>y1) {
        if (!desbordes.some(d=>d.escena===e.id && d.id===id))
          desbordes.push(error(id,'TEXTO_DESBORDA').errores[0])
        faltan.delete(propios.find(d=>faltan.has(d)))
        return
      }
      const igual = propios.find(d=>['a','b','c','d']
        .every(k=>Math.abs(d.caja[k]-r[k])<=TOLERANCIA_CAJA))
      if (!igual) fallo('CAJA_DISTINTA')
      faltan.delete(igual)
    },()=>lienzo.dibujar(f))
    const [falta] = faltan
    if (falta) throw error(falta.id,'TEXTO_NO_DIBUJADO')
    if ((l.imagenes || l.clips) && f===e.fin-1) await new Promise(setImmediate)
  }
  if (desbordes.length) throw conjunto(desbordes)
}

// Fijados con controles: en la demo cambia el 100 % de la tinta de cada texto y
// la luminancia salta 144 niveles o más. Un texto tapado o del color del fondo
// cambia el 0 %; tapado a medias, cerca del 50 %. NIVEL deja afuera un color a
// menos de un cuarto del camino entre el fondo y la tinta.
export const NIVEL = 48
export const PARTE = 0.9

const luma = (d,i)=>0.2126*d[i]+0.7152*d[i+1]+0.0722*d[i+2]

// Qué parte de la tinta del texto cambia la imagen compuesta, comparando la
// escena completa con y sin él dentro de su caja.
function lectura(mascara,escena,t,f,parte) {
  const mia = (id,i)=>id===t.id && (parte===undefined || i===parte)
  const {width,height} = mascara.canvas
  formato(mascara,t.size,t.familia)
  const propias = cajas(t,f,escena,texto=>mascara.measureText(texto)).filter((_,i)=>mia(t.id,i))
  const x = Math.max(0,Math.floor(Math.min(...propias.map(c=>c.a))))
  const y = Math.max(0,Math.floor(Math.min(...propias.map(c=>c.c))))
  const w = Math.min(width,Math.ceil(Math.max(...propias.map(c=>c.b))))-x
  const h = Math.min(height,Math.ceil(Math.max(...propias.map(c=>c.d))))-y
  if (!(w>0 && h>0)) return {id:t.id,leer:()=>[],tinta:[]}
  const leer = ctx=>ctx.getImageData(x,y,w,h).data
  mascara.clearRect(x,y,w,h)
  filtrando(mia,()=>escribir(mascara,{...t,rect:undefined,borde:undefined,color:'#fff',destacado:'#fff'},f,escena))
  return {id:t.id,leer,tinta:leer(mascara)}
}

function visibilidad(tinta,con,sin) {
  let total = 0, cambian = 0
  for (let i=0;i<tinta.length;i+=4) {
    if (tinta[i+3]<250) continue
    total++
    if (Math.abs(luma(con,i)-luma(sin,i))>=NIVEL) cambian++
  }
  return total ? cambian/total : 0
}

const medio = (desde,hasta)=>Math.floor((desde+hasta-1)/2)

// El punto medio va primero para conservar el diagnóstico de un fallo permanente.
function muestras(desde,hasta,cambios) {
  const ultimo = hasta-1
  return new Set([medio(desde,hasta),Math.min(desde+1,ultimo),
    Math.floor(desde+(hasta-desde)/4),Math.floor(desde+3*(hasta-desde)/4),
    ultimo,...cambios.filter(f=>desde<=f && f<hasta)])
}

export function lecturas(t,escena,cambios=[]) {
  const lista = Array.from(muestras(t.desde,t.hasta,cambios),f=>({f}))
  t.renglones.flatMap(r=>r.tramos??[r]).forEach((p,parte)=>{
    if (p.desde!==undefined)
      for (const f of muestras(p.desde,p.hasta,cambios)) lista.push({f,parte})
  })
  return lista.filter(({f})=>visible(t,f) && f>=escena.inicio && f<escena.fin)
}

export async function comprobarVisibles(l,lienzo,disposiciones,signal) {
  const {width,height} = lienzo.ctx.canvas
  const mascara = createCanvas(width,height).getContext('2d')
  for (const [i,e] of l.escenas.entries()) {
    const cambios = new Set()
    for (const t of disposiciones[i]) {
      cambios.add(t.desde).add(t.hasta)
      for (const r of t.renglones) for (const p of r.tramos??[])
        if (p.desde!==undefined) cambios.add(p.desde).add(p.hasta)
    }
    const cuadros = new Map()
    const cortes = [...cambios]
    // Primero los puntos medios de todos los textos, luego el resto del muestreo.
    for (const t of disposiciones[i]) cuadros.set(medio(t.desde,t.hasta),[])
    for (const t of disposiciones[i]) for (const {f,parte} of lecturas(t,e,cortes)) {
      if (!cuadros.has(f)) cuadros.set(f,[])
      cuadros.get(f).push({t,parte})
    }
    // Las cajas de tinta ya se comprobaron disjuntas. Se pueden quitar todas
    // las letras a la vez manteniendo los fondos y las demás capas.
    // Frames are read forwards, so each clip is decoded once. The turn of a frame is its
    // place in the order above: with several failures, the one with the first turn is reported.
    const inOrder = [...cuadros].map(([f,grupo],turn)=>({f,grupo,turn})).sort((a,b)=>a.f-b.f)
    let first
    for (const {f,grupo,turn} of inOrder) {
      if (!grupo.length || first?.turn<turn) continue
      if (l.imagenes || l.clips) await lienzo.preparar(e,f,true)
      lienzo.dibujar(f)
      const lecturas = grupo.map(({t,parte})=>{
        const medida = lectura(mascara,e,t,f,parte)
        return {...medida,con:medida.leer(lienzo.ctx)}
      })
      filtrando(()=>false,()=>lienzo.dibujar(f))
      for (const {id,tinta,con,leer} of lecturas) {
        const vista = visibilidad(tinta,con,leer(lienzo.ctx))
        if (!(vista>=PARTE)) {
          first = {turn,error:errorTexto(l,e,id,f,'TEXTO_NO_SE_VE',{porcentaje:Math.floor(vista*100)})}
          break
        }
      }
      // El canvas libera la memoria nativa de getImageData al ceder el turno.
      await new Promise(setImmediate)
      comprobar(signal)
    }
    if (first) throw first.error
  }
}
