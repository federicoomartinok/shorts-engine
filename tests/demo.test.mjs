import test from 'node:test'
import assert from 'node:assert/strict'
import { EN_PRUEBA, solo, trabajo } from './comun.mjs'
import { nivel,sincronia } from '../src/verificar.mjs'

for (const formato of EN_PRUEBA) test(formato+': fallo previo impide componer',async()=>{
  const datos=solo(formato)
  datos.escenas[1].veredicto.en='fin-0'
  let arranco=false
  await assert.rejects(trabajo('build/trampa',datos,()=>{arranco=true}),/EVENTO_FUERA_DE_ESCENA/)
  assert.equal(arranco,false)
})

test('silencio, marcas ausentes y niveles fuera de margen bloquean',()=>{
  const y=Buffer.alloc(360), pcm=new Float32Array(576000)
  assert.throws(()=>sincronia(pcm,y),/INCONCLUSA marcas/)
  for(const i of [30,180,330]) y[i]=210
  assert.throws(()=>sincronia(pcm,y),/INCONCLUSA ráfaga/)
  assert.throws(()=>nivel('Summary: I: -14 LUFS Peak: -1.4 dBTP'),/pico/)
  assert.throws(()=>nivel('Summary: I: -15.1 LUFS Peak: -2 dBTP'),/LUFS/)
})
