import { error } from './errores.mjs'
import { createCanvas, GlobalFonts, setTextRenderer } from '@napi-rs/canvas'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
export const rutaPaquete = ruta=>fileURLToPath(new URL('../'+ruta,import.meta.url))
import { recurso } from '../scripts/reglas.mjs'

setTextRenderer('portable')

// Al menos un carácter visible: no alcanzan espacios, controles ni invisibles.
export const VISIBLE = '[^\\p{White_Space}\\p{Default_Ignorable_Code_Point}\\p{Cc}]'

// Los dos registros Unicode de Archivo Bold usan cmap formato 4 (BMP).
function mapa(b) {
  const u = p=>b.readUInt16BE(p)
  const tabla = b.readUInt32BE(b.indexOf('cmap')+8)
  const p = tabla+b.readUInt32BE(tabla+8)
  if (u(p)!==4) throw error('FUENTE_INCOMPATIBLE','ENTORNO cmap incompatible')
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

function cargar(fuente) {
  const b = readFileSync(rutaPaquete(fuente.ruta))
  recurso(fuente,b)
  return b
}

export function glifoDe(fuente) {
  return mapa(cargar(fuente))
}

let glifo
function registrar(fuente) {
  const b = cargar(fuente)
  if (!glifo) {
    if (!GlobalFonts.registerFromPath(rutaPaquete(fuente.ruta),'MotorBold')) throw error('FUENTE_REGISTRO','ENTORNO fuente')
    glifo = mapa(b)
  }
}

export function formato(ctx,size) {
  ctx.lang = 'es'
  ctx.font = size+'px MotorBold'
  ctx.textAlign = 'center'
}

export const INTERLINEADO = 1.12

// Lo que un texto de la disposición muestra en el cuadro f: un trozo por renglón,
// o por tramo si el renglón tiene palabras con énfasis, ya corrido.
export function trozos(t,f,escena) {
  const dx = t.dx?.[f-escena.inicio]??0, dy = t.dy?.[f-escena.inicio]??0
  return t.renglones.flatMap(r=>(r.tramos??[r]).map(p=>
    ({texto:p.texto,x:p.x+dx,y:r.y+dy,destacado:p.desde<=f && f<p.hasta})))
}

export const visible = (t,f)=>f>=t.desde && f<t.hasta

// La caja de la tinta, con el origen en x,y y el estado actual del contexto.
export function caja(m,x,y) {
  return {a:x-m.actualBoundingBoxLeft,b:x+m.actualBoundingBoxRight,
    c:y-m.actualBoundingBoxAscent,d:y+m.actualBoundingBoxDescent}
}

let enCurso, pintable
// El id del texto que se está dibujando, para que el chequeo sepa de quién es.
export const escribiendo = ()=>enCurso

// Dibuja sin los trozos que no pasen el filtro. El fondo del texto se conserva.
export function filtrando(filtro,dibujar) {
  pintable = filtro
  try { return dibujar() }
  finally { pintable = undefined }
}

// La única función que dibuja texto. Los módulos le pasan un texto de su
// disposición; fuera de su intervalo no dibuja nada.
export function escribir(ctx,t,f,escena) {
  if (!visible(t,f)) return
  ctx.save()
  try {
    formato(ctx,t.size)
    if (t.rect) {
      const {a,b,c,d} = t.rect
      ctx.fillRect(a,c,b-a,d-c)
    }
    if (t.color) ctx.fillStyle = t.color
    const base = ctx.fillStyle
    enCurso = t.id
    trozos(t,f,escena).forEach((p,i)=>{
      if (pintable && !pintable(t.id,i)) return
      ctx.fillStyle = p.destacado ? t.destacado : base
      ctx.fillText(p.texto,p.x,p.y)
    })
  } finally {
    enCurso = undefined
    ctx.restore()
  }
}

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
  // piso y el chequeo la rechaza. Con partirSiempre, un máximo de un renglón
  // también se parte: así se sabe cuántos harían falta.
  function ajustar(texto,{ancho,alto=Infinity,nominal,piso,maximo=1,partirSiempre=false}) {
    const palabras = texto.split(/[ \t\r\n]+/).filter(Boolean)
    for (let size=nominal;;size=Math.max(piso,size-2)) {
      const entero = anchoDe(texto,size)<=ancho
      const uno = entero || (maximo===1 && !partirSiempre)
      const partidos = uno ? [texto] : partir(palabras,size,ancho)
      const entra = partidos.length<=maximo && partidos.every(r=>anchoDe(r,size)<=ancho)
      if (!entra && size!==piso) continue
      const renglones = uno ? partidos :
        balancear(palabras,size,ancho,partidos.length)
      const pasos = interlinear(renglones,size)
      // El alto cuenta lo que la tinta haya separado de más.
      const demas = pasos.reduce((suma,paso)=>suma+paso-Math.round(size*INTERLINEADO),0)
      if (size===piso || renglones.length*size*INTERLINEADO+demas<=alto)
        return {size,renglones,pasos}
    }
  }
  // Parte un renglón centrado en x para que las palabras con énfasis se puedan
  // pintar aparte. ventanas lleva el número de palabra dentro del renglón.
  function tramos(texto,x,size,ventanas) {
    const palabras = texto.split(' ')
    const ancho = n=>medir(palabras.slice(0,n).join(' '),size).width
    const izquierda = x-ancho(palabras.length)/2
    const lista = []
    for (let i=0;i<palabras.length;) {
      let j = i+1
      if (!ventanas[i]) while (j<palabras.length && !ventanas[j]) j++
      const trozo = palabras.slice(i,j).join(' ')
      const propio = medir(trozo,size).width
      lista.push({texto:trozo,x:izquierda+ancho(j)-propio/2,...ventanas[i]})
      i = j
    }
    return lista
  }
  return {medir,anchoDe,ajustar,tramos,glifo:texto=>[...texto].every(glifo)}
}
