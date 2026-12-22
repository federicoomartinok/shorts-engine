// Las animaciones que un guion puede nombrar en anim. Sumar una es crear su
// archivo y agregarla acá.
import { registrar } from './registro.mjs'
import { imagen } from './imagen.mjs'
import { tarjeta } from './tarjeta.mjs'
import { conCredito, conDestacado } from './rotulos.mjs'
import { dato } from './dato.mjs'
import { cierre } from './cierre.mjs'

export const MODULOS = registrar({
  tarjeta, imagen: conDestacado('titulo',conCredito(imagen)), dato, cierre
})
