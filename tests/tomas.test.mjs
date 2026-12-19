import test from 'node:test'
import assert from 'node:assert/strict'
import { validar } from '../src/leer.mjs'
import { compilar } from '../src/compilar.mjs'
import { frases } from '../src/voz.mjs'
import { dosTomas } from './comun.mjs'

function revisar({fuente,huella,palabras,...datos}) {
  return {...validar(datos,palabras),fuente,huella}
}

async function evento(d,en) {
  d.escenas[0].veredicto={valor:'?',en}
  return (await compilar(revisar(d))).eventos[0].cuadro
}

test('esquema de la lista y duración acumulada',async ()=>{
  revisar(dosTomas())
  for (const [cambio,error] of [
    [(e,m)=>delete m.ventana,/VENTANA_FALTA/],
    [(e,m)=>m.subtitulos={palabras:1},/SUBTITULOS_SIN_VOZ/],
    [e=>e.voz.push(e.voz[0]),/TOMA_REPETIDA/],
    [e=>e.ventana=63999,/VOZ_NO_ENTRA 64000/],
    [e=>delete e.voz,/required property 'voz'/],
    [e=>e.toma='a',/additional/],
    [e=>e.voz[0].toma='a--b',/pattern/],
    [(e,m,p)=>p['B']=p.b,/pattern/]
  ]) {
    const d=dosTomas()
    cambio(...d.escenas,d.palabras)
    assert.throws(()=>revisar(d),error)
  }
  const d=dosTomas()
  Object.assign(d.escenas[0],{ventana:48000,recortarVoz:true})
  await assert.rejects(()=>compilar(revisar(d)),/primera b VOZ_NO_ENTRA/)
})

test('dos tomas y silencio en la línea',async ()=>{
  const d=dosTomas()
  const [e,m]=(await compilar(revisar(d))).escenas
  assert.deepEqual([e.muestras,e.inicio,e.fin,m.inicio,m.fin],[64000,0,40,40,70])
  assert.deepEqual(e.voz,[
    {toma:'a',muestra:0,largo:24000,palabras:[{muestra:0,largo:24000}]},
    {toma:'b',muestra:32000,largo:32000,palabras:[{muestra:48000,largo:16000}]}
  ])
  assert.deepEqual(m.voz,[])
  assert.deepEqual(m.subtitulos,[])
  assert.ok(e.subtitulos.every(s=>!('voz' in s)))
  for (const en of ['@dos','@b:dos']) assert.equal(await evento(d,en),30)
  for (const en of ['@a:dos','@otra:dos']) await assert.rejects(()=>evento(d,en),/ANCLA_NO_ENCONTRADA/)
  await assert.rejects(()=>evento(d,'@dos+0.5'),/EVENTO_FUERA_DE_ESCENA/)
  d.palabras.b[0].palabra=d.escenas[0].voz[1].frase='uno'
  for (const [en,f] of [['@uno',0],['@uno$',30],['@uno#2',30]]) assert.equal(await evento(d,en),f)
})

test('el guion del nombre se distingue del ajuste',async ()=>{
  const d=dosTomas()
  d.palabras['voz-32']=d.palabras.a
  d.escenas[0].voz[0].toma='voz-32'
  d.palabras.b[0].palabra=d.escenas[0].voz[1].frase='voz'
  assert.equal(await evento(d,'@voz-32:uno'),0)
  await assert.rejects(()=>evento(d,'@voz-32'),/EVENTO_FUERA_DE_ESCENA/)
})

test('el recorte conserva la selección y quita el texto inaudible',async ()=>{
  const d=dosTomas(), e=d.escenas[0]
  d.escenas.pop()
  Object.assign(e,{ventana:40000,recortarVoz:true})
  d.palabras.b=[{palabra:'uno',inicio:0,fin:8000},{palabra:'uno',inicio:16000,fin:32000}]
  e.voz[1].frase='uno uno'
  const l=await compilar(revisar(d))
  assert.equal(l.cuadros,25)
  assert.deepEqual(l.escenas[0].subtitulos.map(s=>s.muestra),[0,32000])
  for (const en of ['@uno$','@uno$-0.3']) await assert.rejects(()=>evento(d,en),/ANCLA_RECORTADA/)
  assert.equal(await evento(d,'@uno#2'),20)
  e.subtitulos={bloques:[{texto:'uno',inicio:0,fin:24000},{texto:'uno',inicio:32000,fin:40000}]}
  assert.deepEqual((await compilar(revisar(d))).avisos,[])
  e.subtitulos.bloques[1].texto='uno uno'
  await assert.rejects(()=>compilar(revisar(d)),/BLOQUES_NO_COINCIDEN/)
})

