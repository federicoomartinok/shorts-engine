import test from 'node:test'
import assert from 'node:assert/strict'
import { setPriority } from 'node:os'
import { createCanvas } from '@napi-rs/canvas'
import { leer } from '../src/leer.mjs'
import { compilar } from '../src/compilar.mjs'
import { tarjeta } from '../src/tarjeta.mjs'
import { escribir } from '../src/texto.mjs'
import { EN_PRUEBA, salidaDe } from './comun.mjs'

setPriority(10)

const linea=(formato,d=leer(),opciones)=>compilar(d,{salida:salidaDe(formato,d),...opciones})

// El módulo de tarjetas con otro dibujo, o con su disposición retocada.
const conDibujo=dibujar=>({tarjeta:{...tarjeta,dibujar}})
function conDisposicion(cambiar) {
  const componer=Object.fromEntries(Object.entries(tarjeta.componer).map(([formato,f])=>
    [formato,(...a)=>f(...a).map(cambiar)]))
  return {tarjeta:{...tarjeta,componer}}
}
const despues=extra=>conDibujo((ctx,f,disposicion,e)=>{
  tarjeta.dibujar(ctx,f,disposicion,e)
  extra(ctx,f,disposicion,e)
})
// Envuelve el dibujo del título con un estado propio del contexto.
const titulo=preparar=>conDibujo((ctx,f,disposicion,e)=>{
  for (const t of disposicion) {
    ctx.save()
    if (t.id==='texto') preparar(ctx)
    escribir(ctx,t,f,e)
    ctx.restore()
  }
})
const extra={id:'extra',desde:0,hasta:360,size:60,renglones:[{texto:'Extra',x:500,y:500}]}
const tituloDe=disposicion=>disposicion.find(t=>t.id==='texto')

function falla(formato,modulos,error) {
  linea(formato)
  assert.throws(()=>linea(formato,leer(),{modulos}),error)
}

for (const formato of EN_PRUEBA) test(formato+': texto que no está declarado o va por otro camino',()=>{
  falla(formato,despues((ctx,f,d,e)=>escribir(ctx,extra,f,e)),/pregunta extra cuadro 0 TEXTO_SIN_DECLARAR/)
  // El mismo id con otra palabra.
  falla(formato,conDibujo((ctx,f,d,e)=>{
    for (const t of d) escribir(ctx,t.id!=='texto' ? t :
      {...t,renglones:t.renglones.map(r=>({...r,texto:'Otra'}))},f,e)
  }),/texto cuadro 0 TEXTO_SIN_DECLARAR/)
  for (const pintar of [
    ctx=>ctx.fillText('suelto',500,500),
    ctx=>ctx.strokeText('suelto',500,500),
    // Un lienzo aparte, pegado después como imagen.
    ctx=>{
      const otro=createCanvas(200,100)
      otro.getContext('2d').fillText('suelto',10,50)
      ctx.drawImage(otro,500,500)
    },
    // La función del núcleo sobre otro lienzo.
    (ctx,f,d,e)=>escribir(createCanvas(10,10).getContext('2d'),tituloDe(d),f,e)
  ]) falla(formato,despues(pintar),/TEXTO_POR_OTRO_CAMINO/)
  // Tampoco al componer.
  const componer={...tarjeta.componer,[formato]:(...a)=>{
    createCanvas(10,10).getContext('2d').fillText('previo',0,5)
    return tarjeta.componer[formato](...a)
  }}
  falla(formato,{tarjeta:{...tarjeta,componer}},/"previo" TEXTO_POR_OTRO_CAMINO/)
  // Declarado y sin dibujar.
  falla(formato,conDibujo((ctx,f,d,e)=>{
    for (const t of d) if (t.id!=='etiqueta') escribir(ctx,t,f,e)
  }),/pregunta etiqueta cuadro 0 TEXTO_NO_DIBUJADO/)
  falla(formato,conDisposicion(t=>t.id==='etiqueta' ? {...t,id:'texto'} : t),/ID_DE_TEXTO/)
  // El chequeo devuelve el contexto como estaba.
  assert.ok(createCanvas(10,10).getContext('2d').fillText.toString().includes('native'))
})

for (const formato of EN_PRUEBA) test(formato+': la caja dibujada es la declarada',()=>{
  falla(formato,titulo(ctx=>ctx.translate(3,0)),/pregunta texto cuadro 0 CAJA_DISTINTA/)
  falla(formato,titulo(ctx=>ctx.translate(0,4000)),/texto cuadro 0 TEXTO_DESBORDA/)
  // Misma escala en los dos ejes, pero achicado.
  falla(formato,titulo(ctx=>ctx.scale(0.9,0.9)),/TEXTO_DESBORDA|CAJA_DISTINTA/)
  falla(formato,conDibujo((ctx,f,d,e)=>{
    for (const t of d) escribir(ctx,t.id!=='texto' ? t : {...t,size:t.size-4},f,e)
  }),/texto cuadro 0 CAJA_DISTINTA/)
  // Mover el texto desde dibujar tampoco cambia lo que se midió.
  falla(formato,conDibujo((ctx,f,d,e)=>{
    if (f===e.inicio) for (const r of tituloDe(d).renglones) r.x+=5
    tarjeta.dibujar(ctx,f,d,e)
  }),/texto cuadro 0 CAJA_DISTINTA/)
})

for (const formato of EN_PRUEBA) test(formato+': la escala es la misma en los dos ejes',()=>{
  for (const preparar of [
    ctx=>ctx.scale(1,0.98),
    ctx=>ctx.scale(1.02,1),
    ctx=>ctx.transform(1,0,0.1,1,0,0),
    ctx=>ctx.scale(-1,1)
  ]) falla(formato,titulo(preparar),/pregunta texto cuadro 0 ESCALA_DESPAREJA/)
})
