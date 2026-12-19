import { error, errorTexto } from './errores.mjs'
import { createCanvas } from '@napi-rs/canvas'
import { FORMATOS, MARCA, colores } from './formatos.mjs'
import { recursos, caja, trozos, visible } from './texto.mjs'
import { espiar, comparar, comprobarVisibles } from './espia.mjs'
import { MODULOS } from './modulos.mjs'

function disponer(l,e,rec,modulos) {
  const componer = modulos[e.anim]?.componer[l.formato]
  if (!componer) throw error('COMPOSICION_FALTA',l.salida+' '+e.id+' COMPOSICION_FALTA '+e.anim+' '+l.formato,{salida:l.salida,escena:e.id})
  return componer({parametros:e.parametros,escena:e,fps:l.fps,linea:l},l.zona,rec)
}

const pisa = (p,q)=>p.a<q.b && p.b>q.a && p.c<q.d && p.d>q.c

// Cada texto, con su fondo, tiene que quedar en la zona segura en todos los
// cuadros en que se ve, sin pisar a otro ni a sus propios renglones y sin bajar
// del tamaño mínimo.
export async function comprobar(l,modulos=MODULOS,signal) {
  const rec = recursos(l.fuente)
  const {minimo} = FORMATOS[l.formato], {x0,y0,x1,y1} = l.zona
  const lienzo = dibujante(l,modulos)
  const ajeno = (ctx,texto)=>{ throw error('TEXTO_POR_OTRO_CAMINO',l.salida+' "'+texto+'" TEXTO_POR_OTRO_CAMINO',{salida:l.salida,texto}) }
  // Primero que todas las escenas tengan composición.
  const disposiciones = espiar(ajeno,()=>l.escenas.map(e=>disponer(l,e,rec,modulos)))
  const declarados = []
  l.escenas.forEach((e,i)=>{
    const ids = disposiciones[i].map(t=>t.id)
    const mal = ids.findIndex((id,n)=>!id || ids.indexOf(id)!==n)
    if (mal>=0) throw error('ID_DE_TEXTO',l.salida+' '+e.id+' '+ids[mal]+' ID_DE_TEXTO ausente o repetido',{salida:l.salida,escena:e.id})
    const vistos = new Set()
    for (let f=e.inicio;f<e.fin;f++) {
      const cajas = []
      declarados[f] = []
      for (const t of disposiciones[i]) {
        if (!visible(t,f)) continue
        const fallo = (...args)=>{ throw errorTexto(l,e,t.id,f,...args) }
        if (!vistos.has(t)) {
          vistos.add(t)
          if (!(t.size>=minimo)) fallo('TEXTO_CHICO',' '+t.size+' px, mínimo '+minimo)
          if (!t.renglones.every(r=>rec.glifo(r.texto))) fallo('GLIFO_FALTA')
          if (t.renglones.length>t.maximo)
            fallo('BLOQUE_NO_ENTRA',' '+t.renglones.length+' renglones, máximo '+t.maximo)
        }
        const propias = trozos(t,f,e).map(p=>{
          const medida = caja(rec.medir(p.texto,t.size),p.x,p.y)
          declarados[f].push({id:t.id,texto:p.texto,caja:medida})
          return medida
        })
        if (propias.some((p,k)=>propias.slice(0,k).some(q=>pisa(p,q)))) fallo('SOLAPE')
        // El fondo va debajo de sus renglones: se suma después de compararlos.
        if (t.rect) propias.push({...t.rect})
        for (const p of propias) {
          if (p.a<x0 || p.b>x1 || p.c<y0 || p.d>y1) fallo('TEXTO_DESBORDA')
          if (cajas.some(r=>pisa(p,r))) fallo('SOLAPE')
        }
        cajas.push(...propias)
      }
    }
  })
  comparar(l,lienzo,declarados)
  await comprobarVisibles(l,lienzo,disposiciones,signal)
}

export function dibujante(l,modulos=MODULOS) {
  const rec = recursos(l.fuente)
  const {ancho,alto} = FORMATOS[l.formato], marca = FORMATOS[l.formato].marca(l.zona)
  const canvas = createCanvas(ancho,alto), ctx = canvas.getContext('2d')
  let actual, disposicion, profundidad=0
  const save = ctx.save.bind(ctx), restore = ctx.restore.bind(ctx)
  ctx.save = ()=>{ profundidad++; save() }
  ctx.restore = ()=>{
    if (!profundidad) throw error('RESTORE_SIN_SAVE','restore sin save')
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
    modulos[e.anim].dibujar(ctx,f,disposicion,{escena:e,rec})
    if (profundidad) throw error('SAVE_SIN_RESTORE','save sin restore')
    if (f===e.fin-1) disposicion = actual = undefined
    return canvas
  }
  return {dibujar,ctx}
}
