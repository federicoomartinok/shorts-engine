import test from 'node:test'
import assert from 'node:assert/strict'
import { nivel, pistas, sincronia } from '../src/verificar.mjs'
import { comparar, TAM } from '../src/firma.mjs'
import { frases } from '../src/voz.mjs'
import { enSalida } from '../src/errores.mjs'

test('la verificación muestra la salida, la medida y el límite',()=>{
  const leer=(lufs,pico)=>nivel('Summary: I: '+lufs+' LUFS Peak: '+pico+' dB')
  assert.deepEqual(leer(-15,-1.5),{lufs:-15,pico:-1.5})
  assert.throws(()=>leer(-16,-2),{codigo:'VOLUMEN_INVALIDO',message:'QA LUFS -16 con objetivo -14',
    ingles:'Loudness is -16 LUFS. Adjust the mix to -14 ± 1 LUFS. Render again.'})
  assert.throws(()=>leer(-14,-1),{codigo:'PICO_ALTO',
    ingles:'Audio peaks at -1 dBTP. Reduce it to -1.5 dBTP or lower. Render again.'})
  const imagen=comparar({siguiente:()=>Buffer.alloc(TAM)},1)
  assert.throws(()=>imagen.recibir(Buffer.alloc(TAM,2)),e=>{
    enSalida(e,'vertical')
    assert.equal(e.codigo,'IMAGEN_DETALLE')
    assert.equal(e.ingles,'Output vertical — Frame 0 (0.000 s) — Channel 0 differs from the reference by 2 RMS, above 1.55. Check the picture and render again.')
    assert.equal(e.errores[0].ingles,e.ingles)
    assert.equal(e.errores[0].salida,'vertical')
    return true
  })
})

test('diagnósticos de pistas, marcas y frases',()=>{
  const pista=fps=>pistas({streams:[]},{fps,formato:'horizontal'})
  assert.throws(()=>pista(29),{codigo:'VIDEO_FPS'})
  assert.throws(()=>pista(30),{codigo:'PISTAS_INVALIDAS'})
  assert.throws(()=>sincronia([],[],[1],2),{codigo:'LUMINANCIA_INCOMPLETA'})
  assert.throws(()=>sincronia([],[0,0],[1],2),{codigo:'MARCAS_INVALIDAS'})
  const voz=frases([{id:'uno',voz:[{toma:'a',palabras:[{muestra:0}],muestra:0,largo:100}]}])
  assert.throws(()=>voz.terminar(),{codigo:'FRASE_INCOMPLETA',
    ingles:'Scene uno, Take a — The phrase ends early. Check its duration and render again.'})
})
