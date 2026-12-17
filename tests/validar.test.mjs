import test from 'node:test'
import assert from 'node:assert/strict'
import { leer, validar } from '../src/leer.mjs'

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

test('validar acepta texto con acentos',()=>{
  const {datos,palabras}=guion()
  datos.escenas[0].parametros={texto:'Árbol, canción y pingüino.',rotulo:'Lección'}
  datos.escenas[0].subtitulos={bloques:[{texto:'canción',inicio:0,fin:24000}],enfasis:['canción']}
  assert.doesNotThrow(()=>validar(datos,palabras))
})
