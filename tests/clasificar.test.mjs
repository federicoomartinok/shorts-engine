import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync,globSync,readFileSync } from 'node:fs'
import { basename,dirname,posix } from 'node:path'
import { DOCUMENTOS,EXCLUIDOS,PRUEBAS,modo } from '../scripts/clasificar.mjs'
import { descubrir } from '../scripts/grupos.mjs'

test('solo la lista cerrada de documentos va por el camino corto',()=>{
  assert.equal(modo(['README.md']),'corto')
  assert.equal(modo(DOCUMENTOS),'corto')
  for(const otro of ['ERRORS.md','LICENSE','package.json','src/demo.mjs','tests/oro.test.mjs','.github/workflows/ci.yml',
    'scripts/clasificar.mjs','docs/nuevo.md','docs/README.md','README.md/x','./README.md','readme.md','README.md\n']) {
    assert.equal(modo([otro]),'completo',otro)
    assert.equal(modo(['README.md',otro]),'completo',otro)
  }
  // Un renombre llega como dos nombres. Sin cambios a la vista no hay nada seguro.
  assert.equal(modo(['README.md','LEEME.md']),'completo')
  assert.equal(modo([]),'completo')
})

test('la orden que usa CI lee nombres separados por NUL',()=>{
  const correr=input=>spawnSync(process.execPath,['scripts/clasificar.mjs','modo'],{input,windowsHide:true,encoding:'utf8'})
  for(const [entrada,esperado] of [['README.md\0docs/about.md\0','corto'],['README.md\0src/voz.mjs\0','completo'],['','completo']]) {
    const {status,stdout}=correr(entrada)
    assert.equal(status,0)
    assert.equal(stdout,'modo='+esperado+'\n')
  }
})

test('los documentos de la lista existen',()=>{
  for(const d of DOCUMENTOS) assert.ok(existsSync(d),d)
})

// Un documento que no está en ninguna lista corre todo sin avisar: acá avisa.
test('cada .md versionado está en la lista o excluido con su motivo',()=>{
  const {status,stdout}=spawnSync('git',['ls-files','-z','--','*.md'],{windowsHide:true,encoding:'utf8'})
  assert.equal(status,0)
  const versionados=stdout.split('\0').filter(Boolean)
  assert.ok(versionados.includes('README.md') && versionados.includes('docs/about.md'))
  const sinLista=versionados.filter(a=>!DOCUMENTOS.includes(a) && !(a in EXCLUIDOS))
  assert.deepEqual(sinLista,[],'Sumalo a DOCUMENTOS o a EXCLUIDOS, con su motivo, en scripts/clasificar.mjs')
  for(const [a,motivo] of Object.entries(EXCLUIDOS)) {
    assert.ok(versionados.includes(a),a)
    assert.ok(!DOCUMENTOS.includes(a),a)
    assert.ok(motivo.trim().length>20,a)
    assert.equal(modo([a]),'completo',a)
  }
  assert.equal(new Set(DOCUMENTOS).size,DOCUMENTOS.length)
  // Solo documentos: nada de código, datos ni recursos.
  for(const d of DOCUMENTOS) assert.match(d,/\.md$/,d)
  // Lo que viaja en el paquete nunca va por el camino corto.
  const {files}=JSON.parse(readFileSync('package.json','utf8'))
  // npm además incluye siempre el README y la licencia: README.md es la única excepción.
  const viaja=d=>files.includes(d) || /^(readme|licen[cs]e)(\.|$)/i.test(d)
  assert.deepEqual(DOCUMENTOS.filter(viaja),['README.md'])
})

// Un archivo de prueba y los módulos de tests/ que importa.
const textos=new Map(globSync('tests/**/*.mjs').map(a=>a.replaceAll('\\','/')).map(a=>[a,readFileSync(a,'utf8')]))
function alcance(archivo,visto=new Set()) {
  if(visto.has(archivo) || !textos.has(archivo)) return visto
  visto.add(archivo)
  for(const [,ruta] of textos.get(archivo).matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g))
    alcance(posix.join(dirname(archivo),ruta),visto)
  return visto
}
// Nombra un documento de la lista, o la carpeta docs con la que podría armar su ruta.
const lee=(texto,documentos)=>/['"`/]docs['"`/]/.test(texto) || documentos.some(d=>texto.includes(basename(d)))
const faltan=(documentos,pruebas)=>descubrir().filter(a=>!pruebas.includes(a) &&
  [...alcance(a)].some(m=>lee(textos.get(m)??'',documentos)))

test('toda prueba que lee un documento de la lista corre en el camino corto',()=>{
  for(const p of PRUEBAS) assert.ok(existsSync(p),p)
  assert.deepEqual(faltan(DOCUMENTOS,PRUEBAS),[],'Sumalas a PRUEBAS en scripts/clasificar.mjs')
  // Controles: sacar una prueba de la lista, o sumar un documento que otra lee, se nota.
  assert.deepEqual(faltan(DOCUMENTOS,PRUEBAS.filter(p=>p!=='tests/paquete-instalado.test.mjs')),['tests/paquete-instalado.test.mjs'])
  assert.deepEqual(faltan([...DOCUMENTOS,'ERRORS.md'],PRUEBAS),['tests/errores.test.mjs'])
})
