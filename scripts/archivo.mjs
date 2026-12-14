import { readFileSync } from 'node:fs'
import { hash } from './reglas.mjs'

export function verificar(ruta,sha,bytes) {
  const datos=readFileSync(ruta)
  if(hash(datos)!==sha || datos.length!==Number(bytes)) throw Error('SHA256 o tamaño incorrecto')
}

if(import.meta.main) verificar(...process.argv.slice(2))
