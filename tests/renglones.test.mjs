import test from 'node:test'
import assert from 'node:assert/strict'
import { setPriority } from 'node:os'
import { createCanvas } from '@napi-rs/canvas'
import { compilar } from '../src/compilar.mjs'
import { tarjeta } from '../src/tarjeta.mjs'
import { formato, recursos } from '../src/texto.mjs'
import { leer, salidaDe } from './comun.mjs'

setPriority(10)
// El título va en mayúsculas: cedillas arriba y acentos apilados abajo.
function guion() {
  const d=leer()
  d.total=0
  d.escenas.pop()
  d.escenas[0].parametros.texto='Ç'.repeat(6)+' '+'Ắ'.repeat(6)
  return d
}
const compilado=(d,modulos)=>compilar(d,{salida:salidaDe('vertical',d),modulos})

// Píxeles con tinta de dos renglones a la vez, dibujando cada uno por separado.
function compartidos({size,familia,renglones}) {
  const tintas=renglones.map(r=>{
    const ctx=createCanvas(1080,1920).getContext('2d')
    formato(ctx,size,familia)
    ctx.fillText(r.texto,r.x,r.y)
    return ctx.getImageData(0,0,1080,1920).data
  })
  let n=0
  for (let i=3;i<tintas[0].length;i+=4) if (tintas.filter(t=>t[i]).length>1) n++
  return n
}

test('dos renglones de un título no comparten tinta',async ()=>{
  const d=guion(), l=await compilado(d)
  const [escena]=l.escenas
  const titulo=tarjeta.componer.vertical({parametros:escena.parametros,escena,fps:l.fps,linea:l},
    l.zona,recursos(d.fuente)).find(t=>t.id==='texto')
  assert.equal(titulo.size,172)
  assert.deepEqual(titulo.renglones.map(r=>r.texto),['ÇÇÇÇÇÇ','ẮẮẮẮẮẮ'])
  assert.equal(compartidos(titulo),0)
  // Con el interlineado fijo de antes se pisan.
  const [a,b]=titulo.renglones
  assert.ok(compartidos({...titulo,renglones:[a,{...b,y:a.y+172}]})>0)
})

test('renglones pisados de un mismo texto no compilan',async ()=>{
  const fijo=(p,zona,rec)=>tarjeta.componer.vertical(p,zona,rec).map(t=>t.id!=='texto' ? t :
    {...t,renglones:t.renglones.map((r,i)=>({...r,y:t.renglones[0].y+i*172}))})
  const modulos={tarjeta:{...tarjeta,componer:{...tarjeta.componer,vertical:fijo}}}
  await assert.rejects(()=>compilado(guion(),modulos),/vertical pregunta texto cuadro \d+ SOLAPE/)
})

test('donde la tinta entra, el interlineado es el de siempre',()=>{
  const {pasos}=recursos(leer().fuente).ajustar('pan pan',{ancho:300,nominal:176,piso:112,maximo:4})
  assert.deepEqual(pasos,[197])
})
