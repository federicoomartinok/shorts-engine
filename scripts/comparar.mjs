import { appendFileSync } from 'node:fs'

const grupos=['vertical','horizontal','salidas','resto']
const excepciones=[] // Windows: {archivo,nombre (array con padres),motivo}
const clave=p=>JSON.stringify([p.archivo,p.nombre])

export function comparar(linux,windows,resumir=()=>{}) {
  const errores=[]
  function contar(sistema,listas) {
    let ejecutadas=0
    const cantidades=new Map()
    for(const grupo of grupos) {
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

if(import.meta.main) comparar(JSON.parse(process.env.LINUX),JSON.parse(process.env.WINDOWS),
  linea=>appendFileSync(process.env.GITHUB_STEP_SUMMARY,linea+'\n\n'))
