import { trabajo } from './trabajo.mjs'
import { leer } from './leer.mjs'
import { componer } from './componer.mjs'
import { MARCAS_DEMO } from './formatos.mjs'

try {
  for(const informe of await trabajo('build/demo',leer(),componer,{marcas:MARCAS_DEMO})) {
    console.log(informe)
    console.log('MP4 aprobado',informe.mp4)
  }
}
catch(e) {
  console.error(e.message)
  process.exitCode=e.message.startsWith('PC ')?3:/ENTORNO|CODIFICADOR/.test(e.message)?2:1
}
