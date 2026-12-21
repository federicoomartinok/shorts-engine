import test from 'node:test'
import assert from 'node:assert/strict'
import { comparar,diferencias,CELDAS,TAM,TOLERANCIA,DISTINTO } from '../src/firma.mjs'
import { frases } from '../src/voz.mjs'

test('firmas: tolerancia de compresión y parecido con los vecinos',()=>{
  // Cada cuadro aclara una celda un poco más: dentro de la tolerancia, los vecinos
  // solo se distinguen por el parecido.
  const paso=DISTINTO+1
  const serie=niveles=>niveles.map(n=>{
    const cuadro=Buffer.alloc(TAM,50)
    cuadro[0]=n
    return cuadro
  })
  const compuestas=serie([50,50+paso,50+2*paso,50+3*paso])
  function probar(referencias,vistas) {
    let i=0
    const prueba=comparar({siguiente:()=>referencias[i++]},referencias.length)
    vistas.forEach(prueba.recibir)
    return prueba.terminar()[0]
  }
  assert.equal(probar(compuestas,serie([50,50+paso,50+2*paso,50+3*paso])),0)
  assert.ok(paso/16<=TOLERANCIA[0])
  assert.throws(()=>probar(compuestas,serie([50,50,50+2*paso,50+3*paso])),/cuadro 1 se parece al 0/)
  const exceso=Math.ceil(16*TOLERANCIA[0])+1
  assert.throws(()=>probar(compuestas,serie([50+exceso,50+paso,50+2*paso,50+3*paso])),/difiere/)
  assert.throws(()=>probar(compuestas,compuestas.slice(0,-1)),/cantidad/)
  // Donde la imagen no cambia, los vecinos son iguales y no se les exige nada.
  const quieta=serie([50,50,50,50])
  assert.equal(probar(quieta,quieta),0)
  assert.throws(()=>probar(quieta,quieta.slice(1)),/cantidad/)
})

test('un parecido ambiguo bloquea',()=>{
  // Un tono puro coincide igual de bien en cada período: no se sabe dónde quedó.
  const tono=Float32Array.from({length:48000},(_,i)=>Math.sin(2*Math.PI*i/48))
  const prueba=frases([{id:'tono',voz:[{toma:'a',muestra:9600,largo:28800,palabras:[{muestra:9600,largo:28800}]}]}])
  prueba.medir(Float32Array.from({length:tono.length*2},(_,i)=>tono[Math.floor(i/2)]))
  assert.throws(()=>prueba.terminar(),/ambiguo/)
})

test('el último bloque de cada plano pesa igual en ambas orientaciones',()=>{
  for(const columnas of [135,240]) for(let k=0;k<3;k++) {
    const referencia=Buffer.alloc(TAM), vista=Buffer.alloc(TAM)
    vista[(k+1)*CELDAS-1]=64
    const esperado=[0,0,0]
    esperado[k]=4
    assert.deepEqual(diferencias(referencia,vista,columnas),esperado)
    assert.throws(()=>comparar({siguiente:()=>referencia},1,columnas).recibir(vista),/QA IMAGEN detalle/)
  }
})
