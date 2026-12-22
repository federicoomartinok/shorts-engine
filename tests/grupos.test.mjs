import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname,join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { SOLAS,descubrir,repartir } from '../scripts/grupos.mjs'
import { partes } from './candidato.mjs'
import { EN_PRUEBA } from './comun.mjs'

test('cada archivo de prueba entra en un solo grupo, también uno nuevo',()=>{
  const archivos=[...descubrir(),'tests/recien-agregada.test.mjs']
  assert.ok(archivos.includes('tests/grupos.test.mjs'))
  for(const total of [1,4,6]) {
    const grupos=repartir(archivos,total)
    assert.equal(grupos.length,total)
    assert.ok(grupos.every(g=>g.length))
    assert.deepEqual(grupos.flat().sort(),archivos.toSorted())
  }
})

test('un nombre que node --test toma y CI no reparte se rechaza',t=>{
  const carpeta=(...nombres)=>{
    const dir=mkdtempSync(join(tmpdir(),'nombres-'))
    t.after(()=>rmSync(dir,{recursive:true,force:true}))
    for(const n of nombres) {
      mkdirSync(join(dir,dirname(n)),{recursive:true})
      writeFileSync(join(dir,n),'')
    }
    return dir
  }
  assert.deepEqual(descubrir(carpeta('tests/a.test.mjs','tests/ayuda.mjs')),['tests/a.test.mjs'])
  for(const n of ['tests/algo-test.mjs','tests/algo_test.js','tests/test-algo.cjs','tests/test.mjs','test/algo.mjs','tests/algo.test.ts'])
    assert.throws(()=>descubrir(carpeta('tests/a.test.mjs',n)),e=>e.message.includes(n),n)
})

test('los archivos que corren solos existen',()=>{
  for(const a of SOLAS) assert.ok(existsSync(a),a)
})

test('cada formato tiene un archivo por cada prueba partida',()=>{
  for(const formato of EN_PRUEBA) {
    for(const parte of Object.keys(partes))
      assert.ok(readFileSync(`tests/candidato-${formato}-${parte}.test.mjs`,'utf8').includes(`candidato('${formato}','${parte}')`))
    for(const nombre of ['master','publicado'])
      assert.ok(readFileSync(`tests/${nombre}-${formato}.test.mjs`,'utf8').includes(`${nombre}('${formato}')`))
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
  for(const [nombre,cuerpo] of [['falla',"test('falla',()=>{ throw Error('no') })"],
    ['caida',"process.exit(3)"],['sintaxis','esto no es código (']])
    assert.equal(correr(zeta,crear(nombre,cuerpo)).bien,false,nombre)
})
