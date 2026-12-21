import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync,globSync,mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join,matchesGlob } from 'node:path'
import { spawnSync } from 'node:child_process'
import { COMUN,SOLAS,TIEMPOS,descubrir,estimar,repartir,tiempos } from '../scripts/grupos.mjs'
import { partes } from './candidato.mjs'
import { EN_PRUEBA } from './comun.mjs'

test('cada archivo de prueba entra en un solo grupo, también uno nuevo',()=>{
  const archivos=[...descubrir(),'tests/recien-agregada.test.mjs']
  assert.ok(archivos.includes('tests/grupos.test.mjs'))
  for(const columna of [0,1]) for(const total of [1,4,5,6,8]) {
    const grupos=repartir(archivos,total,columna)
    assert.equal(grupos.length,total)
    assert.ok(grupos.every(g=>g.length))
    assert.deepEqual(grupos.flat().sort(),archivos.toSorted())
  }
})

// El reparto que usa CI hoy: 5 máquinas de Linux y 7 de Windows.
test('ninguna máquina queda mucho más cargada que las demás',()=>{
  for(const [columna,total] of [[0,5],[1,7]]) {
    const costos=repartir(descubrir(),total,columna).map((g,i)=>estimar(g,columna,i===0))
    // Si falla después de rehacer los tiempos, un archivo quedó tan largo que él solo
    // marca lo que tarda su máquina: partilo, como texto-*.test.mjs.
    assert.ok(Math.max(...costos)<=Math.min(...costos)*1.2,costos.map(Math.round).join(' '))
  }
})

test('los de plazos van juntos en la última y los largos arrancan primero',()=>{
  const grupos=repartir(descubrir(),5,0)
  for(const a of SOLAS) assert.ok(grupos.at(-1).includes(a),a)
  for(const g of grupos) {
    const segundos=g.map(a=>TIEMPOS[a]?.[0]??COMUN)
    assert.deepEqual(segundos,segundos.toSorted((x,y)=>y-x))
  }
})

test('los tiempos se rehacen desde el registro de una corrida',()=>{
  const registro='grupo (1)\tpaso\t2026-12-21T21:24:42.4Z TIEMPO Linux tests/a.test.mjs 12\r\n'+
    'windows (3)\tpaso\t2026-12-21T21:24:42.4Z TIEMPO Windows tests/a.test.mjs 20\n'+
    'TIEMPO Linux tests/b.test.mjs 0\nTIEMPO Linux tests/c.test.mjs 7 de más\nTIEMPO Mac tests/d.test.mjs 7\n'
  assert.deepEqual(tiempos(registro,{'tests/a.test.mjs':[1,1],'tests/z.test.mjs':[5,6]}),
    {'tests/a.test.mjs':[7,11],'tests/z.test.mjs':[5,6],'tests/b.test.mjs':[1,3]})
  // Lo medido se promedia con lo anterior; un archivo nuevo entra con lo medido.
  assert.deepEqual(tiempos('TIEMPO Windows tests/n.test.mjs 40\n',{}),{'tests/n.test.mjs':[3,40]})
})

test('cada tiempo guardado es de un archivo de prueba que existe',()=>{
  const archivos=descubrir()
  for(const [a,segundos] of Object.entries(TIEMPOS)) {
    assert.ok(archivos.includes(a),a)
    assert.ok(segundos.length===2 && segundos.every(s=>Number.isFinite(s) && s>0),a)
  }
})

