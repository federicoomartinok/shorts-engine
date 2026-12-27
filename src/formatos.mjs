import { error } from './errores.mjs'
export const MARCA = 64
// El estilo de fábrica. Un guion cambia lo que quiera con su bloque estilo.
export const COLORES = Object.freeze({texto:'#FFFFFF',contorno:'#0E0F13',resaltado:'#4CC9FF',fondo:'#16181D'})
export const TAMANOS = Object.freeze({chico:0.85,normal:1,grande:1.2})
export const ENTRADAS = Object.freeze(['golpe','suave'])
export const LUGARES = Object.freeze(['arriba','centro','abajo'])
export function estiloDe({estilo={}}) {
  return {...estilo,colores:{...COLORES,...estilo.colores},escala:TAMANOS[estilo.tamano??'normal']}
}

// Con menos contraste entre la letra y su contorno, un texto no se lee; con menos
// distancia entre dos colores, no se nota cuál está resaltado.
export const CONTRASTE = 4.5
export const DISTANCIA = 20
const canales = color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255)
  .map(v=>v<=0.04045 ? v/12.92 : ((v+0.055)/1.055)**2.4)
const luminancia = ([r,g,b])=>0.2126*r+0.7152*g+0.0722*b
// Contraste de WCAG 2, de 1 a 21.
export function contraste(uno,otro) {
  const [a,b] = [uno,otro].map(c=>luminancia(canales(c))+0.05)
  return Math.max(a,b)/Math.min(a,b)
}
// Distancia en CIELAB (ΔE de 1976), que también ve los cambios de tono.
function lab(color) {
  const [r,g,b] = canales(color)
  const [x,y,z] = [(0.4124*r+0.3576*g+0.1805*b)/0.9505,luminancia([r,g,b]),(0.0193*r+0.1192*g+0.9505*b)/1.089]
    .map(v=>v>216/24389 ? Math.cbrt(v) : (24389/27*v+16)/116)
  return [116*y-16,500*(x-y),200*(y-z)]
}
export const distancia = (uno,otro)=>Math.hypot(...lab(uno).map((v,i)=>v-lab(otro)[i]))

export const colores = Object.freeze({fondo:COLORES.fondo,tinta:COLORES.texto})
// El eje de los textos y el ancho que les queda. Van centrados en el cuadro: con márgenes
// desparejos el ancho útil se achica igual de los dos lados. Si eso costara más de un cuarto
// del ancho de la zona (una zona corrida hacia un costado), van centrados en la zona.
export function ejeDe(formato,zona) {
  const medio=FORMATOS[formato].ancho/2, ancho=2*Math.min(medio-zona.x0,zona.x1-medio)
  if (ancho>=0.75*(zona.x1-zona.x0)) return {x:medio,ancho}
  const x=Math.round((zona.x0+zona.x1)/2)
  return {x,ancho:2*Math.min(x-zona.x0,zona.x1-x)}
}

// Lista cerrada: cada formato tiene que estar probado. minimo es el texto más
// chico admitido; credito, el tamaño de fuente, que en vertical puede ser menor; marca, la esquina de la marca de sincronía de la demo. En
// vertical va centrada en el eje del texto (en un píxel
// par, para recortarla del video 4:2:0).
export const FORMATOS = Object.freeze({
  horizontal:{ancho:1920,alto:1080,minimo:28,credito:40,marca:()=>({x:64,y:64})},
  vertical:{ancho:1080,alto:1920,minimo:38,credito:28,
    marca:zona=>({x:2*Math.round((2*ejeDe('vertical',zona).x-MARCA)/4),y:64})}
})
// Segundos de las ráfagas y marcas de sincronía. Son de la demo, no de un video.
const SEGUNDOS_DEMO = Object.freeze([1,6,11])
export const marcasDemo = fps => SEGUNDOS_DEMO.map(s=>s*fps)

// Zona segura de una salida: el mayor margen de cada lado manda.
export function zonaSegura(salida) {
  const {ancho,alto}=FORMATOS[salida.formato]
  if (!salida.zonas?.length) throw error('ZONA_FALTA',{salida:salida.id})
  const mayor=lado=>Math.max(...salida.zonas.map(z=>z[lado]))
  const zona={x0:mayor('izquierda'),y0:mayor('arriba'),x1:ancho-mayor('derecha'),y1:alto-mayor('abajo')}
  if (zona.x0>=zona.x1 || zona.y0>=zona.y1) throw error('ZONA_VACIA',{salida:salida.id})
  return zona
}
