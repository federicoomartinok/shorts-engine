import { existsSync,mkdirSync,rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { tomar } from './guardia.mjs'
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
  const liberar=tomar()
  try {
    await entorno()
    // Nada de una corrida anterior puede pasar por el resultado de esta.
    for (const nombre of ['salida.part.mp4','linea.json','firmas.bin','mezcla.wav'])
      rmSync(dir+'/'+nombre,{force:true})
    const corrida=randomUUID()
    const inicio=performance.now()
    await render({...l,corrida},dir)
    const segundos=(performance.now()-inicio)/1000
    if (!existsSync(dir+'/salida.part.mp4')) throw Error('CODIFICADOR no escribió el candidato')
    const resultado=await publicar(dir,corrida)
    return {...resultado,segundos,maxKiBNode:process.resourceUsage().maxRSS}
  } finally { liberar() }
}
