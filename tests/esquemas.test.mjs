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

// Las claves de estas palabras son nombres de campos, no palabras de esquema.
for (const palabra of ['dependentRequired','dependencies'])
  test('un campo llamado ancla en '+palabra+' no es una marca',()=>{
    const m=modulo('m',{properties:{ancla:{type:'string'},texto:{type:'string'},sale:{ancla:true}},
      [palabra]:{ancla:['texto']}})
    assert.doesNotThrow(()=>registrar({m}))
    assert.equal(revisarParametros('a',m,{ancla:'x'}).length,1)
    assert.deepEqual(revisarParametros('a',m,{ancla:'x',texto:'y',sale:'fin'}),[])
  })
