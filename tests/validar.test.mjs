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
    datos.escenas[0].texto=codigo
    assert.throws(()=>validar(datos,palabras),/pregunta texto GLIFO_FALTA/)
  })
