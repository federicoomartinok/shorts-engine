// Every error code used in src/ needs its text in both catalogs of src/errores.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync,readFileSync } from 'node:fs'
import { catalogo,mensajes } from '../src/errores.mjs'

// These take their own text as third argument. With fewer, the text comes from mensajes.
const CREAN=['error','diagnostico','aviso','advertencia']
// These always write the text themselves.
const ESCRIBEN={'*':['errorTexto'],'lienzo.mjs':['fallo'],'espia.mjs':['error','fallo'],'verificar.mjs':['exigir']}
const CODIGO=/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/

// Strings with the call and the variable they are in. Enough for this source, not a full parser.
function leer(texto) {
  const pila=[], literales=[], llamadas=[]
  let previo='', variable
  const re=/\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|[\w$]+|===|!==|=>|\s+|[\s\S]/g
  for(let m;(m=re.exec(texto));) {
    let [s]=m
    if(/^(\s|\/\/|\/\*)/.test(s)) continue
    // A slash where a value is expected starts a regular expression.
    if(s==='/' && (/^(return|typeof|[^\w$)\]'"`])/.test(previo) || !previo)) {
      const r=/\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/\w*/y
      r.lastIndex=m.index
      const regex=r.exec(texto)
      if(regex) [s,re.lastIndex]=[regex[0],r.lastIndex]
    }
    const dentro=pila.at(-1)
    if(dentro) dentro.vacio=false
    if('([{'.includes(s)) pila.push({abre:s,nombre:s==='(' && /^[\w$]+$/.test(previo) ? previo : undefined,
      n:1,vacio:true,primero:undefined})
    else if(')]}'.includes(s)) {
      const c=pila.pop()
      if(c?.nombre) llamadas.push(c)
      c.n=c.vacio?0:c.n
    } else if(s===',' && dentro) dentro.n++
    else {
      if(dentro) dentro.primero??=s
      if(previo==='const' || previo==='let') variable=s
      if(/^['"]/.test(s) && CODIGO.test(s.slice(1,-1)))
        literales.push({codigo:s.slice(1,-1),dentro,variable,comparado:/^[!=]==$/.test(previo),
          campo:previo===':' && texto.slice(0,m.index).trimEnd().endsWith('codigo:')})
    }
    previo=s
  }
  assert.equal(pila.length,0,'brackets do not match')
  return {literales,llamadas}
}

// Codes that need an entry in each catalog.
function necesarios(archivo,texto) {
  const {literales,llamadas}=leer(texto), ingles=new Set(), propio=new Set()
  const escriben=[...ESCRIBEN['*'],...ESCRIBEN[archivo]??[]]
  const conTexto=c=>escriben.includes(c.nombre) || CREAN.includes(c.nombre) && c.n>=3
  const crea=c=>c?.nombre && (escriben.includes(c.nombre) || CREAN.includes(c.nombre))
  for(const {codigo,dentro,variable,comparado,campo} of literales) {
    const usos=llamadas.filter(c=>crea(c) && c.primero===variable)
    const esCodigo=crea(dentro) || campo || usos.length || codigo in catalogo || codigo in mensajes
    if(comparado || !esCodigo) continue
    ingles.add(codigo)
    // Outside a call it can reach any of them: a table, a returned codigo, a list.
    if(!(crea(dentro) ? conTexto(dentro) : usos.length && usos.every(conTexto))) propio.add(codigo)
  }
  return {ingles,propio}
}

test('every code used in src/ has its text in both catalogs',()=>{
  const faltan=[]
  let vistos=0
  for(const f of readdirSync('src').filter(f=>f.endsWith('.mjs') && f!=='errores.mjs')) {
    const {ingles,propio}=necesarios(f,readFileSync('src/'+f,'utf8'))
    vistos+=ingles.size
    for(const c of ingles) if(!Object.hasOwn(catalogo,c)) faltan.push(f+': '+c+' is not in catalogo')
    for(const c of propio) if(!Object.hasOwn(mensajes,c)) faltan.push(f+': '+c+' is not in mensajes')
  }
  assert.deepEqual(faltan,[])
  assert.ok(vistos>100,'only '+vistos+' codes found')
  assert.deepEqual(Object.keys(mensajes).filter(c=>!Object.hasOwn(catalogo,c)),[])
})

test('the search finds a code without text however it is used',()=>{
  const de=texto=>{ const {ingles,propio}=necesarios('x.mjs',texto); return [[...ingles],[...propio]] }
  assert.deepEqual(de("throw error('NUEVO_CODIGO',{a:[1,2]})"),[['NUEVO_CODIGO'],['NUEVO_CODIGO']])
  assert.deepEqual(de("setTimeout(()=>reject(error('NUEVO_CODIGO',\n  {ms:1})),2)"),[['NUEVO_CODIGO'],['NUEVO_CODIGO']])
  assert.deepEqual(de("return {codigo:'NUEVO_CODIGO'}"),[['NUEVO_CODIGO'],['NUEVO_CODIGO']])
  assert.deepEqual(de("error(a?'NUEVO_CODIGO':'OTRO_CODIGO',{})"),[['NUEVO_CODIGO','OTRO_CODIGO'],['NUEVO_CODIGO','OTRO_CODIGO']])
  assert.deepEqual(de("const tipo=a?'NUEVO_CODIGO':b\nerror(tipo,d)"),[['NUEVO_CODIGO'],['NUEVO_CODIGO']])
  // With its own text it only needs the English one.
  assert.deepEqual(de("error('NUEVO_CODIGO',{},'texto '+f(1,2))"),[['NUEVO_CODIGO'],[]])
  assert.deepEqual(de("const tipo=a?'NUEVO_CODIGO':b\nerror(tipo,d,'texto')"),[['NUEVO_CODIGO'],[]])
  // Comparing is not using.
  assert.deepEqual(de("if(e.codigo==='NUEVO_CODIGO') error('OTRO_CODIGO',{},m)"),[['OTRO_CODIGO'],[]])
})
