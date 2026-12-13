import { existsSync,mkdirSync,rmSync,readdirSync,readFileSync,renameSync,writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { tomar } from './guardia.mjs'
import { setPriority,freemem } from 'node:os'
import { leer } from './leer.mjs'
import { compilar } from './compilar.mjs'
import { entorno } from './proceso.mjs'
import { componer } from './componer.mjs'
import { huella } from './huella.mjs'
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
    const lote=[]
    try {
      for(const l of lineas) {
        const destino=dir+'/'+l.salida
        const corrida=randomUUID()
        const carpeta=destino+'/corridas/'+corrida
        mkdirSync(carpeta,{recursive:true})
        const item={destino,corrida,temporal:destino+'/'+corrida+'.tmp'}
        lote.push(item)
        item.informe=await preparar(carpeta,l,render,item)
      }
      // Una falla de render o QA en la última salida conserva todo el lote previo.
      confirmar(lote)
      return lote.map(item=>item.informe)
    } finally {
      for(const item of lote) limpiar(item)
    }
  } finally { liberar() }
}

// Si el sistema rechaza un rename posterior, restaurar los indicadores previos
// antes de limpiar. Las carpetas anteriores siguen intactas hasta ese momento.
export function confirmar(lote) {
  const cambios=[]
  try {
    for(const {destino,temporal} of lote) {
      const ruta=destino+'/aprobado.json'
      const anterior=existsSync(ruta) ? readFileSync(ruta) : null
      renameSync(temporal,ruta)
      cambios.push({ruta,temporal,anterior})
    }
  } catch(error) {
    for(const {ruta,temporal,anterior} of cambios.reverse()) {
      if(anterior) {
        writeFileSync(temporal,anterior)
        renameSync(temporal,ruta)
      } else rmSync(ruta)
    }
    throw error
  }
}

function limpiar({destino,corrida,temporal}) {
  try {
    rmSync(temporal,{force:true})
    const ruta=destino+'/aprobado.json'
    const vigente=existsSync(ruta) && JSON.parse(readFileSync(ruta)).corrida
    const raiz=destino+'/corridas'
    for(const id of readdirSync(raiz)) {
      if(id!==vigente && id!==corrida) rmSync(raiz+'/'+id,{recursive:true,force:true})
    }
  } catch(e) { console.warn('No se pudo limpiar',destino,e.code) }
}

async function preparar(dir,l,render,{corrida,temporal}) {
  const inicio=performance.now()
  let segundos,resultado
  try {
    await render({...l,corrida},dir)
    segundos=(performance.now()-inicio)/1000
    if (!existsSync(dir+'/salida.part.mp4')) throw Error('CODIFICADOR no escribió el candidato')
    resultado=await publicar(dir,corrida)
  } finally {
    for(const nombre of readdirSync(dir)) {
      if(!['salida.part.mp4','salida.mp4','linea.json','firmas.bin','mezcla.wav'].includes(nombre))
        rmSync(dir+'/'+nombre,{recursive:true,force:true})
    }
  }
  const sha256={}
  for(const nombre of ['salida.mp4','linea.json','firmas.bin','mezcla.wav'])
    sha256[nombre]=await huella(dir+'/'+nombre)
  writeFileSync(temporal,JSON.stringify({corrida,sha256},null,2))
  return {salida:l.salida,formato:l.formato,mp4:dir+'/salida.mp4',...resultado,segundos,
    segundosTotales:(performance.now()-inicio)/1000,maxKiBNode:process.resourceUsage().maxRSS}
}
