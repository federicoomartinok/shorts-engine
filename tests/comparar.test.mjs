import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync,writeFileSync,rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { abrir,cerrar,clasificado,comparar } from '../scripts/comparar.mjs'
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
// El cierre de CI: cada máquina deja dicho qué clasificó.
const completa=(parte,total,pruebas=[caso])=>gzipSync(JSON.stringify({parte,total,pruebas})).toString('base64')
const cortas=n=>Object.fromEntries(Array.from({length:n},(_,i)=>['g'+(i+1),'corto:'+(i+1)+':'+n]))
const completas=n=>Object.fromEntries(Array.from({length:n},(_,i)=>['g'+(i+1),completa(i+1,n)]))
test('todas las máquinas dicen lo mismo',()=>{
  assert.equal(clasificado('Linux',cortas(5)),'corto')
  assert.equal(clasificado('Windows',completas(6)),'completo')
  const lineas=[]
  cerrar(cortas(5),cortas(6),l=>lineas.push(l))
  assert.deepEqual(lineas,['Camino corto: el cambio toca solo documentos.'])
  cerrar(cortas(5))
  cerrar(completas(2),completas(2))
  cerrar(completas(5))
})
test('una máquina cancelada o salteada no deja nada, y el cierre falla',()=>{
  assert.throws(()=>clasificado('Linux',{...cortas(5),g3:''}),/Linux sin clasificación de g3/)
  assert.throws(()=>clasificado('Windows',{...completas(6),g6:''}),/Windows sin clasificación de g6/)
  assert.throws(()=>clasificado('Linux',{}),/Linux sin grupos/)
  // La salida vacía puede no llegar siquiera con su nombre.
  const {g2,...sinUna}=cortas(5)
  assert.throws(()=>clasificado('Linux',sinUna),/sin clasificación del grupo 2 de 5/)
  const {g4,...sinOtra}=completas(4)
  assert.throws(()=>clasificado('Linux',sinOtra),/sin clasificación del grupo 4 de 4/)
  assert.throws(()=>cerrar(cortas(5),{...cortas(6),g1:''}),/Windows sin clasificación de g1/)
})
test('clasificaciones repetidas, de otro reparto o mezcladas',()=>{
  assert.throws(()=>clasificado('Linux',{...cortas(3),g3:'corto:2:3'}),/sin clasificación del grupo 2 de 3/)
  assert.throws(()=>clasificado('Linux',{...cortas(3),g3:'corto:3:4'}),/sin clasificación del grupo 3 de 3/)
  assert.throws(()=>clasificado('Linux',{...cortas(3),g4:'corto:3:3'}),/sin clasificación del grupo 3 de 3/)
  assert.throws(()=>clasificado('Linux',{...cortas(3),g2:completa(2,3)}),/Linux con clasificaciones distintas/)
  assert.throws(()=>clasificado('Linux',{g1:'corto'}),/./)
  assert.throws(()=>clasificado('Linux',{g1:'corto:1:0'}),/Linux sin grupos/)
})
test('Linux y Windows tienen que clasificar igual',()=>{
  assert.throws(()=>cerrar(cortas(5),completas(6)),/clasificaron distinto: corto y completo/)
  assert.throws(()=>cerrar(completas(5),cortas(6)),/clasificaron distinto: completo y corto/)
})
test('con todo clasificado completo, el cierre compara las listas',()=>{
  const doble={...completas(2),g2:completa(2,2,[caso,caso])}
  assert.throws(()=>cerrar(doble,completas(2)),/Linux 3 Windows 2/)
  assert.throws(()=>cerrar(completas(2),{...completas(2),g1:completa(1,2,[])}),/Windows sin lista de g1/)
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
