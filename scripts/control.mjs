import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { mensaje, privacidad, privacidadArchivo, tamano, licencias, recurso, cambiosEnTests } from './reglas.mjs'

// Sin maxBuffer, Node corta en 1 MB y un archivo registrado más pesado no se puede controlar.
const git = (...args) => execFileSync('git',args,{windowsHide:true,maxBuffer:64*1024**2})
const modo = process.argv[2]
if (modo === 'mensaje') {
  mensaje(readFileSync(process.argv[3],'utf8'),true)
} else {
  const leer = ruta => modo === 'staged' ? git('show',':'+ruta) : readFileSync(ruta)
  const recursos = JSON.parse(leer('assets.json'))
  const archivos = git('ls-files','-z').toString().split('\0').filter(Boolean)
  licencias(JSON.parse(leer('package-lock.json')))
  for (const ruta of archivos) {
    try {
      const datos = leer(ruta)
      const item = recursos.find(r => r.ruta === ruta)
      privacidad(ruta)
      tamano(ruta,datos.length,item)
      if (item || /^(assets|tests\/oro)\/|\.(ttf|png)$/i.test(ruta)) recurso(item,datos)
      privacidadArchivo(ruta,datos,item)
    } catch (e) { throw Error(e.message+' en archivo '+archivos.indexOf(ruta)) }
  }
  for (const item of recursos) if (!archivos.includes(item.ruta)) throw Error('Falta recurso')
  if (modo !== 'staged') {
    mensaje(git('log','--format=%B').toString(),true)
    mensaje(process.env.PR_BODY ?? '')
    // Solo en el CI de un PR, que dice contra qué commit comparar.
    const base=process.env.PR_BASE
    if (base) cambiosEnTests(git('diff','--name-only','--no-renames','-z',base+'...HEAD').toString().split('\0'),process.env.PR_BODY ?? '')
  }
}
