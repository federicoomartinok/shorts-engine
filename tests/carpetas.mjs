// Carpetas de trabajo de las pruebas de salidas.
import { mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync } from 'node:fs'
import { hash } from '../scripts/reglas.mjs'

export function carpeta(t,nombre) {
  mkdirSync('build',{recursive:true})
  const dir=mkdtempSync('build/'+nombre+'-')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}

// Los bytes del indicador y los de cada archivo de las corridas que nombra.
export const aprobadas=destino=>{
  const bytes=readFileSync(destino+'/aprobado.json')
  return [hash(bytes),...JSON.parse(bytes).salidas.map(({id,corrida})=>{
    const c=destino+'/'+id+'/corridas/'+corrida
    return readdirSync(c).sort().map(n=>n+' '+hash(readFileSync(c+'/'+n)))
  })]
}
