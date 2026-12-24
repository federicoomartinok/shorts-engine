import { error } from './errores.mjs'
import { createCanvas, GlobalFonts, setTextRenderer } from '@napi-rs/canvas'
import { readFileSync, statSync } from 'node:fs'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
export const rutaPaquete = ruta=>fileURLToPath(new URL('../'+ruta,import.meta.url))
import { hash, recurso } from '../scripts/reglas.mjs'

setTextRenderer('portable')

// Al menos un carácter visible: no alcanzan espacios, controles ni invisibles.
export const VISIBLE = '[^\\p{White_Space}\\p{Default_Ignorable_Code_Point}\\p{Cc}]'

// Qué caracteres tiene una letra, según su tabla cmap. Entre las subtablas
// Unicode manda la que cubre más: formato 12 (todo) y después 4 y 6 (BMP).
function mapa(b) {
  const u = p=>b.readUInt16BE(p), largo = p=>b.readUInt32BE(p)
  let tabla
  for (let i=0;i<u(4);i++) if (b.toString('latin1',12+16*i,16+16*i)==='cmap') tabla = largo(20+16*i)
  if (!tabla) throw error('FUENTE_INCOMPATIBLE')
  const lectores = {12:cmap12,4:cmap4,6:cmap6}
  const subtablas = Array.from({length:u(tabla+2)},(_,i)=>tabla+4+8*i)
    .filter(p=>u(p)===0 || (u(p)===3 && [1,10].includes(u(p+2))))
    .map(p=>tabla+largo(p+4))
  for (const formato of [12,4,6]) {
    const p = subtablas.find(p=>u(p)===formato)
    if (p!==undefined) {
      const tiene = lectores[formato](p,u,largo)
      return letra=>tiene(letra.codePointAt(0))
    }
  }
  throw error('FUENTE_INCOMPATIBLE')
}

