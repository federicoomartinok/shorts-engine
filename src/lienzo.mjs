import { createCanvas } from '@napi-rs/canvas'
import { FORMATOS, MARCA } from './formatos.mjs'
import { recursos } from './texto.mjs'
import { tarjeta, colores } from './tarjeta.mjs'

export const MODULOS = Object.freeze({tarjeta})

function disponer(l,e,rec,modulos) {
  const componer = modulos[e.anim]?.componer[l.formato]
  if (!componer) throw Error(l.salida+' '+e.id+' COMPOSICION_FALTA '+e.anim+' '+l.formato)
  return componer({linea:l,escena:e},l.zona,rec)
}

// Cada texto, con su fondo, tiene que quedar en la zona segura en todos los
// cuadros en que se ve, sin pisar a otro y sin bajar del tamaño mínimo.
export function comprobar(l,modulos=MODULOS) {
  const rec = recursos(l.fuente)
  const {minimo} = FORMATOS[l.formato], {x0,y0,x1,y1} = l.zona
  // Primero que todas las escenas tengan composición.
  const disposiciones = l.escenas.map(e=>disponer(l,e,rec,modulos))
  l.escenas.forEach((e,i)=>{
    const vistos = new Set()
    for (let f=e.inicio;f<e.fin;f++) {
      const cajas = []
      for (const t of disposiciones[i]) {
        if (f<t.desde || f>=t.hasta) continue
        const fallo = motivo=>{ throw Error(l.salida+' '+e.id+' '+t.campo+' cuadro '+f+' '+motivo) }
        if (!vistos.has(t)) {
          vistos.add(t)
          if (!(t.size>=minimo)) fallo('TEXTO_CHICO '+t.size+' px, mínimo '+minimo)
          if (!t.renglones.every(r=>rec.glifo(r.texto))) fallo('GLIFO_FALTA')
        }
        const dx = t.dx?.[f-e.inicio]??0, dy = t.dy?.[f-e.inicio]??0
        const propias = t.renglones.map(r=>{
          const m = rec.medir(r.texto,t.size)
          return {a:r.x+dx-m.actualBoundingBoxLeft,b:r.x+dx+m.actualBoundingBoxRight,
            c:r.y+dy-m.actualBoundingBoxAscent,d:r.y+dy+m.actualBoundingBoxDescent}
        })
        if (t.rect) propias.push({...t.rect})
        for (const {a,b,c,d} of propias) {
          if (a<x0 || b>x1 || c<y0 || d>y1) fallo('TEXTO_DESBORDA')
          if (cajas.some(r=>a<r.b && b>r.a && c<r.d && d>r.c)) fallo('SOLAPE')
        }
        cajas.push(...propias)
      }
    }
  })
}

export function dibujante(l,modulos=MODULOS) {
  const rec = recursos(l.fuente)
  const {ancho,alto} = FORMATOS[l.formato], marca = FORMATOS[l.formato].marca(l.zona)
  const canvas = createCanvas(ancho,alto), ctx = canvas.getContext('2d')
  let actual, disposicion, profundidad=0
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
      disposicion = disponer(l,e,rec,modulos)
      actual = e
    }
    ctx.fillStyle = colores.fondo
    ctx.fillRect(0,0,ancho,alto)
    ctx.fillStyle = colores.tinta
    if (l.marcas.includes(f)) ctx.fillRect(marca.x,marca.y,MARCA,MARCA)
    modulos[e.anim].dibujar(ctx,f,disposicion,e)
    if (profundidad) throw Error('save sin restore')
    if (f===e.fin-1) disposicion = actual = undefined
    return canvas
  }
  return {dibujar,ctx}
}
