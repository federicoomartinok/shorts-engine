// Los cuadros que se codifican sin partir del anterior (cuadros clave).
import { comprobar } from './errores.mjs'
import { comparable,firmar,vecinos } from './firma.mjs'
import { golpes } from './fondo.mjs'
import { FORMATOS } from './formatos.mjs'
import { dibujante } from './lienzo.mjs'
import { MODULOS } from './modulos.mjs'

// Al final de un golpe la imagen quieta se corre una décima de píxel, y x264 deja casi
// todo el cuadro anterior: un video bueno se parecía más al vecino que al suyo y se
// rechazaba. Es clave el segundo cuadro del par que menos cambia, y si hay varios
// iguales, del último. Son los mismos pares que compara el control, no solo los seguidos:
// a veces un cuadro recién se distingue del que está dos atrás. No alcanza con buscar el
// último par, porque ahí puede cambiar un subtítulo.
// Las escenas con movimiento llevan otro control. Se dibuja antes de codificar porque
// FFmpeg recibe la lista al arrancar.
export async function claves(l,{modulos=MODULOS,signal}={}) {
  const lista=[]
  for (const e of l.escenas) {
    const planos=!e.movimiento && modulos[e.anim].fondo?.(e.parametros,l.formato)
    const tramos=planos ? golpes(planos,e,l.fps) : []
    if (!tramos.length) continue
    // Uno por escena: así no se juntan en memoria las imágenes de todas.
    const d=dibujante(l,modulos)
    try {
      for (const {desde,ultimo} of tramos) {
        const previas=[]
        let menor=Infinity, clave
        for (let f=desde;f<=ultimo;f++) {
          comprobar(signal)
          await d.preparar(e,f)
          const firma=firmar(d.dibujar(f).data(),FORMATOS[l.formato].ancho)
          for (const previa of previas) {
            const cambio=comparable(previa,firma)
            if (cambio && cambio<=menor) [menor,clave]=[cambio,f]
          }
          previas.push(firma)
          if (previas.length>vecinos(l.fps)) previas.shift()
          // La memoria nativa del lienzo se libera recién al ceder el turno.
          await new Promise(setImmediate)
        }
        if (clave!==undefined) lista.push(clave)
      }
    } finally { await d.cerrar() }
  }
  return lista
}
