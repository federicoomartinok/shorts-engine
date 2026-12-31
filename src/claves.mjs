// Los cuadros que se codifican sin partir del anterior (cuadros clave).
import { comprobar } from './errores.mjs'
import { comparable,firmar } from './firma.mjs'
import { golpes } from './fondo.mjs'
import { FORMATOS } from './formatos.mjs'
import { dibujante } from './lienzo.mjs'
import { MODULOS } from './modulos.mjs'

// Al final de un golpe la imagen quieta se corre una décima de píxel, y x264 deja casi
// todo el cuadro anterior: un video bueno se parecía más al vecino que al suyo y se
// rechazaba. Es el paso que menos cambia de los que el control compara; si hay varios
// iguales, el último. No alcanza con buscar el último: ahí puede cambiar un subtítulo.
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
        let anterior, menor=Infinity, clave
        for (let f=desde;f<=ultimo;f++) {
          comprobar(signal)
          await d.preparar(e,f)
          const firma=firmar(d.dibujar(f).data(),FORMATOS[l.formato].ancho)
          const cambio=anterior && comparable(anterior,firma)
          if (cambio && cambio<=menor) [menor,clave]=[cambio,f]
          anterior=firma
          // La memoria nativa del lienzo se libera recién al ceder el turno.
          await new Promise(setImmediate)
        }
        if (clave!==undefined) lista.push(clave)
      }
    } finally { await d.cerrar() }
  }
  return lista
}
