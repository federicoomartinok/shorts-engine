import test from 'node:test'
import assert from 'node:assert/strict'
import { setPriority } from 'node:os'
import { frases } from '../src/voz.mjs'

setPriority(10)

// Ruido sin repeticiones hasta que empieza un tono de 50 Hz, que se repite cada
// 960 muestras. La mezcla es el mismo audio, atrasado desde donde se pida.
function revisar(largo,{tono=largo,atraso=0,desde=largo}={}) {
  let s=7
  const audio=Float32Array.from({length:largo},(_,i)=>{
    s=(Math.imul(1664525,s)+1013904223)>>>0
    return i<tono ? 0.2*(s/2147483648-1) : 0.2*Math.sin(2*Math.PI*i/960)
  })
  const pares=new Float32Array(largo*2)
  for(let i=0;i<largo;i++) {
    pares[2*i]=audio[i<desde?i:i-atraso]
    pares[2*i+1]=audio[i]
  }
  const prueba=frases([{id:'uno',voz:[{toma:'a',muestra:0,largo,palabras:[{muestra:0}]}]}])
  prueba.medir(pares)
  prueba.terminar()
}

test('una frase de poco más de 6 s no deja un resto ambiguo',()=>{
  assert.doesNotThrow(()=>revisar(6.15*48000,{tono:6*48000}))
})

test('una frase larga se sigue rechazando por su último tramo',()=>{
  assert.throws(()=>revisar(9*48000,{tono:4.5*48000}),{codigo:'FRASE_AMBIGUA'})
  assert.throws(()=>revisar(9*48000,{atraso:2400,desde:4.5*48000}),{codigo:'FRASE_CORRIDA'})
})