// CI corre solo lo que descubrir() encuentra. node --test, sin argumentos, también
// toma otros nombres (algo-test.mjs, test-algo.mjs, una carpeta test/): un archivo
// así correría en la PC y en CI no entraría en ningún grupo.
test('todo archivo que node --test correría por su nombre está en algún grupo',()=>{
  const deNode=globSync(['**/*.test.{js,cjs,mjs}','**/*-test.{js,cjs,mjs}','**/*_test.{js,cjs,mjs}','**/test-*.{js,cjs,mjs}',
    '**/test.{js,cjs,mjs}','**/test/**/*.{js,cjs,mjs}'],{exclude:['node_modules/**','build/**']}).map(a=>a.replaceAll('\\','/')).sort()
  assert.deepEqual(deNode,descubrir(),'Renombralo a <nombre>.test.mjs')
  // El control ve cada forma de nombre.
  const lo=nombre=>['**/*-test.mjs','**/*_test.mjs','**/test-*.mjs','**/test.mjs','**/test/**/*.mjs'].some(p=>matchesGlob(nombre,p))
  for(const nombre of ['tests/algo-test.mjs','tests/algo_test.mjs','tests/test-algo.mjs','tests/test.mjs','tests/test/algo.mjs']) assert.ok(lo(nombre),nombre)
  assert.ok(!lo('tests/comun.mjs'))
})

test('los archivos que corren solos existen',()=>{
  for(const a of SOLAS) assert.ok(existsSync(a),a)
})

test('cada formato tiene un archivo por cada prueba partida',()=>{
  // Lo de texto que no depende del formato corre una sola vez, en su archivo.
  assert.ok(readFileSync('tests/texto.test.mjs','utf8').includes('texto([],true)'))
  for(const formato of EN_PRUEBA) {
    for(const parte of Object.keys(partes))
      assert.ok(readFileSync(`tests/candidato-${formato}-${parte}.test.mjs`,'utf8').includes(`candidato('${formato}','${parte}')`))
    for(const nombre of ['master','publicado'])
      assert.ok(readFileSync(`tests/${nombre}-${formato}.test.mjs`,'utf8').includes(`${nombre}('${formato}')`))
    assert.ok(readFileSync(`tests/texto-${formato}.test.mjs`,'utf8').includes(`texto(['${formato}'])`))
  }
})

test('una tanda respeta el orden y solo termina bien si todo pasó',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'grupos-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const crear=(nombre,cuerpo)=>{
    const ruta=join(dir,nombre+'.test.mjs')
    writeFileSync(ruta,"import test from 'node:test'\n"+cuerpo)
    return ruta
  }
  // Dentro de una prueba, node no corre otras: va en un proceso limpio.
  const {NODE_TEST_CONTEXT,...env}=process.env
  const programa=join(dir,'correr.mjs')
  writeFileSync(programa,`import { correr } from '${new URL('../scripts/grupos.mjs',import.meta.url)}'
    import { Writable } from 'node:stream'
    const mudo=new Writable({write(a,b,listo) { listo() }})
    console.log(JSON.stringify(await correr(process.argv.slice(2),1,mudo)))`)
  const correr=(...archivos)=>{
    const {status,stdout,stderr}=spawnSync(process.execPath,[programa,...archivos],{env,windowsHide:true,encoding:'utf8'})
    assert.equal(status,0,stderr)
    return JSON.parse(stdout)
  }
  const zeta=crear('zeta',"test('zeta',()=>{})"), alfa=crear('alfa',"test('alfa',()=>{})")
  const buena=correr(zeta,alfa)
  assert.equal(buena.bien,true)
  assert.deepEqual(buena.pruebas.map(p=>[p.nombre,p.resultado]),[[['zeta'],'pass'],[['alfa'],'pass']])
  // Cada archivo informa lo que tardó, con su propio nombre aunque la prueba esté definida en otro.
  assert.deepEqual(buena.segundos.map(([a])=>a.split('/').at(-1)).sort(),['alfa.test.mjs','zeta.test.mjs'])
  assert.ok(buena.segundos.every(([,s])=>Number.isInteger(s) && s>=0))
  for(const [nombre,cuerpo] of [['falla',"test('falla',()=>{ throw Error('no') })"],
    ['caida',"process.exit(3)"],['sintaxis','esto no es código (']])
    assert.equal(correr(zeta,crear(nombre,cuerpo)).bien,false,nombre)
})
