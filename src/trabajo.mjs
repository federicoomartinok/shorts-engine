import { mkdirSync,rmSync } from 'node:fs'
import { setPriority,freemem } from 'node:os'
import { leer } from './leer.mjs'
import { compilar } from './compilar.mjs'
import { entorno } from './proceso.mjs'
import { componer } from './componer.mjs'
import { publicar } from './verificar.mjs'

export async function trabajo(dir,datos=leer(),render=componer) {
  setPriority(10)
  const l=compilar(datos)
  if (freemem()<1024**3) throw Error('PC sin memoria libre')
  mkdirSync(dir,{recursive:true})
  const guardia='build/render.lock'
  try { mkdirSync(guardia) } catch(e) {
    if (e.code==='EEXIST') throw Error('PC ocupada')
    throw e
  }
  try {
    await entorno()
    const inicio=performance.now()
    await render(l,dir)
    const segundos=(performance.now()-inicio)/1000
    const resultado=await publicar(dir)
    return {...resultado,segundos,maxKiBNode:process.resourceUsage().maxRSS}
  } finally { rmSync(guardia,{recursive:true}) }
}
