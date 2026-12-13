import test from 'node:test'
import assert from 'node:assert/strict'
import fc from 'fast-check'
import { createCanvas } from '@napi-rs/canvas'
import { leer, validar } from '../src/leer.mjs'
import { compilar, intervalos } from '../src/compilar.mjs'
import { estado, preparar } from '../src/tarjeta.mjs'
import { readFileSync } from 'node:fs'

test('el borde del sello cuenta aunque su texto quede libre',t=>{
  const datos=leer()
  const prototipo=Object.getPrototypeOf(createCanvas(1,1).getContext('2d'))
  const medir=prototipo.measureText
  let descenso=90 // Línea base 542, justo al borde superior del fondo (632).
  t.mock.method(prototipo,'measureText',function(texto) {
    const m=medir.call(this,texto)
    if (texto!==datos.escenas[1].texto) return m
    return {
      actualBoundingBoxLeft:m.actualBoundingBoxLeft,
      actualBoundingBoxRight:m.actualBoundingBoxRight,
      actualBoundingBoxAscent:m.actualBoundingBoxAscent,
      actualBoundingBoxDescent:descenso
    }
  })
  compilar(datos)
  descenso++
  assert.throws(()=>compilar(datos),/respuesta sello cuadro 330 SOLAPE/)
})

test('esquemas, identidad de toma y tiempos',()=>{
  for (const [cambiar,error] of [
    [e=>e.id='respuesta',/repetido/],
    [e=>e.toma='otra',/desconocida/],
    [e=>e.anim='libre',/constant/],
    [e=>e.extra=1,/additional/],
    [(_,p)=>p[1].inicio=50000,/desordenados/],
    [(_,p)=>p.at(-1).fin=288001,/288000/],
    [(_,p)=>p[0].palabra='Otro',/equivocada/]
  ]) {
    const {escenas,palabras,total}=leer()
    cambiar(escenas[0],palabras.lado)
    assert.throws(()=>validar({escenas,total},palabras),error)
  }
  assert.throws(()=>leer('ejemplos/inexistente'),/ENOENT/)
})

test('reloj acumulado sin huecos ni solapes',()=>{
  fc.assert(fc.property(fc.array(fc.integer({min:1600,max:500000}),{minLength:1}),ns=>{
    let suma=0,base=0
    for (const [i,t] of intervalos(ns).entries()) {
      assert.equal(t.inicio,suma)
      assert.equal(t.base,base)
      base+=ns[i]
      suma+=t.duracion
      assert.equal(t.fin,Math.round(base/1600))
      assert.equal(t.fin,suma)
    }
    assert.equal(suma,Math.round(base/1600))
  }),{seed:17})
})

test('sello y punto se mueven juntos',()=>{
  const d=leer()
  for (const [en,f] of [['@cierto#1',201],['@cierto$',330],['@cierto+0.1',204]]) {
    d.escenas[1].veredicto.en=en
    const l=compilar(d), e=l.escenas[1]
    assert.deepEqual(l.eventos,[{escena:e.id,valor:'CIERTO',cuadro:f}])
    for(const i of [f-1,f,f+1])
      assert.deepEqual(estado(l,e,i),{sello:i<f?undefined:'CIERTO',puntos:Number(i>=f)})
    for(const s of l.escenas) for(const p of s.subtitulos)
      assert.ok(s.inicio<=p.inicio && p.inicio<p.fin && p.fin<=s.fin)
    assert.deepEqual(compilar(d),l)
    assert.ok(Object.isFrozen(preparar(e)))
  }
  d.escenas[1].veredicto.valor='?'
  assert.throws(()=>compilar(d),/Total/)
  d.total=0
  const l=compilar(d)
  assert.deepEqual(estado(l,l.escenas[1],330),{sello:'?',puntos:0})
})

test('errores antes de dibujar',()=>{
  for(const [cambiar,error] of [
    [d=>d.escenas[1].veredicto.en='fin-0.01',/respuesta veredicto .* cuadro 360 EVENTO_FUERA_DE_ESCENA/],
    [d=>d.escenas[1].veredicto.en='@cierto-1',/EVENTO_FUERA_DE_ESCENA/],
    [d=>d.escenas[1].veredicto.en='@cierto#3',/ANCLA_NO_ENCONTRADA/],
    [d=>d.palabras.lado[0].fin=48001,/EVENTO_FUERA_DE_ESCENA/],
    [d=>d.palabras.lado.at(-1).fin=300000,/EVENTO_FUERA_DE_ESCENA/],
    [d=>d.escenas[0].texto='😀',/GLIFO_FALTA/],
    [d=>d.escenas[0].texto='W'.repeat(12),/texto cuadro [1-9]\d* TEXTO_DESBORDA/]
  ]) {
    const d=leer()
    cambiar(d)
    assert.throws(()=>compilar(d),error)
  }
})
test('dibujo sin reloj ni azar',()=>{
  const impuro=/\bDate\b|performance|Math\.random/
  assert.doesNotMatch(readFileSync('src/tarjeta.mjs','utf8'),impuro)
  assert.match('Math.random()',impuro)
})

test('ningún texto puede quedar en blanco',()=>{
  // Espacios, U+00A0, saltos, ancho cero y relleno invisible.
  const blancos=['   ','  ','\t\n','​','ㅤ']
  for (const [campo,cambiar] of [
    ['texto',(d,v)=>d.escenas[0].texto=v],
    ['frase',(d,v)=>d.escenas[0].frase=v],
    ['id',(d,v)=>d.escenas[0].id=v],
    ['toma',(d,v)=>d.escenas[0].toma=v],
    ['palabra',(d,v)=>d.palabras.lado[0].palabra=v]
  ]) for (const blanco of blancos) {
    const {escenas,palabras,total}=leer()
    cambiar({escenas,palabras},blanco)
    assert.throws(()=>validar({escenas,total},palabras),/pattern/,campo+' '+JSON.stringify(blanco))
  }
  const {escenas,palabras,total}=leer()
  escenas[0].texto=' ¿Cuatro lados?'
  validar({escenas,total},palabras)
})
