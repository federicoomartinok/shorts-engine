import { appendFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

const excepciones=[] // Windows: {archivo,nombre (array con padres),motivo}
const clave=p=>JSON.stringify([p.archivo,p.nombre])

export function comparar(linux,windows,resumir=()=>{}) {
  const errores=[]
  function contar(sistema,listas) {
    let ejecutadas=0
    const cantidades=new Map()
    if(!Object.keys(listas).length) errores.push(sistema+' sin grupos')
    for(const grupo of Object.keys(listas)) {
      const lista=listas[grupo] && JSON.parse(listas[grupo])
      if(!Array.isArray(lista) || !lista.length) {
        errores.push(sistema+' sin lista de '+grupo)
        continue
      }
      for(const [i,p] of lista.entries()) {
        if(typeof p?.archivo!=='string' || !p.archivo.trim() ||
          !Array.isArray(p.nombre) || !p.nombre.length ||
          !p.nombre.every(n=>typeof n==='string' && n.trim()))
          { errores.push(sistema+' entrada '+i+' sin archivo o nombre en '+grupo+': '+JSON.stringify(p)); continue }
        const id=clave(p)
        cantidades.set(id,(cantidades.get(id)??0)+1)
        if(['pass','fail'].includes(p.resultado)) ejecutadas++
        if(p.resultado==='pass') continue
        if(sistema==='Windows' && p.resultado==='skip' &&
          excepciones.some(e=>clave(e)===id && e.motivo.trim())) continue
        errores.push(sistema+' '+p.resultado+' '+id)
      }
    }
    resumir(sistema+' ejecutó '+ejecutadas+' pruebas.')
    return cantidades
  }
  const a=contar('Linux',linux), b=contar('Windows',windows)
  resumir('Excepciones de Windows ('+excepciones.length+')')
  for(const e of excepciones) resumir(clave(e)+' — '+e.motivo)
  for(const id of new Set([...a.keys(),...b.keys()])) {
    if(a.get(id)!==b.get(id)) errores.push(id+' Linux '+(a.get(id)??0)+' Windows '+(b.get(id)??0))
  }
  if(errores.length) throw Error(errores.join('\n'))
}

// Lo que dejó una máquina: "corto:<parte>:<total>" si el PR cambia solo
// documentos, o su lista de pruebas comprimida.
function parte(salida) {
  const corto=/^corto:(\d+):(\d+)$/.exec(salida)
  if(corto) return {modo:'corto',parte:+corto[1],total:+corto[2]}
  return {modo:'completo',...JSON.parse(gunzipSync(Buffer.from(salida,'base64')))}
}

// Cada máquina informa su parte y el total: si falta una, queda una lista vacía.
export function abrir(salidas) {
  const partes=Object.values(salidas).filter(Boolean).map(parte)
  const total=Math.max(0,...partes.map(p=>p.total))
  return Object.fromEntries(Array.from({length:total},(_,i)=>
    ['g'+(i+1),JSON.stringify(partes.find(p=>p.parte===i+1)?.pruebas??[])]))
}

// Qué clasificaron las máquinas de un sistema. Vale solo si todas lo dijeron y
// dijeron lo mismo: una máquina cancelada o salteada no deja nada.
export function clasificado(sistema,salidas) {
  const mudas=Object.keys(salidas).filter(g=>!salidas[g])
  if(mudas.length) throw Error(sistema+' sin clasificación de '+mudas.join(', '))
  const partes=Object.values(salidas).map(parte)
  const total=partes[0]?.total
  if(!Number.isInteger(total) || total<1) throw Error(sistema+' sin grupos')
  for(let i=1;i<=total;i++)
    if(partes.filter(p=>p.parte===i && p.total===total).length!==1) throw Error(sistema+' sin clasificación del grupo '+i+' de '+total)
  if(partes.length!==total) throw Error(sistema+' con '+partes.length+' clasificaciones para '+total+' grupos')
  const modos=[...new Set(partes.map(p=>p.modo))]
  if(modos.length!==1) throw Error(sistema+' con clasificaciones distintas')
  return modos[0]
}

// El cierre de CI: "node scripts/comparar.mjs linux" mira solo Linux.
export function cerrar(linux,windows,resumir=()=>{}) {
  const modos=[clasificado('Linux',linux),...(windows ? [clasificado('Windows',windows)] : [])]
  if(new Set(modos).size!==1) throw Error('Linux y Windows clasificaron distinto: '+modos.join(' y '))
  if(modos[0]==='corto') return resumir('Camino corto: el cambio toca solo documentos.')
  if(windows) comparar(abrir(linux),abrir(windows),resumir)
}

if(import.meta.main) cerrar(JSON.parse(process.env.LINUX),process.argv[2]==='linux' ? undefined : JSON.parse(process.env.WINDOWS),
  linea=>appendFileSync(process.env.GITHUB_STEP_SUMMARY,linea+'\n\n'))