test('los grupos y las palabras breves respetan el cambio de toma',async ()=>{
  const d=dosTomas(), e=d.escenas[0]
  delete e.voz[0].pausa
  d.palabras.a.push({palabra:'tres',inicio:24000,fin:32000})
  e.voz[0].frase='uno tres'
  d.palabras.b[0].inicio=0
  e.subtitulos={palabras:3}
  const textos=async ()=>(await compilar(revisar(d))).escenas[0].subtitulos.map(s=>s.texto)
  assert.deepEqual(await textos(),['uno tres','dos'])
  e.subtitulos={bloques:[{texto:'uno tres dos',inicio:0,fin:64000}]}
  await assert.rejects(textos,/BLOQUE_CRUZA_TOMAS/)
  delete e.subtitulos
  d.palabras.a[1].fin=24700
  assert.deepEqual(await textos(),['uno tres','dos'])
})

test('el aviso requiere alineación y ninguna intersección',async t=>{
  const d=dosTomas(), e=d.escenas[0]
  const aviso=t.mock.fn()
  const b={texto:'dos',inicio:32000,fin:48000}
  e.subtitulos={bloques:[{texto:'uno',inicio:0,fin:24000},b]}
  const mensajes=async ()=>(await compilar(revisar(d),{alAvisar:aviso})).avisos
  assert.deepEqual(await mensajes(),['primera bloque 2 BLOQUE_LEJOS_DE_LA_VOZ b'])
  assert.deepEqual(aviso.mock.calls[0].arguments,[{
    codigo:'BLOQUE_LEJOS_DE_LA_VOZ',mensaje:'primera bloque 2 BLOQUE_LEJOS_DE_LA_VOZ b',
    ingles:'Scene primera, Take b, Block 2 — The caption misses the spoken words. Adjust its start and end times.'
  }])
  b.fin++
  assert.deepEqual(await mensajes(),[])
  b.fin--
  d.palabras.b[0].palabra=e.voz[1].frase='dos tres'
  e.subtitulos.bloques.push({texto:'tres',inicio:48000,fin:64000})
  assert.deepEqual(await mensajes(),[])
  assert.equal(aviso.mock.callCount(),1)
})

test('una toma fuerte no oculta el desfase de la tenue',()=>{
  const pares=new Float32Array(2*64000)
  pares[2*12000]=pares[2*12000+1]=1
  pares[2*52000+1]=pares[2*55200]=0.001
  const a={toma:'a',muestra:0,largo:24000,palabras:[{muestra:0,largo:24000}]}
  const b={toma:'b',muestra:32000,largo:32000,palabras:[{muestra:48000,largo:16000}]}
  function medir(voz,datos=pares) {
    const prueba=frases([{id:'muda',voz:[]},{id:'primera',voz}])
    prueba.medir(datos)
    prueba.terminar()
  }
  medir([{...a,largo:64000,palabras:[...a.palabras,...b.palabras]}])
  assert.throws(()=>medir([a,b]),/primera toma b corrido 3200 muestras/)
  assert.throws(()=>medir([a,b],pares.subarray(0,100000)),/incompleta primera toma b/)
  pares[2*55200]=0
  pares[2*52000]=0.001
  for(let i=32000;i<48000;i++) pares[2*i]=pares[2*i+1]=Math.sin(i*Math.PI/16)
  medir([a,b])
  assert.throws(()=>medir([a,{...b,palabras:[{muestra:32000,largo:32000}]}]),/primera toma b ambiguo/)
})
