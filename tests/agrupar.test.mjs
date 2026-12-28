import test from 'node:test'
import assert from 'node:assert/strict'
import fc from 'fast-check'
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

// Cuántas letras entran en un renglón, para no depender de ninguna tipografía.
const renglones=ancho=>(texto,n=1)=>{
  let usados=1, junto=''
  for (const palabra of texto.split(' ')) {
    if (palabra.length>ancho) return false
    if (junto && junto.length+1+palabra.length>ancho) { usados++; junto='' }
    junto+=(junto && ' ')+palabra
  }
  return usados<=n
}
const grupos=(dichas,opciones)=>automaticos(dichas.map(p=>[p]),opciones).map(b=>b.texto)

test('una palabra suelta va con su vecina en dos renglones',()=>{
  // Medio segundo cada palabra: el largo de los grupos lo decide solo el ancho.
  const lento=texto=>texto.split(' ').map((palabra,i)=>({palabra,inicio:i*24000,fin:i*24000+20000}))
  const entra=renglones(12)
  for (const [antes,despues] of [
    ['extraordinary|instruments','extraordinary|instruments'],
    ['temperatura|altísima','temperatura altísima'],
    // Gana la vecina de la misma frase, aunque la otra sea más corta.
    ['Se fue.|Temperatura|altísima','Se fue.|Temperatura altísima']
  ]) {
    const dichas=lento(antes.replaceAll('|',' '))
    assert.equal(grupos(dichas,{entra,rescate:false}).join('|'),antes)
    assert.equal(grupos(dichas,{entra}).join('|'),despues)
  }
  // Una pausa de 0,4 s la deja sola; un poco menos, no.
  for (const [pausa,esperado] of [[19200,'temperatura|altísima'],[19199,'temperatura altísima']])
    assert.equal(grupos([{palabra:'temperatura',inicio:0,fin:24000},{palabra:'altísima',inicio:24000+pausa,fin:60000}],{entra}).join('|'),esperado)
})

test('el rescate no pierde palabras, no pasa de dos renglones y no deja sola a ninguna que podía unirse',()=>{
  const palabra=fc.constantFrom('a','de','sol','nave','calor','escudo','temperatura','atmósfera,','grados.','instrumentos','otorrinolaringólogos')
  fc.assert(fc.property(fc.array(fc.tuple(palabra,fc.integer({min:4800,max:40000}),fc.constantFrom(0,0,0,4800,19199,19200,30000)),{minLength:1,maxLength:14}),
    fc.integer({min:8,max:22}),(lista,ancho)=>{
      let t=0
      const dichas=lista.map(([palabra,dura,pausa])=>{ const p={palabra,inicio:t,fin:t+dura}; t+=dura+pausa; return p })
      const entra=renglones(ancho), juntas=dichas.map(p=>[p])
      const sin=automaticos(juntas,{entra,rescate:false}), con=automaticos(juntas,{entra}), solo=b=>!b.texto.includes(' ')
      assert.equal(con.map(b=>b.texto).join(' '),dichas.map(p=>p.palabra).join(' '))
      assert.deepEqual(con.flatMap(b=>b.enfasis.map(({inicio,fin})=>[inicio,fin])),dichas.map(p=>[p.inicio,p.fin]))
      // Sin ninguna palabra suelta, todo queda como estaba.
      if (!sin.some(solo)) assert.deepEqual(con,sin)
      for (const [i,b] of con.entries()) {
        // Lo que no viene de un rescate sigue en un renglón.
        if (!solo(b) && !entra(b.texto)) {
          assert.ok(entra(b.texto,2) && b.texto.split(' ').length<=4,b.texto)
          assert.ok(sin.some(s=>solo(s) && s.inicio>=b.inicio && s.fin<=b.fin),b.texto)
        }
        if (!solo(b)) continue
        for (const [x,y] of [[con[i-1],b],[b,con[i+1]]]) if (x && y && y.inicio-x.fin<19200) {
          const junto=x.texto+' '+y.texto
          assert.ok(junto.split(' ').length>4 || !entra(junto,2),junto)
        }
      }
    }),{numRuns:2000,seed:7})
})
