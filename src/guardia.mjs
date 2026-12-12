import {
  mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync,
  rmdirSync, unlinkSync, writeFileSync
} from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'

function vivo(archivo) {
  let pid
  try { pid=Number(readFileSync(archivo,'utf8')) }
  catch (e) {
    if (['ENOENT','EACCES','EPERM'].includes(e.code)) return false
    throw e
  }
  if (!Number.isInteger(pid) || pid<=0 || pid>0x7fffffff) return false
  try { process.kill(pid,0); return true }
  catch (e) {
    if (e.code==='ESRCH') return false
    if (e.code==='EPERM') return true
    throw e
  }
}

// Cada adquisición tiene un archivo distinto. Un segundo recuperador nunca
// borra el archivo del ganador y rmdir solo puede quitar directorios vacíos.
function retirar(dir,archivos) {
  for (const nombre of archivos) {
    try { unlinkSync(join(dir,nombre)) }
    catch (e) { if (e.code!=='ENOENT') throw e }
  }
  try { rmdirSync(dir) }
  catch (e) { if (!['ENOENT','ENOTEMPTY','EEXIST'].includes(e.code)) throw e }
}

export function tomar(dir='build/render.lock') {
  mkdirSync(dirname(dir),{recursive:true})
  const temporal=mkdtempSync(join(dirname(dir),basename(dir)+'-'))
  const nombre=randomUUID()+'.pid'
  let adquirido=false, recuperado=false
  try {
    writeFileSync(join(temporal,nombre),String(process.pid))
    // Publicar el directorio ya poblado impide observar una creación a medias.
    for (;;) {
      let archivos
      try { archivos=readdirSync(dir) }
      catch (e) { if (e.code!=='ENOENT') throw e }
      if (archivos) {
        if (archivos.some(n=>vivo(join(dir,n)))) throw Error('PC ocupada')
        retirar(dir,archivos)
        recuperado=true
      }
      try { renameSync(temporal,dir) }
      catch (e) {
        if (['EEXIST','ENOTEMPTY'].includes(e.code)) continue
        if (process.platform==='win32' && e.code==='EPERM') {
          // Windows también usa EPERM si el destino ya existe.
          try { readdirSync(dir); continue } catch { throw e }
        }
        throw e
      }
      adquirido=true
      if (recuperado) console.warn('Se recuperó el candado de render huérfano')
      return ()=>retirar(dir,[nombre])
    }
  } finally {
    if (!adquirido) retirar(temporal,[nombre])
  }
}
