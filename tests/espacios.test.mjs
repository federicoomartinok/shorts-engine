import test from 'node:test'
import assert from 'node:assert/strict'
import { leer } from '../src/leer.mjs'
import { compilar } from '../src/compilar.mjs'

// Un tab o un salto de línea en un texto que entra en un renglón llega a la
// fuente, que no los tiene. Lo frena el chequeo, sin renderizar.
const revisar=async(campo,valor,formato)=>{
  const d=leer()
  d.escenas[0].parametros[campo]=valor
  await compilar(d,{salida:d.salidas.find(s=>s.formato===formato)})
}

for(const formato of ['horizontal','vertical'])
test(formato+': el error de un tab o un salto de línea dice qué corregir',async()=>{
  for(const [campo,valor] of [['rotulo','A\tB'],['rotulo','A\nB'],['rotulo','A\r\nB'],['texto','Dos\tlados']])
    await assert.rejects(revisar(campo,valor,formato),e=>{
      assert.equal(e.errores[0].codigo,'GLIFO_FALTA')
      assert.match(e.errores[0].ingles,/— The text has a tab or a line break that the font cannot draw\. Replace it with a space\.$/)
      return true
    },formato+' '+JSON.stringify(valor))
})

test('un título que se parte en renglones puede traer un salto de línea',async()=>{
  for(const formato of ['horizontal','vertical'])
    await revisar('texto','Un cuadrado tiene cuatro lados\niguales y cuatro ángulos',formato)
})
