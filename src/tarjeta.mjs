import { createCanvas, GlobalFonts, setTextRenderer } from '@napi-rs/canvas'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { recurso } from '../scripts/reglas.mjs'

setTextRenderer('portable')
const fondo = '#082F35', tinta = '#FFF1CB'
const selloRect = {a:824,b:1096,c:632,d:728}

// Los dos registros Unicode de Archivo Bold usan cmap formato 4 (BMP).
function mapa(b) {
  const u = p=>b.readUInt16BE(p)
  const tabla = b.readUInt32BE(b.indexOf('cmap')+8)
  const p = tabla+b.readUInt32BE(tabla+8)
  if (u(p)!==4) throw Error('ENTORNO cmap incompatible')
  const n = u(p+6)
  return letra=>{
    const c = letra.codePointAt(0)
    for (let i=p+14;i<p+14+n;i+=2) {
      if (c>u(i)) continue
      const primero = u(i+n+2)
      if (c<primero) return false
      const delta = u(i+2*n+2), r = i+3*n+2
      const g = u(r) ? u(r+u(r)+2*(c-primero)) : c
      return g!==0 && ((g+delta)&65535)!==0
    }
    return false
  }
}

let glifo
function registrar(fuente) {
  const b = readFileSync(fuente.ruta)
  recurso(fuente,b)
  if (!glifo) {
    if (!GlobalFonts.registerFromPath(resolve(fuente.ruta),'MotorBold')) throw Error('ENTORNO fuente')
    glifo = mapa(b)
  }
}

export function estado(linea,escena,f) {
  const activos = linea.eventos.filter(v=>v.cuadro<=f)
  return {sello:activos.find(v=>v.escena===escena.id)?.valor,
    puntos:activos.filter(v=>v.valor!=='?').length}
}

export function preparar(e) {
  return Object.freeze(Array.from({length:e.duracion},(_,f)=>{
    const t = Math.min(1,f/30)
    return Math.round(960+100*Math.sin(Math.PI*t)*(1-t)*2)
  }))
}

function tarjeta(l,e,f,x) {
  const {sello,puntos} = estado(l,e,f)
  const sub = e.subtitulos.find(s=>s.inicio<=f && f<s.fin)
  const textos = [
    ['etiqueta',e.inicio===0?'01   /   PREGUNTA':'02   /   RESPUESTA',36,280,142],
    ['marcador','PUNTOS   '+puntos,36,1680,142],
    ['texto',e.texto,174,x,542]
  ]
  if (sub) textos.push(['subtitulo',sub.texto,62,960,948])
  if (sello) textos.push(['sello',sello,50,960,699])
  return textos
}
const registro = Object.freeze({tarjeta})
function formato(ctx,size) {
  ctx.lang = 'es'
  ctx.font = size+'px MotorBold'
  ctx.textAlign = 'center'
}

export function comprobar(l) {
  registrar(l.fuente)
  const ctx = createCanvas(1,1).getContext('2d')
  const metricas = new Map()
  for (const e of l.escenas) {
    const xs = preparar(e)
    for (let f=e.inicio;f<e.fin;f++) {
      const cajas = []
      for (const [campo,texto,size,x,y] of registro[e.anim](l,e,f,xs[f-e.inicio])) {
        const fallo = motivo=>{ throw Error(e.id+' '+campo+' cuadro '+f+' '+motivo) }
        const clave = size+' '+texto
        if (!metricas.has(clave)) {
          if (![...texto].every(glifo)) fallo('GLIFO_FALTA')
          formato(ctx,size)
          metricas.set(clave,ctx.measureText(texto))
        }
        const m = metricas.get(clave)
        let a=x-m.actualBoundingBoxLeft, b=x+m.actualBoundingBoxRight
        let c=y-m.actualBoundingBoxAscent, d=y+m.actualBoundingBoxDescent
        if (campo==='sello') {
          a=Math.min(a,selloRect.a)
          b=Math.max(b,selloRect.b)
          c=Math.min(c,selloRect.c)
          d=Math.max(d,selloRect.d)
        }
        if (a<0 || b>1920 || c<0 || d>1080) fallo('TEXTO_DESBORDA')
        if (cajas.some(r=>a<r.b && b>r.a && c<r.d && d>r.c)) fallo('SOLAPE')
        cajas.push({a,b,c,d})
      }
    }
  }
}

export function dibujante(l) {
  registrar(l.fuente)
  const canvas = createCanvas(1920,1080), ctx = canvas.getContext('2d')
  let actual, xs, profundidad=0
  const save = ctx.save.bind(ctx), restore = ctx.restore.bind(ctx)
  ctx.save = ()=>{ profundidad++; save() }
  ctx.restore = ()=>{
    if (!profundidad) throw Error('restore sin save')
    profundidad--
    restore()
  }
  function dibujar(f) {
    ctx.reset()
    const e = l.escenas.find(s=>s.inicio<=f && f<s.fin)
    if (actual!==e) {
      xs = preparar(e)
      actual = e
    }
    ctx.fillStyle = fondo
    ctx.fillRect(0,0,1920,1080)
    ctx.fillStyle = tinta
    if (l.marcas.includes(f)) ctx.fillRect(64,64,64,64)
    for (const [campo,texto,size,x,y] of registro[e.anim](l,e,f,xs[f-e.inicio])) {
      ctx.save()
      formato(ctx,size)
      if (campo==='sello') {
        const {a,b,c,d}=selloRect
        ctx.fillRect(a,c,b-a,d-c)
        ctx.fillStyle = fondo
      }
      ctx.fillText(texto,x,y)
      ctx.restore()
    }
    if (profundidad) throw Error('save sin restore')
    if (f===e.fin-1) xs = actual = undefined
    return canvas
  }
  return {dibujar,ctx}
}
