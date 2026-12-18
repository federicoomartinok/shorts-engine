import test from 'node:test'
import assert from 'node:assert/strict'
import { setPriority } from 'node:os'
import { createCanvas,loadImage,getTextRenderer } from '@napi-rs/canvas'
import { hash } from '../scripts/reglas.mjs'
import { leer } from '../src/leer.mjs'
import { compilar } from '../src/compilar.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { FORMATOS } from '../src/formatos.mjs'
import { EN_PRUEBA, salidaDe, MARCAS_DEMO } from './comun.mjs'

setPriority(10)
const linea=formato=>compilar(leer(),{salida:salidaDe(formato),marcas:MARCAS_DEMO})
const carpeta={horizontal:'tests/oro/win32-x64/',vertical:'tests/oro/win32-x64/vertical/'}
function comparar(a,b,exacto=false) {
  assert.equal(a.length,b.length)
  if (exacto) {
    if(hash(a)===hash(b)) return
    let pixeles=0, niveles=0
    for(let i=0;i<a.length;i+=4) {
      let delta=0
      for(let j=i;j<i+4;j++) delta=Math.max(delta,Math.abs(a[j]-b[j]))
      if(delta) pixeles++
      niveles=Math.max(niveles,delta)
    }
    assert.fail(pixeles+' píxeles distintos, máximo '+niveles+' niveles')
  }
  let malos=0
  for (let i=0;i<a.length;i+=4) {
    let delta=0
    for(let j=i;j<i+4;j++) delta=Math.max(delta,Math.abs(a[j]-b[j]))
    if (delta>32) throw Error('Más de 32 niveles')
    if (delta>2) malos++
  }
  if (malos>a.length/4*1e-5) throw Error('Demasiados píxeles')
}

for (const formato of EN_PRUEBA) test(formato+': oro y desplazamiento de 1 px',async()=>{
  const l=await linea(formato), {ancho,alto}=FORMATOS[formato]
  assert.equal(getTextRenderer(),'portable')
  const d=dibujante(l)
  for(const f of [30,180,329,330,331]) {
    const ref=createCanvas(ancho,alto)
    ref.getContext('2d').drawImage(await loadImage(carpeta[formato]+f+'.png'),0,0)
    comparar(ref.data(),d.dibujar(f).data(),process.platform==='win32' && process.arch==='x64')
  }
  const original=Buffer.from(d.dibujar(330).data())
  const pintar=d.ctx.fillText.bind(d.ctx)
  // En vertical el texto va partido en renglones.
  const titulo=l.escenas[1].parametros.texto, renglones=[titulo,...titulo.split(' ')]
  d.ctx.fillText=(s,x,y)=>pintar(s,x+Number(renglones.includes(s)),y)
  const movido=d.dibujar(330).data()
  assert.throws(()=>comparar(original,movido),/niveles|píxeles/)
  assert.throws(()=>comparar(original,movido,true))
  const cambio=Buffer.from(original)
  for(let i=0;i<21;i++) cambio[4*i]+=3
  assert.throws(()=>comparar(original,cambio),/píxeles/)
})

for (const formato of EN_PRUEBA) test(formato+': estado sucio y orden arbitrario',async ()=>{
  const l=await linea(formato)
  const frio=hash(dibujante(l).dibujar(330).data())
  const {dibujar,ctx}=dibujante(l)
  for(let i=0;i<50;i++) {
    dibujar(i*173%360)
    ctx.translate(50,80)
    ctx.globalAlpha=0.4
    ctx.rect(0,0,20,20)
    ctx.clip()
    ctx.setLineDash([2,8])
  }
  assert.equal(hash(dibujar(330).data()),frio)
  ctx.save()
  assert.throws(()=>dibujar(10),/save sin restore/)
})
