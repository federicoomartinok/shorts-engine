import { createCanvas } from '@napi-rs/canvas'
import { caja, escribiendo } from './texto.mjs'

const PROTOTIPO = Object.getPrototypeOf(createCanvas(1,1).getContext('2d'))

// Mientras corre dibujar, ningún contexto pinta texto: cada intento se anota,
// venga del lienzo de la escena o de uno aparte.
export function espiar(anotar,dibujar) {
  const {fillText,strokeText} = PROTOTIPO
  PROTOTIPO.fillText = function(texto,x,y) { anotar(this,texto,x,y) }
  PROTOTIPO.strokeText = function(texto) { anotar(this,texto) }
  try { return dibujar() }
  finally { Object.assign(PROTOTIPO,{fillText,strokeText}) }
}

const TOLERANCIA_CAJA = 0.5

// La caja donde el texto cae de verdad, con la transformación aplicada.
function real(ctx,texto,x,y,fallo) {
  const t = ctx.getTransform()
  const sx = Math.hypot(t.a,t.b), sy = Math.hypot(t.c,t.d)
  if (!(Math.abs(sx-sy)<=1e-6*sx && Math.abs(t.a*t.c+t.b*t.d)<=1e-6*sx*sy && t.a*t.d-t.b*t.c>0))
    fallo('ESCALA_DESPAREJA '+sx.toFixed(3)+' por '+sy.toFixed(3))
  const {a,b,c,d} = caja(ctx.measureText(texto),x,y)
  const puntos = [[a,c],[b,c],[a,d],[b,d]].map(([px,py])=>[t.a*px+t.c*py+t.e,t.b*px+t.d*py+t.f])
  const xs = puntos.map(p=>p[0]), ys = puntos.map(p=>p[1])
  return {a:Math.min(...xs),b:Math.max(...xs),c:Math.min(...ys),d:Math.max(...ys)}
}

// Dibuja cada cuadro y exige que lo pintado sea, texto por texto, lo declarado:
// declarados[f] lista los trozos que el chequeo midió para ese cuadro.
export function comparar(l,lienzo,declarados) {
  const {x0,y0,x1,y1} = l.zona
  for (const e of l.escenas) for (let f=e.inicio;f<e.fin;f++) {
    const faltan = new Set(declarados[f])
    const error = (id,motivo)=>Error(l.salida+' '+e.id+' '+id+' cuadro '+f+' '+motivo)
    espiar((ctx,texto,x,y)=>{
      const id = escribiendo()
      if (id===undefined || ctx!==lienzo.ctx) throw error('"'+texto+'"','TEXTO_POR_OTRO_CAMINO')
      const fallo = motivo=>{ throw error(id,motivo) }
      const propios = declarados[f].filter(d=>d.id===id && d.texto===texto)
      if (!propios.length) fallo('TEXTO_SIN_DECLARAR "'+texto+'"')
      const r = real(ctx,texto,x,y,fallo)
      if (r.a<x0 || r.b>x1 || r.c<y0 || r.d>y1) fallo('TEXTO_DESBORDA')
      const igual = propios.find(d=>['a','b','c','d']
        .every(k=>Math.abs(d.caja[k]-r[k])<=TOLERANCIA_CAJA))
      if (!igual) fallo('CAJA_DISTINTA')
      faltan.delete(igual)
    },()=>lienzo.dibujar(f))
    const [falta] = faltan
    if (falta) throw error(falta.id,'TEXTO_NO_DIBUJADO')
  }
}
