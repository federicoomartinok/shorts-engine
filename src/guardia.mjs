import {
  mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync,
  rmdirSync, statSync, unlinkSync, writeFileSync
} from 'node:fs'
import { execFileSync } from 'node:child_process'
import { basename, dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'

// Lo que distingue a un proceso de otro que después reciba el mismo PID: su
// arranque según el sistema (y el de la PC en Linux). null si no se puede saber.
function nacimiento(pid) {
  try {
    if (process.platform==='win32') {
      const ft=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
        '(Get-CimInstance Win32_Process -Filter "ProcessId='+pid+'").CreationDate.ToFileTimeUtc()'],
      {windowsHide:true,timeout:15000,stdio:['ignore','pipe','ignore']}).toString().trim()
      return /^\d+$/.test(ft) ? {marca:ft,desde:Number(ft)/10000-11644473600000} : null
    }
    const stat=readFileSync('/proc/'+pid+'/stat','utf8')
    const ticks=stat.slice(stat.lastIndexOf(')')+2).split(' ')[19]
    const arranque=readFileSync('/proc/sys/kernel/random/boot_id','utf8').trim()
    const encendido=Number(readFileSync('/proc/stat','utf8').match(/^btime (\d+)/m)[1])
    // /proc cuenta en centésimas de segundo.
    return {marca:arranque+'-'+ticks,desde:(encendido+ticks/100)*1000}
  } catch { return null }
}
let propio

function esElDueno(archivo,pid) {
  const actual=nacimiento(pid)
  if (!actual) return true
  const marca=/_([0-9a-f-]+)\.pid$/.exec(archivo)?.[1]
  if (marca) return marca===actual.marca
  // Sin marca: quien nació después de escrito el candado no pudo escribirlo.
  try { return actual.desde<=statSync(archivo).mtimeMs+60000 }
  catch (e) { if (e.code==='ENOENT') return false; throw e }
}

// Devuelve el PID del dueño si sigue vivo.
function vivo(archivo) {
  let pid
  try { pid=Number(readFileSync(archivo,'utf8')) }
  catch (e) {
    if (['ENOENT','EACCES','EPERM'].includes(e.code)) return false
    throw e
  }
  if (!Number.isInteger(pid) || pid<=0 || pid>0x7fffffff) return false
  try { process.kill(pid,0) }
  catch (e) {
    if (e.code==='ESRCH') return false
    if (e.code!=='EPERM') throw e
  }
  return esElDueno(archivo,pid) && pid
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
  propio??=nacimiento(process.pid)
  const nombre=randomUUID()+(propio?'_'+propio.marca:'')+'.pid'
  let adquirido=false, recuperado=false, reintentos=0
  try {
    writeFileSync(join(temporal,nombre),String(process.pid))
    // Publicar el directorio ya poblado impide observar una creación a medias.
    for (;;) {
      try {
        let archivos
        try { archivos=readdirSync(dir) }
        catch (e) { if (e.code!=='ENOENT') throw e }
        if (archivos) {
          for (const n of archivos) {
            const pid=vivo(join(dir,n))
            if (pid) throw Error('PC ocupada: candado '+join(dir,n)+' del PID '+pid)
          }
          recuperado=true
          retirar(dir,archivos)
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
      } catch (e) {
        // En Windows, EPERM en cualquier paso puede ser que otro esté cambiando
        // el candado: se vuelve a mirar quién lo tiene, hasta 50 veces.
        if (process.platform!=='win32' || e.code!=='EPERM' || ++reintentos>50) throw e
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,10)
      }
    }
  } finally {
    if (!adquirido) retirar(temporal,[nombre])
  }
}
