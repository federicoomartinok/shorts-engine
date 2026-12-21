import { relative } from 'node:path'

// El flujo de start/pass/fail está ordenado por árbol, incluso con subpruebas.
export default async function* lista(eventos) {
  const padres=[]
  const pruebas=[]
  for await(const {type,data:d} of eventos) {
    if(type==='test:start') padres[d.nesting]=d.name
    if(type!=='test:pass' && type!=='test:fail') continue
    const archivo=relative(process.cwd(),d.file).replaceAll('\\','/')
    const nombre=[...padres.slice(0,d.nesting),d.name]
    const resultado=d.skip!==undefined ? 'skip' : d.todo!==undefined ? 'todo' :
      type==='test:pass' ? 'pass' : d.details.error?.failureType==='cancelledByParent' ? 'cancelada' : 'fail'
    // La duración de las pruebas de primer nivel sirve para repartir los archivos.
    pruebas.push({archivo,nombre,resultado,...(d.nesting===0 && {ms:d.details.duration_ms})})
  }
  yield JSON.stringify(pruebas)
}
