import test from 'node:test'
import assert from 'node:assert/strict'
import { validar } from '../src/leer.mjs'
import { leer } from './comun.mjs'

function guion() {
  const {palabras,fuente,huella,...datos}=leer()
  return {datos,palabras}
}

for (const [nombre,codigo] of [['U+2800','\u2800'],['U+0600','\u0600'],['U+FFF9','\uFFF9']])
  test('validar rechaza un texto solo de '+nombre+' con GLIFO_FALTA',()=>{
    const {datos,palabras}=guion()
    datos.escenas[0].parametros.texto=codigo
    assert.throws(()=>validar(datos,palabras),/pregunta parametros\/texto GLIFO_FALTA/)
  })

test('validar revisa el glifo en rótulo, bloques y palabras de la toma',()=>{
  for (const [campo,cambiar] of [
    ['parametros/rotulo',(datos,palabras)=>{datos.escenas[0].parametros.rotulo='\u2800'}],
    ['bloque',(datos,palabras)=>{datos.escenas[0].subtitulos={bloques:[{texto:'\u2800',inicio:0,fin:24000}]}}],
    ['lado',(datos,palabras)=>{
      palabras.lado[0].palabra='\u2800'
      datos.escenas[0].voz[0].frase=palabras.lado.map(p=>p.palabra).join(' ')
    }]
  ]) {
    const {datos,palabras}=guion()
    cambiar(datos,palabras)
    assert.throws(()=>validar(datos,palabras),new RegExp('pregunta '+campo+' GLIFO_FALTA'))
  }
})

test('validar revisa el glifo en los énfasis',()=>{
  const {datos,palabras}=guion()
  datos.escenas[0].subtitulos={palabras:3,enfasis:['\u2800']}
  assert.throws(()=>validar(datos,palabras),/pregunta enfasis GLIFO_FALTA/)
})

// Ni el chequeo ni el dibujo parten por estos espacios: llegan a la fuente.
for (const [nombre,espacio] of [['U+000B','\u000b'],['U+2003','\u2003'],['U+2028','\u2028'],['U+3000','\u3000']])
  test('validar rechaza el espacio '+nombre+' que la fuente no tiene',()=>{
    for (const cambiar of [
      datos=>{datos.escenas[0].parametros.texto='Una'+espacio+'nube'},
      datos=>{datos.escenas[0].subtitulos={bloques:[{texto:'Una'+espacio+'nube',inicio:0,fin:24000}]}}
    ]) {
      const {datos,palabras}=guion()
      cambiar(datos)
      assert.throws(()=>validar(datos,palabras),/GLIFO_FALTA/)
    }
  })

test('validar acepta los separadores de palabras y el espacio duro',()=>{
  const {datos,palabras}=guion()
  datos.escenas[0].subtitulos={bloques:[{texto:'una \t\r\nnube\u00a0gris',inicio:0,fin:24000}]}
  assert.doesNotThrow(()=>validar(datos,palabras))
})

test('validar acepta texto con acentos',()=>{
  const {datos,palabras}=guion()
  datos.escenas[0].parametros={texto:'Árbol, canción y pingüino.',rotulo:'Lección'}
  datos.escenas[0].subtitulos={bloques:[{texto:'canción',inicio:0,fin:24000}],enfasis:['canción']}
  assert.doesNotThrow(()=>validar(datos,palabras))
})
