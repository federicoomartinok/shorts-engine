import { error } from './errores.mjs'
export const MARCA = 64
export const colores = Object.freeze({fondo:'#082F35',tinta:'#FFF1CB',enfasis:'#FFB454'})
// Lista cerrada: cada formato tiene que estar probado. minimo es el texto más
// chico admitido; marca, la esquina de la marca de sincronía de la demo. En
// vertical va centrada en el eje del texto, que es el de la zona (en un píxel
// par, para recortarla del video 4:2:0).
export const FORMATOS = Object.freeze({
  horizontal:{ancho:1920,alto:1080,minimo:28,marca:()=>({x:64,y:64})},
  vertical:{ancho:1080,alto:1920,minimo:38,
    marca:zona=>({x:2*Math.round((zona.x0+zona.x1-MARCA)/4),y:64})}
})
// Segundos de las ráfagas y marcas de sincronía. Son de la demo, no de un video.
const SEGUNDOS_DEMO = Object.freeze([1,6,11])
export const marcasDemo = fps => SEGUNDOS_DEMO.map(s=>s*fps)

// Zona segura de una salida: el mayor margen de cada lado manda.
export function zonaSegura(salida) {
  const {ancho,alto}=FORMATOS[salida.formato]
  if (!salida.zonas?.length) throw error('ZONA_FALTA',salida.id+' ZONA_FALTA',{salida:salida.id})
  const mayor=lado=>Math.max(...salida.zonas.map(z=>z[lado]))
  const zona={x0:mayor('izquierda'),y0:mayor('arriba'),x1:ancho-mayor('derecha'),y1:alto-mayor('abajo')}
  if (zona.x0>=zona.x1 || zona.y0>=zona.y1) throw error('ZONA_VACIA',salida.id+' ZONA_VACIA',{salida:salida.id})
  return zona
}
