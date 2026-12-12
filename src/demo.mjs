import { trabajo } from './trabajo.mjs'
import { leer } from './leer.mjs'
import { componer } from './componer.mjs'
import { MARCAS_DEMO } from './formatos.mjs'

try { console.log(await trabajo('build/demo',leer(),componer,{marcas:MARCAS_DEMO})) }
catch(e) {
  console.error(e.message)
  process.exitCode=e.message.startsWith('PC ')?3:/ENTORNO|CODIFICADOR/.test(e.message)?2:1
}
