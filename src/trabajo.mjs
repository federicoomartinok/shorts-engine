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
// del primer render. Un solo indicador, dir/aprobado.json, nombra la corrida de
// cada salida y se cambia una vez, cuando todas pasaron: si algo falla, sigue
// nombrando las anteriores.
export async function trabajo(dir,datos=leer(),render=componer,{marcas,modulos}={}) {
  setPriority(10)
  const lineas=[]
  for (const salida of datos.salidas) {
    lineas.push(await compilar(datos,{salida,marcas,modulos}))
    // La memoria nativa del chequeo se libera recién al ceder el turno.
    await new Promise(setImmediate)
  }
  if (freemem()<1024**3) throw Error('PC sin memoria libre')
  mkdirSync(dir,{recursive:true})
  const liberar=tomar()
  try {
    await entorno()
    const lote=[], temporal=dir+'/'+randomUUID()+'.tmp'
    try {
      for(const l of lineas) {
        const corrida=randomUUID()
        const carpeta=dir+'/'+l.salida+'/corridas/'+corrida
        mkdirSync(carpeta,{recursive:true})
        const item={id:l.salida,corrida}
        lote.push(item)
        Object.assign(item,await preparar(carpeta,l,render,corrida,modulos))
      }
      // Lo verificado antes pudo cambiar mientras se hacían las otras salidas.
      for(const {id,corrida,sha256} of lote) for(const [nombre,verificada] of Object.entries(sha256)) {
        const actual=await huella(dir+'/'+id+'/corridas/'+corrida+'/'+nombre).catch(()=>null)
        if(actual!==verificada) throw Error('PUBLICACION '+id+' '+nombre+' cambió después de verificado')
      }
      const salidas=lote.map(({id,corrida,sha256})=>({id,corrida,sha256}))
      writeFileSync(temporal,JSON.stringify({salidas},null,2))
      renameSync(temporal,dir+'/aprobado.json')
      return lote.map(item=>item.informe)
    } finally {
      rmSync(temporal,{force:true})
      limpiar(dir,lote)
    }
  } finally { liberar() }
}

// Solo se borran corridas que el indicador vigente no nombra, y nunca la de
// esta vez: una rechazada queda para revisarla. Sin indicador legible no se
// puede saber cuál está aprobada y no se borra nada; de una salida para la que
// no nombra una carpeta que exista, tampoco se borra nada.
function limpiar(dir,lote) {
  let vigentes
  try {
    vigentes=JSON.parse(readFileSync(dir+'/aprobado.json')).salidas.map(({id,corrida})=>{
      if (typeof id!=='string' || typeof corrida!=='string') throw Error('indicador incompleto')
      return {id,corrida}
    })
  } catch(e) {
    console.warn('No se limpia: indicador ilegible',dir,e.code??e.message)
    return
  }
  for(const {id,corrida} of lote) {
    try {
      const raiz=dir+'/'+id+'/corridas'
      const nombradas=vigentes.filter(v=>v.id===id).map(v=>v.corrida)
      const carpetas=readdirSync(raiz,{withFileTypes:true})
      if(!carpetas.some(c=>c.isDirectory() && nombradas.includes(c.name))) {
        console.warn('No se limpia: el indicador no nombra una corrida de',dir+'/'+id)
        continue
      }
      for(const {name} of carpetas) {
        if(name!==corrida && !nombradas.includes(name)) rmSync(raiz+'/'+name,{recursive:true,force:true})
      }
    } catch(e) { console.warn('No se pudo limpiar',dir+'/'+id,e.code) }
  }
}

async function preparar(dir,l,render,corrida,modulos) {
  const inicio=performance.now()
  let segundos,resultado
  try {
    await render({...l,corrida},dir,{modulos})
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
  return {sha256,informe:{salida:l.salida,formato:l.formato,mp4:dir+'/salida.mp4',...resultado,
    segundos,segundosTotales:(performance.now()-inicio)/1000,maxKiBNode:process.resourceUsage().maxRSS}}
}
