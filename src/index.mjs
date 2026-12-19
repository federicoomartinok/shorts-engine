import { error, ejecutar } from './errores.mjs'
import { cargar } from './leer.mjs'
import { revisar, trabajo } from './trabajo.mjs'
import { VERSION } from './compilar.mjs'

export { VERSION }
import { entorno as herramientas } from './proceso.mjs'

export const entorno=(opciones={})=>ejecutar(herramientas,opciones)
export const chequear=(escenas,opciones={})=>ejecutar(chequeo,opciones,escenas)
export const renderizar=(escenas,opciones={})=>ejecutar(render,opciones,escenas)

function copiar(valor,campo) {
  try { return structuredClone(valor) }
  catch(cause) {
    if(cause?.name!=='DataCloneError') throw cause
    throw Object.assign(error('ENTRADA_NO_COPIABLE',{campo}),{cause})
  }
}

async function chequeo(escenas,{palabras,modulos,signal,alAvanzar,alAvisar}={}) {
  escenas=copiar(escenas,'escenas')
  palabras=copiar(palabras,'palabras')
  return revisar(cargar(escenas,palabras,modulos),{modulos,signal,alAvanzar,alAvisar})
}

async function render(escenas,{palabras,trabajo:dir,modulos,ffmpeg,ffprobe,plazo,
  signal,alAvanzar,alAvisar,candado}={}) {
  if(typeof dir!=='string' || !dir.trim()) throw error('TRABAJO_FALTA',{campo:'trabajo'})
  escenas=copiar(escenas,'escenas')
  palabras=copiar(palabras,'palabras')
  const datos=cargar(escenas,palabras,modulos)
  const informes=await trabajo(dir,datos,undefined,{modulos,ffmpeg,ffprobe,plazo,signal,
    alAvanzar,alAvisar,candado:candado??dir+'/render.lock',devolverLote:true})
  return {version:VERSION,salidas:informes.map(({id,sha256,informe})=>
    ({id,mp4:informe.mp4,sha256:sha256['salida.mp4'],informe}))}
}
