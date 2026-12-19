import { cargar } from './leer.mjs'
import { revisar, trabajo } from './trabajo.mjs'
import { VERSION } from './compilar.mjs'

import { setPriority } from 'node:os'
export { VERSION }
export { entorno } from './proceso.mjs'

export async function chequear(escenas,{palabras,modulos,signal,alAvanzar,alAvisar}={}) {
  setPriority(10)
  signal?.throwIfAborted()
  return revisar(cargar(escenas,palabras,modulos),{modulos,signal,alAvanzar,alAvisar})
}

export async function renderizar(escenas,{palabras,trabajo:dir,modulos,ffmpeg,ffprobe,plazo,
  signal,alAvanzar,alAvisar,candado}={}) {
  if(typeof dir!=='string' || !dir.trim()) throw Error('Falta trabajo')
  setPriority(10)
  signal?.throwIfAborted()
  const datos=cargar(escenas,palabras,modulos)
  const informes=await trabajo(dir,datos,undefined,{modulos,ffmpeg,ffprobe,plazo,signal,
    alAvanzar,alAvisar,candado:candado??dir+'/render.lock',devolverLote:true})
  return {version:VERSION,salidas:informes.map(({id,sha256,informe})=>
    ({id,mp4:informe.mp4,sha256:sha256['salida.mp4'],informe}))}
}
