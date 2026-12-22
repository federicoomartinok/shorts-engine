// Qué palabra se resalta en cada cuadro. Los tiempos esperados están escritos a mano.
import test from 'node:test'
import assert from 'node:assert/strict'
import { setPriority } from 'node:os'
import { compilar } from '../src/compilar.mjs'
import { validar } from '../src/leer.mjs'
import { leer, EN_PRUEBA, salidaDe } from './comun.mjs'

setPriority(10)
const FRASE=[['Un',30,45],['cuadrado',54,75],['tiene',84,99],['cuatro',108,129],['lados',138,156]]

async function escena({subtitulos,estilo,cambiar=()=>{}}={},formato='horizontal') {
  const d=leer()
  if (subtitulos) d.escenas[0].subtitulos=subtitulos
  if (estilo) d.estilo=estilo
  cambiar(d)
  const {palabras,fuente,huella,...datos}=d
  validar(datos,palabras)
  return (await compilar(d,{salida:salidaDe(formato,d)})).escenas[0]
}
const resaltadas=({subtitulos})=>subtitulos.flatMap(({texto,enfasis=[]})=>
  enfasis.map(v=>[texto.split(' ')[v.palabra],v.inicio,v.fin]))

test('agrupar con palabras resalta cada una mientras se dice, igual que sin configurar',async()=>{
  for (const formato of EN_PRUEBA) {
    const grupos=await escena({subtitulos:{palabras:3}},formato)
    assert.deepEqual(grupos.subtitulos.map(s=>s.texto),['Un cuadrado tiene','cuatro lados'])
    assert.deepEqual(resaltadas(grupos),FRASE)
    assert.deepEqual(resaltadas(await escena({},formato)),FRASE)
  }
})

test('si el guion trae enfasis, vale lo que dice',async()=>{
  assert.deepEqual(resaltadas(await escena({subtitulos:{palabras:3,enfasis:['cuadrado']}})),[FRASE[1]])
  assert.deepEqual(resaltadas(await escena({subtitulos:{palabras:3,enfasis:[]}})),[])
})

test('el estilo lo apaga sin cambiar los grupos ni sus tiempos, y no toca el enfasis escrito',async()=>{
  const tiempos=e=>e.subtitulos.map(s=>[s.texto,s.inicio,s.fin])
  for (const subtitulos of [undefined,{palabras:3}]) {
    const apagada=await escena({subtitulos,estilo:{resaltar:false}})
    assert.deepEqual(resaltadas(apagada),[])
    assert.deepEqual(tiempos(apagada),tiempos(await escena({subtitulos})))
    assert.deepEqual(resaltadas(await escena({subtitulos,estilo:{resaltar:true}})),FRASE)
  }
  assert.deepEqual(resaltadas(await escena({subtitulos:{palabras:3,enfasis:['cuadrado']},estilo:{resaltar:false}})),[FRASE[1]])
  await assert.rejects(escena({estilo:{resaltar:'no'}}),/resaltar/)
})

test('en bloques a mano se resalta lo que se dice adentro, y nada si no hay tiempos por palabra',async()=>{
  const bloques=[{texto:'Un cuadrado',inicio:40000,fin:110000},{texto:'tiene cuatro lados',inicio:130000,fin:260000}]
  // «cuadrado» termina en 120000: se resalta hasta donde llega su bloque.
  assert.deepEqual(resaltadas(await escena({subtitulos:{bloques}})),
    [FRASE[0],['cuadrado',54,69],...FRASE.slice(2)])
  const entera=d=>{ d.palabras.lado=[{palabra:d.escenas[0].voz[0].frase,inicio:48000,fin:249600}] }
  assert.deepEqual(resaltadas(await escena({subtitulos:{bloques},cambiar:entera})),[])
})

test('una palabra que no llega a un cuadro se resalta junto a la que sigue o a la anterior',async()=>{
  const breve=(i,inicio)=>d=>Object.assign(d.palabras.lado[i],{inicio,fin:inicio+700})
  const subtitulos={palabras:3,pausa:48000}, primera=breve(0,48000), ultima=breve(4,220800)
  assert.deepEqual(resaltadas(await escena({subtitulos,cambiar:primera})),[['Un',54,75],...FRASE.slice(1)])
  assert.deepEqual(resaltadas(await escena({subtitulos,cambiar:ultima})).slice(-2),[['cuatro',108,129],['lados',108,129]])
  // Sin configurar, además, comparten el tiempo de las dos.
  assert.deepEqual(resaltadas(await escena({cambiar:primera})).slice(0,2),[['Un',30,75],['cuadrado',30,75]])
  assert.deepEqual(resaltadas(await escena({cambiar:ultima})).slice(-2),[['cuatro',108,138],['lados',108,138]])
  // Sola en su grupo no tiene con quién, aunque el grupo quede un rato en pantalla.
  await assert.rejects(escena({subtitulos:{palabras:3},cambiar:primera}),/pregunta Un PALABRA_SIN_CUADRO cuadro 30/)
})
