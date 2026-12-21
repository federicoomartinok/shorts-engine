import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync,readFileSync } from 'node:fs'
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
