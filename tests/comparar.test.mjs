import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync,writeFileSync,rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { abrir,comparar } from '../scripts/comparar.mjs'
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
test('sin grupos',()=>assert.throws(()=>comparar(base,{}),/Windows sin grupos/))
test('la parte que no llegó queda como grupo sin lista',()=>{
  const cerrar=(parte,total)=>gzipSync(JSON.stringify({parte,total,pruebas:[caso]})).toString('base64')
  assert.deepEqual(abrir({g1:cerrar(1,2),g2:cerrar(2,2)}),{g1:lista,g2:lista})
  const incompleta=abrir({g2:cerrar(2,3),g3:''})
  assert.deepEqual(Object.keys(incompleta),['g1','g2','g3'])
  assert.throws(()=>comparar(incompleta,incompleta),/Linux sin lista de g1\nLinux sin lista de g3/)
  assert.deepEqual(abrir({}),{})
})
test('entrada sin archivo ni nombre',()=>{
  const resto=JSON.stringify([{resultado:'pass'}])
  assert.throws(()=>comparar({...base,resto},{...base,resto}),/sin archivo o nombre/)
})
test('entrada sin nombre',()=>{
  const resto=JSON.stringify([{archivo:'a',resultado:'pass'}])
  assert.throws(()=>comparar({...base,resto},{...base,resto}),/sin archivo o nombre/)
})
for(const [detalle,entrada] of [
  ['archivo en blanco',{archivo:'   ',nombre:['hijo'],resultado:'pass'}],
  ['archivo que no es texto',{archivo:123,nombre:['hijo'],resultado:'pass'}],
  ['nombre vacío',{archivo:'a',nombre:'hijo',resultado:'pass'}],
  ['nombre sin elementos',{archivo:'a',nombre:[],resultado:'pass'}],
  ['elemento de nombre en blanco',{archivo:'a',nombre:['padre','  '],resultado:'pass'}],
  ['elemento de nombre que no es texto',{archivo:'a',nombre:['padre',3],resultado:'pass'}]
]) test('entrada con '+detalle,()=>{
  const resto=JSON.stringify([entrada])
  assert.throws(()=>comparar({...base,resto},{...base,resto}),/sin archivo o nombre/)
})
test('el error de entrada inválida indica cuál falla',()=>{
  const mala={archivo:'a',nombre:[],resultado:'pass'}
  const resto=JSON.stringify([caso,mala])
  assert.throws(()=>comparar({...base,resto},{...base,resto}),
    /Linux entrada 1 sin archivo o nombre en resto: \{"archivo":"a","nombre":\[\],"resultado":"pass"\}/)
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
