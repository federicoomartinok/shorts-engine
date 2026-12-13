import { trabajo } from './trabajo.mjs'
import { leer } from './leer.mjs'
import { componer } from './componer.mjs'
import { marcasDemo } from './formatos.mjs'

try {
  const datos=leer()
  for(const informe of await trabajo('build/demo',datos,componer,{marcas:marcasDemo(datos.fps)})) {
    console.log(informe)
    console.log('MP4 aprobado',informe.mp4)
  }
}
catch(e) {
  console.error(e.message)
  process.exitCode=e.message.startsWith('PC ')?3:/ENTORNO|CODIFICADOR/.test(e.message)?2:1
}
