import { salidaDemo } from './errores.mjs'
import { trabajo } from './trabajo.mjs'
import { leer } from './leer.mjs'
import { componer } from './componer.mjs'
import { marcasDemo } from './formatos.mjs'
import { settings } from './files.mjs'
import { results,toEnglish } from './english.mjs'
import { MODULOS } from './modulos.mjs'

import { setPriority } from 'node:os'

// What a render gives back, with its names in English. The codes are the ones of an escenas.json project.
const REPORT=results(MODULOS,()=>true).result.inside.salidas.items.inside.informe
const say=({codigo,ingles})=>codigo+': '+ingles

const control=new AbortController()
const abortar=()=>control.abort('cancelado')
try {
  const datos=leer()
  // Bajar la prioridad ayuda, no es un requisito.
  try { setPriority(10) }
  catch(e) { if(!['EACCES','EPERM'].includes(e.info?.code)) throw e }
  const config={
    alTerminarChequeo() {
      process.on('SIGINT',abortar)
      process.on('SIGTERM',abortar)
    },
    marcas:marcasDemo(datos.fps),candado:'build/render.lock',signal:control.signal,
    ...settings(),alAvisar:aviso=>console.warn('Warning '+say(aviso)),
    alAvanzar({etapa,tipo,tp}) { if(etapa==='loudnorm') console.log(etapa,tipo,'TP',tp) }
  }
  for(const informe of await trabajo('build/demo',datos,componer,config)) {
    console.log(toEnglish(informe,REPORT))
    console.log('Approved MP4',informe.mp4)
  }
}
catch(e) {
  console.error(e.errores ? e.errores.map(say).join('\n') : e.message)
  if(e.detalle && e.codigo!=='CANCELADO') console.error('Technical details:\n'+e.detalle)
  else if(e.codigo==='INESPERADO') console.error('Original message: '+(e.cause?.message??e.message))
  process.exitCode=salidaDemo(e)
} finally {
  if(control.signal.aborted) process.exitCode=130
  process.off('SIGINT',abortar)
  process.off('SIGTERM',abortar)
}
