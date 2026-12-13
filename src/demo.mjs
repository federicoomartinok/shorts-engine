import { trabajo } from './trabajo.mjs'
import { leer } from './leer.mjs'
import { componer } from './componer.mjs'
import { marcasDemo } from './formatos.mjs'

try {
  const datos=leer()
  console.log(await trabajo('build/demo',datos,componer,{marcas:marcasDemo(datos.fps)}))
}
catch(e) {
  console.error(e.message)
  process.exitCode=e.message.startsWith('PC ')?3:/ENTORNO|CODIFICADOR/.test(e.message)?2:1
}
