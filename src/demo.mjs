import { trabajo } from './trabajo.mjs'

try { console.log(await trabajo('build/demo')) }
catch(e) {
  console.error(e.message)
  process.exitCode=e.message.startsWith('PC ')?3:/ENTORNO|CODIFICADOR/.test(e.message)?2:1
}
