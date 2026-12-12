import { existsSync,mkdirSync,rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { tomar } from './guardia.mjs'
import { setPriority,freemem } from 'node:os'
import { leer } from './leer.mjs'
import { compilar } from './compilar.mjs'
import { entorno } from './proceso.mjs'
import { componer } from './componer.mjs'
import { publicar } from './verificar.mjs'

// Las salidas se hacen de a una, cada una en su carpeta. Todas se compilan antes
// del primer render. Si una falla, las ya publicadas y los másters anteriores
// quedan como estaban.
export async function trabajo(dir,datos=leer(),render=componer,{marcas}={}) {
  setPriority(10)
  const lineas=[]
  for (const salida of datos.salidas) {
    lineas.push(compilar(datos,{salida,marcas}))
    // La memoria nativa del chequeo se libera recién al ceder el turno.
    await new Promise(setImmediate)
  }
  if (freemem()<1024**3) throw Error('PC sin memoria libre')
  mkdirSync(dir,{recursive:true})
  const liberar=tomar()
  try {
    await entorno()
    const resultados=[]
    for (const l of lineas) resultados.push(await salida(dir+'/'+l.salida,l,render))
    return resultados
  } finally { liberar() }
}

async function salida(dir,l,render) {
  mkdirSync(dir,{recursive:true})
  // Nada de una corrida anterior puede pasar por el resultado de esta.
  for (const nombre of ['salida.part.mp4','linea.json','firmas.bin','mezcla.wav'])
    rmSync(dir+'/'+nombre,{force:true})
  const corrida=randomUUID()
  const inicio=performance.now()
  await render({...l,corrida},dir)
  const segundos=(performance.now()-inicio)/1000
  if (!existsSync(dir+'/salida.part.mp4')) throw Error('CODIFICADOR no escribió el candidato')
  const resultado=await publicar(dir,corrida)
  return {salida:l.salida,formato:l.formato,...resultado,segundos,
    segundosTotales:(performance.now()-inicio)/1000,maxKiBNode:process.resourceUsage().maxRSS}
}
