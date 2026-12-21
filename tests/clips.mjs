// Clip corto a cualquier fps, para las pruebas del reloj.
import { leer } from '../src/leer.mjs'
import { componer } from '../src/componer.mjs'
import { solo, trabajo } from './comun.mjs'

// Dos escenas de un segundo. La voz de la segunda arranca en el segundo 1,
// donde van la ráfaga y la marca de sincronía.
export function clip(fps,extra) {
  const datos=leer()
  const toma=(...tramos)=>tramos.map(([inicio,fin])=>({palabra:'uno',inicio,fin}))
  datos.fps=fps
  datos.total=1
  datos.palabras={antes:toma([4800,28800]),despues:toma([0,24000],[28800,43200])}
  const escena=(id,cambios)=>({id,anim:'tarjeta',parametros:{rotulo:id.toUpperCase(),texto:'Clip corto'},
    voz:[{toma:id,frase:datos.palabras[id].map(p=>p.palabra).join(' ')}],ventana:48000,...cambios})
  datos.escenas=[escena('antes'),escena('despues',{veredicto:{valor:'CIERTO',en:'fin-0.3'}})]
  return {...datos,...extra}
}

export const renderizar=async(raiz,formato,datos,fps)=>
  (await trabajo(raiz,solo(formato,datos),componer,{marcas:[fps]}))[0]
