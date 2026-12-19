import { cargar } from './leer.mjs'
import { revisar, trabajo } from './trabajo.mjs'
import { VERSION } from './compilar.mjs'

export { VERSION }
export { entorno } from './proceso.mjs'

function copiar(valor,campo) {
  try { return structuredClone(valor) }
  catch(cause) {
    if(cause?.name!=='DataCloneError') throw cause
    throw Object.assign(Error('No se pudo copiar '+campo,{cause}),{
      codigo:'ENTRADA_NO_COPIABLE',
      ingles:'Could not copy '+campo+'. Use plain JSON data without functions.'
    })
  }
}

export async function chequear(escenas,{palabras,modulos,signal,alAvanzar,alAvisar}={}) {
  signal?.throwIfAborted()
  escenas=copiar(escenas,'escenas')
  palabras=copiar(palabras,'palabras')
  return revisar(cargar(escenas,palabras,modulos),{modulos,signal,alAvanzar,alAvisar})
}

export async function renderizar(escenas,{palabras,trabajo:dir,modulos,ffmpeg,ffprobe,plazo,
  signal,alAvanzar,alAvisar,candado}={}) {
  if(typeof dir!=='string' || !dir.trim()) throw Error('Falta trabajo')
  signal?.throwIfAborted()
  escenas=copiar(escenas,'escenas')
  palabras=copiar(palabras,'palabras')
  const datos=cargar(escenas,palabras,modulos)
  const informes=await trabajo(dir,datos,undefined,{modulos,ffmpeg,ffprobe,plazo,signal,
    alAvanzar,alAvisar,candado:candado??dir+'/render.lock',devolverLote:true})
  return {version:VERSION,salidas:informes.map(({id,sha256,informe})=>
    ({id,mp4:informe.mp4,sha256:sha256['salida.mp4'],informe}))}
}
