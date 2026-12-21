import test from 'node:test'
import assert from 'node:assert/strict'
import { registrar, revisarParametros } from '../src/registro.mjs'

const modulo=(nombre,esquema)=>({nombre,esquema:{type:'object',additionalProperties:false,...esquema}})

test('dos esquemas distintos con el mismo $id conviven',()=>{
  const uno=modulo('uno',{$id:'x',properties:{texto:{type:'string'}}})
  const dos=modulo('dos',{$id:'x',properties:{numero:{type:'integer'}}})
  assert.doesNotThrow(()=>registrar({uno,dos}))
  // Cada uno valida con el suyo.
  assert.deepEqual(revisarParametros('a',uno,{texto:'sí'}),[])
  assert.deepEqual(revisarParametros('a',dos,{numero:1}),[])
  assert.equal(revisarParametros('a',uno,{numero:1}).length,1)
  assert.equal(revisarParametros('a',dos,{texto:'sí'}).length,1)
})
