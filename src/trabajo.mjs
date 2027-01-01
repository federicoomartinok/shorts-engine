import { conjunto, deAjuste, comprobar, error, enSalida, aviso as advertencia } from './errores.mjs'
import { statSync,mkdirSync,rmSync,readdirSync,readFileSync,writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { tomar } from './guardia.mjs'
import { freemem } from 'node:os'
import { leer } from './leer.mjs'
import { compilar } from './compilar.mjs'
import { entorno,modoAAC } from './proceso.mjs'
import { componer } from './componer.mjs'
import { huella } from './huella.mjs'
import { publicar } from './verificar.mjs'
import { approvalText,approve,clean,formOf,renameFailed,renameRun } from './outputs.mjs'
import { avisoDeRepeticion } from './musica.mjs'
import { porCuadro } from './reloj.mjs'

const demoras=new WeakMap()
export async function revisar(datos,{marcas,modulos,musica,signal,alAvisar,alAvanzar}={}) {
  const lineas=[], errores=[]
  for (const salida of datos.salidas) {
    await alAvanzar?.({etapa:'chequeo',id:salida.id})
    comprobar(signal)
    try {
      const inicio=performance.now(), linea=await compilar(datos,{salida,marcas,modulos,signal,alAvisar})
      demoras.set(linea,performance.now()-inicio)
      lineas.push(linea)
    } catch(e) {
      if(!deAjuste(e)) throw e
      errores.push(...e.errores)
    }
    // La memoria nativa del chequeo se libera recién al ceder el turno.
    await new Promise(setImmediate)
  }
  if(errores.length) throw conjunto(errores)
  const bytes=freemem()
  if (bytes<1024**3) throw error('MEMORIA_INSUFICIENTE',{bytes},'PC sin memoria libre')
  comprobar(signal)
  // Todas las salidas duran lo mismo: alcanza con un aviso.
  const seguido=musica && avisoDeRepeticion(musica,lineas[0].cuadros*porCuadro(lineas[0].fps))
  if(seguido) await alAvisar?.(seguido)
  return lineas
}

// Las salidas se hacen de a una, cada una en su carpeta. Todas se compilan antes
// del primer render. Un solo indicador, dir/aprobado.json, nombra la corrida de
// cada salida y se cambia una vez, cuando todas pasaron: si algo falla, sigue
// nombrando las anteriores. Con config.english, los archivos llevan los nombres en
// inglés de outputs.mjs: se verifica con los de siempre y después se cambian.
export async function trabajo(dir,datos=leer(),render=componer,config={}) {
  const {signal,alAvisar,alAvanzar,candado,english}=config, form=formOf(english)
  const lineas=await revisar(datos,config)
  config.alTerminarChequeo?.()
  mkdirSync(dir,{recursive:true})
  let aviso
  const liberar=tomar(candado,m=>{ aviso=m })
  try {
    if(aviso) await alAvisar?.(advertencia('CANDADO_RECUPERADO',{ruta:candado},aviso))
    await entorno(config)
    // Una sola consulta por render, para todas las salidas.
    const conModo={...config,aac:await modoAAC(config)}
    const lote=[], temporal=dir+'/'+randomUUID()+'.tmp'
    let publicado=false, guardado
    try {
      for(const l of lineas) {
        await alAvanzar?.({etapa:'salida',id:l.salida})
        comprobar(signal)
        const corrida=randomUUID()
        const carpeta=dir+'/'+l.salida+'/'+form.runs+'/'+corrida
        try {
          mkdirSync(carpeta,{recursive:true})
          const item={id:l.salida,corrida}
          lote.push(item)
          try {
            const hecha=await preparar(carpeta,l,render,corrida,conModo)
            if(english) {
              hecha.sha256=await renameRun(carpeta,hecha.sha256,l,config.modulos)
              hecha.informe.mp4=carpeta+'/'+form.files[0]
            }
            Object.assign(item,hecha)
          } catch(e) {
            if(english) renameFailed(carpeta,l,config.modulos,e)
            throw e
          }
        } catch(e) { throw enSalida(e,l.salida,config.devolverLote) }
      }
      // Lo verificado antes pudo cambiar mientras se hacían las otras salidas.
      for(const {id,corrida,sha256} of lote) for(const [nombre,verificada] of Object.entries(sha256)) {
        const actual=await huella(dir+'/'+id+'/'+form.runs+'/'+corrida+'/'+nombre).catch(e=>{
          if(e.code!=='ENOENT') throw e
          return null
        })
        if(actual!==verificada) throw error('ARCHIVO_MODIFICADO',{salida:id,archivo:nombre},'PUBLICACION '+id+' '+nombre+' cambió después de verificado')
      }
      comprobar(signal)
      writeFileSync(temporal,approvalText(form,lote))
      guardado=approve(dir,form,temporal)
      publicado=true
      return config.devolverLote ? lote : lote.map(item=>item.informe)
    } finally {
      rmSync(temporal,{force:true})
      const avisos=[...(english ? [] : limpiar(dir,lote)),...clean(dir,form,lote,publicado,guardado)]
      for(const mensaje of avisos) {
        // La publicación o el error original ya decidieron el resultado.
        try { await alAvisar?.(mensaje) } catch {}
      }
    }
  } finally { liberar() }
}

// Solo se borran corridas que el indicador vigente no nombra, y nunca la de
// esta vez: una rechazada queda para revisarla. Sin indicador legible no se
// puede saber cuál está aprobada y no se borra nada; de una salida para la que
// no nombra una carpeta que exista, tampoco se borra nada.
function* limpiar(dir,lote) {
  let vigentes
  try {
    vigentes=JSON.parse(readFileSync(dir+'/aprobado.json')).salidas.map(({id,corrida})=>{
      if (typeof id!=='string' || typeof corrida!=='string') throw error('INDICADOR_INCOMPLETO',{},'indicador incompleto')
      return {id,corrida}
    })
  } catch(e) {
    // Una carpeta sin nada aprobado todavía no tiene indicador.
    if(e.code==='ENOENT') return
    yield advertencia('INDICADOR_ILEGIBLE',{ruta:dir,archivo:'aprobado.json',motivo:e.code??e.message})
    return
  }
  for(const {id,corrida} of lote) {
    try {
      const raiz=dir+'/'+id+'/corridas'
      const nombradas=vigentes.filter(v=>v.id===id).map(v=>v.corrida)
      const carpetas=readdirSync(raiz,{withFileTypes:true})
      if(!carpetas.some(c=>c.isDirectory() && nombradas.includes(c.name))) {
        yield advertencia('CORRIDA_AUSENTE',{ruta:dir+'/'+id})
        continue
      }
      for(const {name} of carpetas) {
        if(name!==corrida && !nombradas.includes(name)) rmSync(raiz+'/'+name,{recursive:true,force:true})
      }
    } catch(e) { yield advertencia('LIMPIEZA_FALLIDA',{ruta:dir+'/'+id,motivo:e.code}) }
  }
}

async function preparar(dir,l,render,corrida,config) {
  const inicio=performance.now()
  let segundos,resultado
  try {
    await render({...l,corrida},dir,config)
    segundos=(performance.now()-inicio)/1000
    if (!statSync(dir+'/salida.part.mp4',{throwIfNoEntry:false})) throw error('CANDIDATO_AUSENTE',{},'CODIFICADOR no escribió el candidato')
    resultado=await publicar(dir,corrida,config)
    // Un solo aviso por salida, con el total. El detalle de cada escena queda en el informe.
    const sinOrden=resultado.orden.filter(o=>o.ciegos.length+o.dudosos.length)
    if(sinOrden.length) {
      const ciegos=sinOrden.flatMap(o=>o.ciegos), dudosos=sinOrden.flatMap(o=>o.dudosos)
      const total=[...ciegos,...dudosos].reduce((n,t)=>n+t.hasta-t.desde,0)
      await config.alAvisar?.(advertencia('ORDEN_SIN_VERIFICAR',{salida:l.salida,ciegos,dudosos,total,
        escenas:sinOrden.map(o=>o.escena)}))
    }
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
    segundos,segundosTotales:(performance.now()-inicio)/1000,maxKiBNode:process.resourceUsage().maxRSS,
    ...(l.composicion && {composicion:{...l.composicion,etapas:[{nombre:'chequeo',ms:Math.round(demoras.get(l)??0)},
      {nombre:'render',ms:Math.round(segundos*1000)},{nombre:'verificacion',ms:Math.round(performance.now()-inicio-segundos*1000)}]}})}}
}