function cmap4(p,u) {
  const n = u(p+6)
  return c=>{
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

function cmap6(p,u) {
  const primero = u(p+6), n = u(p+8)
  return c=>c>=primero && c<primero+n && u(p+10+2*(c-primero))!==0
}

function cmap12(p,u,largo) {
  const n = largo(p+12)
  return c=>{
    let a = 0, b = n-1
    while (a<=b) {
      const m = (a+b)>>1, i = p+16+12*m
      if (c<largo(i)) b = m-1
      else if (c>largo(i+4)) a = m+1
      else return largo(i+8)+c-largo(i)!==0
    }
    return false
  }
}

function cargar(fuente) {
  const b = readFileSync(rutaPaquete(fuente.ruta))
  recurso(fuente,b)
  return b
}

// Cada letra se registra una vez, con un nombre que sale de su huella.
const registradas = new Map()
const familiaDe = sha256=>'Motor'+sha256.slice(0,16)
function anotar(familia,b,tiene = mapa(b)) {
  if (registradas.has(familia)) return
  if (!GlobalFonts.register(b,familia)) throw error('FUENTE_REGISTRO')
  registradas.set(familia,tiene)
}
function registrar(fuente) {
  const familia = familiaDe(fuente.sha256)
  if (!registradas.has(familia)) anotar(familia,cargar(fuente))
  return {familia,glifo:registradas.get(familia)}
}
export const glifoDe = fuente=>registrar(fuente).glifo

// Lo más que puede pesar una letra propia. Una con chino, japonés y coreano ronda los 25 MB.
const MB = 1024**2, TOPE = 64
// La letra de quien hace el video. En la línea solo queda su huella, nunca la ruta.
export function letraPropia(ruta) {
  const fallo = (codigo,d)=>error(codigo,{campo:'estilo/letra',archivo:basename(ruta),...d})
  const ilegible = hacer=>{ try { return hacer() } catch { throw fallo('LETRA_ILEGIBLE') } }
  let b
  try {
    const {size} = statSync(ruta)
    if (size<=TOPE*MB) b = readFileSync(ruta)
    else throw fallo('LETRA_PESADA',{pesa:Math.ceil(size/MB),tope:TOPE})
  } catch(e) { throw e.codigo ? e : fallo(['ENOENT','ENOTDIR'].includes(e.code) ? 'LETRA_FALTA' : 'LETRA_ILEGIBLE') }
  const sha256 = hash(b)
  ilegible(()=>{
    const tiene = mapa(b)
    // Una tabla rota recién falla al buscar un carácter.
    anotar(familiaDe(sha256),b,c=>ilegible(()=>tiene(c)))
  })
  return {propia:true,sha256}
}

const ESPACIO = 0.07
export function formato(ctx,size,familia) {
  ctx.lang = 'es'
  ctx.font = size+'px '+familia
  ctx.textAlign = 'center'
  // El contorno angosta los espacios: se le devuelve lo que ocupa.
  ctx.wordSpacing = Math.round(size*ESPACIO)+'px'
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

// La misma caja con el contorno, que sobresale borde píxeles de cada lado.
export const conBorde = ({a,b,c,d},borde=0)=>({a:a-borde,b:b+borde,c:c-borde,d:d+borde})

// La escala de un texto en el cuadro f, alrededor de su punto golpe.x, golpe.y.
const escalaDe = (t,f,escena)=>t.golpe?.escalas[f-escena.inicio]??1

// La caja de cada trozo como se ve en el cuadro f. Con borde, incluye el contorno.
export function cajas(t,f,escena,medir,borde=0) {
  const k = escalaDe(t,f,escena), {x,y} = t.golpe??{x:0,y:0}
  return trozos(t,f,escena).map(p=>{
    const {a,b,c,d} = conBorde(caja(medir(p.texto,t.size),p.x,p.y),borde)
    return {texto:p.texto,a:x+(a-x)*k,b:x+(b-x)*k,c:y+(c-y)*k,d:y+(d-y)*k}
  })
}

let enCurso, pintable
// El id del texto que se está dibujando, para que el chequeo sepa de quién es.
export const escribiendo = ()=>enCurso

// Dibuja sin los trozos que no pasen el filtro. El fondo del texto se conserva,
// y también la silueta de su contorno.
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
    formato(ctx,t.size,t.familia)
    if (t.rect) {
      const {a,b,c,d} = t.rect
      if (t.placa) ctx.fillStyle=t.placa
      ctx.fillRect(a,c,b-a,d-c)
    }
    if (t.color) ctx.fillStyle = t.color
    const base = ctx.fillStyle
    enCurso = t.id
    const escala = escalaDe(t,f,escena)
    if (escala!==1) {
      ctx.translate(t.golpe.x,t.golpe.y)
      ctx.scale(escala,escala)
      ctx.translate(-t.golpe.x,-t.golpe.y)
    }
    const lista = trozos(t,f,escena)
    // Todos los contornos van antes que las letras: ninguno tapa a la de al lado.
    if (t.borde) {
      ctx.strokeStyle = t.contorno
      ctx.lineWidth = 2*t.borde
      ctx.lineJoin = 'round'
      for (const p of lista) ctx.strokeText(p.texto,p.x,p.y)
    }
    lista.forEach((p,i)=>{
      const fuera = pintable && !pintable(t.id,i)
      if (fuera && !t.borde) return
      ctx.fillStyle = fuera ? t.contorno : p.destacado ? t.destacado : base
      ctx.fillText(p.texto,p.x,p.y)
    })
  } finally {
    enCurso = undefined
    ctx.restore()
  }
}

// Funciones de texto comunes a las composiciones y al chequeo.
export function recursos(fuente) {
  const {familia,glifo} = registrar(fuente)
  const ctx = createCanvas(1,1).getContext('2d')
  const metricas = new Map()
  function medir(texto,size) {
    const clave = size+' '+texto
    if (!metricas.has(clave)) {
      formato(ctx,size,familia)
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
  function interlinear(renglones,size,interlineado) {
    return renglones.slice(1).map((r,i)=>Math.max(Math.round(size*interlineado),
      Math.ceil(medir(renglones[i],size).actualBoundingBoxDescent+medir(r,size).actualBoundingBoxAscent)))
  }
  // Achica desde nominal hasta piso. Si ni así entra, devuelve la versión del
  // piso y el chequeo la rechaza. Con partirSiempre, un máximo de un renglón
  // también se parte: así se sabe cuántos harían falta.
  function ajustar(texto,{ancho,alto=Infinity,nominal,piso,maximo=1,partirSiempre=false,interlineado=INTERLINEADO}) {
    const palabras = texto.split(/[ \t\r\n]+/).filter(Boolean)
    for (let size=nominal;;size=Math.max(piso,size-2)) {
      const entero = anchoDe(texto,size)<=ancho
      const uno = entero || (maximo===1 && !partirSiempre)
      const partidos = uno ? [texto] : partir(palabras,size,ancho)
      const entra = partidos.length<=maximo && partidos.every(r=>anchoDe(r,size)<=ancho)
      if (!entra && size!==piso) continue
      const renglones = uno ? partidos :
        balancear(palabras,size,ancho,partidos.length)
      const pasos = interlinear(renglones,size,interlineado)
      // El alto cuenta lo que la tinta haya separado de más.
      const demas = pasos.reduce((suma,paso)=>suma+paso-Math.round(size*interlineado),0)
      if (size===piso || renglones.length*size*interlineado+demas<=alto)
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
  return {familia,medir,anchoDe,ajustar,interlinear,tramos,glifo:texto=>[...texto].every(glifo)}
}
