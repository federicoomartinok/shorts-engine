import test from 'node:test'
import assert from 'node:assert/strict'
import { agrupar, automaticos } from '../src/subtitulos.mjs'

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

// Los tiempos son los de una voz real: el corte depende de cuánto se ve cada grupo.
test('un demostrativo va con lo que señala y no queda una palabra suelta que casi no se ve',()=>{
  const palabras='Es la abuela, de la aldea, y estas imágenes viejas las tomó ella, cerca del río.'.split(' ')
  const cortes=[0,13440,22080,48960,74880,82560,96000,129600,139200,166080,192000,201600,220800,238080,268800,280320,293760]
  const dichas=palabras.map((palabra,i)=>({palabra,inicio:cortes[i],fin:cortes[i+1]}))
  assert.equal(agrupar(dichas,{palabras:3}).map(g=>g.map(p=>p.palabra).join(' ')).join('|'),'Es la abuela,|de la aldea,|y estas imágenes|viejas|las tomó ella,|cerca del río.')
  // Sin configurar puede ir una palabra más, si entra.
  assert.equal(automaticos(dichas.map(p=>[p])).map(b=>b.texto).join('|'),'Es la abuela,|de la aldea,|y estas imágenes viejas|las tomó ella,|cerca del río.')
})

test('ninguna palabra que pide la que sigue cierra un grupo',()=>{
  for (const [frase,lista] of [
    ['Vimos pasar * nubes enormes','este esta estos estas ese esa esos esas aquel aquella aquellos aquellas nuestras cada otras algunos cualquier todas muy más tan casi durante cuando'],
    ['Birds landed * yellow trees','this that these those each every some another very more most such under between while']
  ]) for (const palabra of lista.split(' ')) {
    const grupos=agrupar(decir(frase.replace('*',palabra)),{palabras:3}).map(g=>g.map(p=>p.palabra).join(' '))
    assert.deepEqual(grupos,frase.replace('*','|'+palabra).split(' |'))
  }
})
