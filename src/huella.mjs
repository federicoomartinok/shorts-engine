import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'

export async function huella(ruta) {
  const hash=createHash('sha256')
  for await(const datos of createReadStream(ruta)) hash.update(datos)
  return hash.digest('hex')
}
