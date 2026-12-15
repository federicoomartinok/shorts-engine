import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync,writeFileSync,rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { comparar } from '../scripts/comparar.mjs'
import { verificar } from '../scripts/archivo.mjs'
import { hash } from '../scripts/reglas.mjs'

const caso={archivo:'a',nombre:['padre','hijo'],resultado:'pass'}
const lista=JSON.stringify([caso])
const base={vertical:lista,horizontal:lista,salidas:lista,resto:lista}
const doble={...base,resto:JSON.stringify([caso,caso])}
test('listas iguales con nombres repetidos',()=>comparar(base,base))
test('falta una prueba',()=>assert.throws(()=>comparar(doble,base),/Linux 5 Windows 4/))
test('sobra una prueba',()=>assert.throws(()=>comparar(base,doble),/Linux 4 Windows 5/))
test('grupo sin lista',()=>assert.throws(()=>comparar(base,{...base,resto:''}),/sin lista/))
test('entrada sin archivo ni nombre',()=>{
  const resto=JSON.stringify([{resultado:'pass'}])
  assert.throws(()=>comparar({...base,resto},{...base,resto}),/sin archivo o nombre/)
})
test('entrada sin nombre',()=>{
  const resto=JSON.stringify([{archivo:'a',resultado:'pass'}])
  assert.throws(()=>comparar({...base,resto},{...base,resto}),/sin archivo o nombre/)
})
for(const resultado of ['skip','todo','cancelada']) test('sin declarar '+resultado,()=>{
  const resto=JSON.stringify([{...caso,resultado}])
  assert.throws(()=>comparar(base,{...base,resto}),new RegExp(resultado))
})
test('archivo alterado con el mismo tamaño',t=>{
  const dir=mkdtempSync(join(tmpdir(),'archivo-'))
  t.after(()=>rmSync(dir,{recursive:true}))
  const ruta=join(dir,'datos')
  writeFileSync(ruta,'abc')
  verificar(ruta,hash('abc'),3)
  writeFileSync(ruta,'abd')
  assert.throws(()=>verificar(ruta,hash('abc'),3),/SHA256/)
})
