import { readFileSync } from 'node:fs'
import { salidaDemo } from './errores.mjs'
import { trabajo } from './trabajo.mjs'
import { leer } from './leer.mjs'
import { componer } from './componer.mjs'
import { marcasDemo } from './formatos.mjs'

import { setPriority } from 'node:os'

const control=new AbortController()
const abortar=()=>control.abort('cancelado')
try {
  const datos=leer()
  setPriority(10)
  const config={
    alTerminarChequeo() {
      process.on('SIGINT',abortar)
      process.on('SIGTERM',abortar)
    },
    marcas:marcasDemo(datos.fps),candado:'build/render.lock',signal:control.signal,
    ffmpeg:process.env.MOTOR_FFMPEG || 'ffmpeg',ffprobe:process.env.MOTOR_FFPROBE || 'ffprobe',
    plazo:Number(process.env.MOTOR_PLAZO_MS??30000),alAvisar:({mensaje})=>console.warn(mensaje),
    alAvanzar({etapa,tipo,tp}) { if(etapa==='loudnorm') console.log(etapa,tipo,'TP',tp) }
  }
  for(const informe of await trabajo('build/demo',datos,componer,config)) {
    console.log(informe)
    console.log('MP4 aprobado',informe.mp4)
  }
  for(const {id,sha256} of JSON.parse(readFileSync('build/demo/aprobado.json')).salidas)
    console.log('HASH',id,sha256['firmas.bin'],sha256['mezcla.wav'])
}
catch(e) {
  console.error(e.message)
  process.exitCode=salidaDemo(e)
} finally {
  if(control.signal.aborted) process.exitCode=130
  process.off('SIGINT',abortar)
  process.off('SIGTERM',abortar)
}
