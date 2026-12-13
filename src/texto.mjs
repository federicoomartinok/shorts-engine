import { createCanvas, GlobalFonts, setTextRenderer } from '@napi-rs/canvas'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { recurso } from '../scripts/reglas.mjs'

setTextRenderer('portable')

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

export function formato(ctx,size) {
  ctx.lang = 'es'
  ctx.font = size+'px MotorBold'
  ctx.textAlign = 'center'
}

export const INTERLINEADO = 1.12

// Funciones de texto comunes a las composiciones y al chequeo.
export function recursos(fuente) {
  registrar(fuente)
  const ctx = createCanvas(1,1).getContext('2d')
  const metricas = new Map()
  function medir(texto,size) {
    const clave = size+' '+texto
    if (!metricas.has(clave)) {
      formato(ctx,size)
      metricas.set(clave,ctx.measureText(texto))
    }
    return metricas.get(clave)
  }
  // Ancho que ocupa centrado: la tinta no es simétrica respecto de su eje.
  const anchoDe = (texto,size)=>{
    const m = medir(texto,size)
    return 2*Math.max(m.actualBoundingBoxLeft,m.actualBoundingBoxRight)
  }
  // Una palabra más ancha que el renglón queda sola: el texto nunca se corta.
  function partir(palabras,size,ancho) {
    const renglones = []
    for (const p of palabras) {
      const junto = renglones.length && renglones.at(-1)+' '+p
      if (junto && anchoDe(junto,size)<=ancho) renglones[renglones.length-1] = junto
      else renglones.push(p)
    }
    return renglones
  }
  // El ancho más angosto que conserva la cantidad de renglones los empareja.
  function balancear(palabras,size,ancho,cantidad) {
    let a = 1, b = ancho
    while (a<b) {
      const medio = Math.floor((a+b)/2)
      if (partir(palabras,size,medio).length>cantidad) a = medio+1
      else b = medio
    }
    return partir(palabras,size,b)
  }
  // Distancia de cada renglón al que sigue: la del interlineado, o más si la
  // tinta que baja de uno llegara a la que sube del otro.
  function interlinear(renglones,size) {
    return renglones.slice(1).map((r,i)=>Math.max(Math.round(size*INTERLINEADO),
      Math.ceil(medir(renglones[i],size).actualBoundingBoxDescent+medir(r,size).actualBoundingBoxAscent)))
  }
  // Achica desde nominal hasta piso. Si ni así entra, devuelve la versión del
  // piso y el chequeo la rechaza.
  function ajustar(texto,{ancho,alto=Infinity,nominal,piso,maximo=1}) {
    const palabras = texto.split(/[ \t\r\n]+/).filter(Boolean)
    for (let size=nominal;;size=Math.max(piso,size-2)) {
      const entero = anchoDe(texto,size)<=ancho
      const partidos = entero || maximo===1 ? [texto] : partir(palabras,size,ancho)
      const entra = partidos.length<=maximo && partidos.every(r=>anchoDe(r,size)<=ancho)
      if (!entra && size!==piso) continue
      const renglones = entero || maximo===1 ? partidos :
        balancear(palabras,size,ancho,partidos.length)
      const pasos = interlinear(renglones,size)
      // El alto cuenta lo que la tinta haya separado de más.
      const demas = pasos.reduce((suma,paso)=>suma+paso-Math.round(size*INTERLINEADO),0)
      if (size===piso || renglones.length*size*INTERLINEADO+demas<=alto)
        return {size,renglones,pasos}
    }
  }
  return {medir,anchoDe,ajustar,glifo:texto=>[...texto].every(glifo)}
}
