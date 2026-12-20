import test from 'node:test'
import assert from 'node:assert/strict'
import { agrupar } from '../src/subtitulos.mjs'

const decir=texto=>texto.split(' ').map((palabra,i)=>({palabra,inicio:i*5,fin:i*5+3}))

test('elige los cortes del tramo completo y conserva cada palabra y sus tiempos',()=>{
  for (const esperado of [
    'El azul|se pierde|en el camino',
    '¿Las tiene relajadas|o pegadas|hacia atrás?',
    'The light|is fading away',
    'Это солнце|на небе сияет',
    'a de la|y en|un su',
    'This time,|look over here',
    'This time 123|over here',
    'This time go!|over here',
    'This time|¿how about that'
  ]) {
    const dichas=decir(esperado.replaceAll('|',' '))
    const copia=structuredClone(dichas)
    const grupos=agrupar(dichas,{palabras:3})
    assert.deepEqual(grupos.flat(),copia)
    assert.ok(grupos.every(g=>g.length>0 && g.length<=3))
    assert.equal(grupos.map(g=>g.map(p=>p.palabra).join(' ')).join('|'),esperado)
  }
})

test('una pausa exacta o un cambio de toma obliga a cortar',()=>{
  const dichas=decir('una vez más por favor')
  dichas[0].fin--
  dichas[3].toma=dichas[4].toma='otra'
  const largos=(palabras,pausa)=>agrupar(dichas,{palabras,pausa}).map(g=>g.length)
  assert.deepEqual(largos(5,3),[1,2,2])
  assert.deepEqual(largos(5,4),[3,2])
  assert.deepEqual(largos(1,4),[1,1,1,1,1])
})
