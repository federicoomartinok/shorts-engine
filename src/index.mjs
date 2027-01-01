import { error, ejecutar } from './errores.mjs'
import { cargar, validarEsquemas } from './leer.mjs'
import { cargarImagenes, carpetaImagenes } from './imagenes.mjs'
import { cargarClips, carpetaClips } from './clip.mjs'
import { preparar, senal } from './grabacion.mjs'
import { toInternal } from './names.mjs'
import { prepararMusica } from './musica.mjs'
import { componer } from './componer.mjs'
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

// Sin voces, los datos salen de las palabras escritas. Con voces, las grabaciones
// se comprueban y completan lo que falte.
async function datosDe(escenas,opciones) {
  escenas=copiar(escenas,'escenas')
  let palabras=copiar(opciones.palabras,'palabras')
  const voces=copiar(opciones.voces,'voces')
  const imagenes=copiar(opciones.imagenes,'imagenes')
  const clips=copiar(opciones.clips,'clips')
  const {modulos,grabacion,ffmpeg,ffprobe,signal,plazo}=opciones
  ;[escenas,palabras]=toInternal(escenas,palabras,modulos)
  let musica
  const entrada=async huellas=>cargarClips(await cargarImagenes(cargar(escenas,palabras,modulos,huellas,musica?.ficha),
    modulos,imagenes,opciones[carpetaImagenes]),modulos,clips,opciones[carpetaClips],{ffmpeg,ffprobe,signal,plazo})
  if(grabacion!==undefined && voces!==undefined) throw error('FUENTES_DE_VOZ',{archivos:'grabacion, voces'})
  if(voces===undefined && grabacion===undefined) {
    if(imagenes!==undefined || opciones.musica!==undefined || clips!==undefined)
      validarEsquemas(escenas,palabras,modulos,undefined,imagenes,opciones.musica,clips)
    musica=await prepararMusica(escenas,opciones.musica,opciones)
    return {datos:await entrada(),musica}
  }
  palabras??={}
  validarEsquemas(escenas,palabras,modulos,grabacion===undefined?voces:{grabacion},imagenes,opciones.musica,clips)
  musica=await prepararMusica(escenas,opciones.musica,opciones)
  const listas=await preparar(escenas,palabras,voces,opciones)
  const huellas=Object.fromEntries(Object.entries(listas.grabadas).map(([toma,g])=>
    [toma,g.desde===undefined?g.sha256:[g.sha256,g.desde,g.muestras]]))
  palabras=listas.palabras
  return {datos:await entrada(huellas),grabadas:listas.grabadas,musica}
}

async function chequeo(escenas,opciones={}) {
  const {modulos,signal,alAvanzar,alAvisar}=opciones
  const {datos,musica}=await datosDe(escenas,opciones)
  return revisar(datos,{modulos,musica,signal,alAvanzar,alAvisar})
}

async function render(escenas,opciones={}) {
  const {trabajo:dir,modulos,ffmpeg,ffprobe,plazo,signal,alAvanzar,alAvisar,candado}=opciones
  if(typeof dir!=='string' || !dir.trim()) throw error('TRABAJO_FALTA',{campo:'trabajo'})
  const {datos,grabadas,musica}=await datosDe(escenas,opciones)
  const conVoz=grabadas && (async(l,carpeta,config)=>componer(l,carpeta,config,await senal(l,grabadas,config)))
  const informes=await trabajo(dir,datos,conVoz,{modulos,musica,ffmpeg,ffprobe,plazo,signal,
    alAvanzar,alAvisar,candado:candado??dir+'/render.lock',devolverLote:true})
  return {version:VERSION,salidas:informes.map(({id,sha256,informe})=>
    ({id,mp4:informe.mp4,sha256:sha256['salida.mp4'],informe}))}
}
