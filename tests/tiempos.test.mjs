import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync,rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { corregir,escuchar,estimar,medidor,preparar } from '../src/grabacion.mjs'
import { voz,wav } from './voces.mjs'

const MS=48, LIMITE=150*MS
const oir=audio=>{ const m=medidor(); m.recibir(audio); return escuchar(m.terminar()) }
const FRASES=[
  'El rayo llega antes que el trueno, porque la luz viaja mucho antes.',
  'Primero, mezclamos la harina; luego agregamos agua. Al final, va al horno.',
  'Is it far? Yes, a very long way: we still have two days left.'
]
const casos=[1,2,3,4].flatMap(semilla=>FRASES.map(f=>voz(f,semilla)))
const sigue=(palabras,i)=>i>0 && /[.,;:?]$/.test(palabras[i-1].palabra)
// The usual aligner error: the word after a pause starts late, by up to 250 ms, and the
// one before it ends anywhere in the pause.
const atrasar=(palabras,atraso)=>palabras.map((p,i)=>({...p,
  inicio:p.inicio+(sigue(palabras,i) ? Math.min(atraso*MS,p.fin-p.inicio-MS) : 0),
  fin:sigue(palabras,i+1) && palabras[i+1] ? p.fin+200*MS : p.fin}))
const peor=(a,b,campo='inicio')=>Math.max(...a.map((p,i)=>Math.abs(p[campo]-b[i][campo])))
const enOrden=palabras=>palabras.every((p,i)=>Number.isInteger(p.inicio) && p.fin>p.inicio && p.inicio>=(palabras[i-1]?.fin??0))

test('given times: with the usual aligner error, no word is more than 150 ms away',t=>{
  let antes=0, ahora=0
  for(const {audio,palabras} of casos) for(const atraso of [60,90,160,250]) {
    const dados=atrasar(palabras,atraso), corregidos=corregir(dados,oir(audio))
    antes=Math.max(antes,peor(dados,palabras))
    ahora=Math.max(ahora,peor(corregidos,palabras))
    assert.ok(peor(corregidos,palabras)<=LIMITE)
    assert.ok(peor(corregidos,palabras,'fin')<=LIMITE)
    assert.ok(enOrden(corregidos))
    // Only the words next to a pause change.
    corregidos.forEach((p,i)=>{ if(!sigue(palabras,i)) assert.equal(p.inicio,dados[i].inicio) })
  }
  t.diagnostic('worst start: given '+antes/MS+' ms, corrected '+ahora/MS+' ms')
  // Without the correction these times are over the limit.
  assert.ok(antes>LIMITE)
})

test('given times that are already exact, or shifted within the frame of an aligner, stay as they are',()=>{
  for(const {audio,palabras} of casos) {
    const oido=oir(audio)
    assert.deepEqual(corregir(palabras,oido),palabras)
    const cerca=palabras.map((p,i)=>sigue(palabras,i) ? {...p,inicio:p.inicio+20*MS} : p)
    assert.deepEqual(corregir(cerca,oido),cerca)
  }
})

// Times in ms, over a recording with one pause from 1000 to 1500.
const probar=(lista,oido={})=>{
  const dados=lista.map(([palabra,inicio,fin])=>Object.freeze({palabra,inicio:inicio*MS,fin:fin*MS}))
  return corregir(Object.freeze(dados),{inicio:0,pausas:[[1000*MS,1500*MS]],...oido}).map(p=>[p.palabra,p.inicio/MS,p.fin/MS])
}
test('given times: which word follows the pause',()=>{
  // It was given from the start of the pause: it moves, and the next one does not.
  assert.deepEqual(probar([['Sol',700,1010],['y',1010,1640],['no',1640,1800]]),[['Sol',700,1010],['y',1500,1640],['no',1640,1800]])
  assert.deepEqual(probar([['Sol',700,960],['y',960,1640],['no',1640,1800]])[1],['y',1500,1640])
  // Times without gaps: the end of the word before goes back to where the voice stops.
  assert.deepEqual(probar([['corona',600,1700],['que',1700,1900]]),[['corona',600,1000],['que',1500,1900]])
  // Two pauses in a row before the same word: the last one decides.
  const dos={pausas:[[1000*MS,1400*MS],[1420*MS,1600*MS]]}
  assert.deepEqual(probar([['corona',600,1000],['la',1620,1800]],dos),[['corona',600,1000],['la',1620,1800]])
  assert.deepEqual(probar([['corona',600,1000],['la',1700,1900]],dos)[1],['la',1600,1900])
  // Silence before the first word is a pause too.
  assert.deepEqual(probar([['Hola',0,900]],{inicio:400*MS,pausas:[]}),[['Hola',400,900]])
})
test('given times: what is not corrected',()=>{
  for(const lista of [
    // Too far from where the voice comes back.
    [['uno',600,1000],['dos',1801,2000]],
    // An entry said as several words can have the pause inside.
    [['uno dos',600,1700],['tres',1700,1900]],
    [['930',600,1700],['grados',1700,1900]],
    // Entirely inside the silence: there is no sound to put it on.
    [['uno',600,1000],['y',1100,1300],['dos',1500,1800]]
  ]) assert.deepEqual(probar(lista),lista)
  // At 300 ms it still is.
  assert.equal(probar([['uno',600,1000],['dos',1800,2000]])[1][1],1500)
})

test('the times of a take are corrected with its recording, and a take without times is estimated',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'tiempos-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const {audio,palabras}=casos[0], voces={a:join(dir,'a.wav'),b:join(dir,'b.wav')}, frase=palabras.map(p=>p.palabra).join(' ')
  wav(voces.a,audio); wav(voces.b,audio)
  const dados={a:atrasar(palabras,250)}, copia=structuredClone(dados)
  const guion={idioma:'es',escenas:[{voz:[{toma:'a',frase},{toma:'b',frase}]}]}
  const listas=(await preparar(guion,dados,voces,{})).palabras
  assert.ok(peor(dados.a,palabras)>LIMITE)
  assert.ok(peor(listas.a,palabras)<=LIMITE)
  assert.deepEqual(dados,copia)
  assert.deepEqual(listas.b,estimar(frase,oir(audio),'es'))
})

// Joins the words of a phrase said in full into the ones it was written with.
const comienzos=(frase,idioma,oido)=>estimar(frase,oido,idioma).map(p=>p.inicio)
test('estimated times: digits and units take as long as the words they are read as',()=>{
  for(const [idioma,escrita,dicha,juntas] of [
    ['es','llega a unos 930 grados, dicen.','llega a unos novecientos treinta grados, dicen.',[[3,2]]],
    ['es','casi el 45 % de ellos','casi el cuarenta y cinco por ciento de ellos',[[2,3],[3,2]]],
    ['es','unos 30 °C de más','unos treinta grados de más',[[1,1]]],
    ['es','a 300 km/h y 5 km más','a trescientos kilometros por hora y cinco kilometros más',[[2,3]]],
    ['en','about 930 degrees in 2024 alone','about nine hundred thirty degrees in twenty twenty-four alone',[[1,3],[4,2]]]
  ]) {
    const {audio}=voz(dicha), oido=oir(audio), largas=comienzos(dicha,idioma,oido)
    let i=0
    const esperados=escrita.split(' ').map((_,n)=>{ const en=largas[i]; i+=juntas.find(([k])=>k===n)?.[1]??1; return en })
    const actuales=comienzos(escrita,idioma,oido)
    actuales.forEach((n,k)=>assert.ok(Math.abs(n-esperados[k])<=1,escrita+' '+k))
  }
  // The script is in Spanish unless it says otherwise. Another language keeps three letters per digit.
  const oido=oir(voz('llega a unos novecientos treinta grados').audio), frase='llega a unos 930 grados'
  assert.deepEqual(comienzos(frase,undefined,oido),comienzos(frase,'es',oido))
  assert.deepEqual(comienzos(frase,'pt',oido),comienzos('llega a unos xxxxxxxxx grados','pt',oido))
  assert.notDeepEqual(comienzos(frase,'pt',oido),comienzos(frase,'es',oido))
})

// What an estimate does guarantee: the word after a pause marked by a sign. The rest
// depend on the pace of the voice.
test('estimated times: the word after a pause with its sign is within 150 ms',()=>{
  for(const {audio,palabras} of casos) {
    const estimadas=estimar(palabras.map(p=>p.palabra).join(' '),oir(audio))
    palabras.forEach((p,i)=>{ if(sigue(palabras,i)) assert.ok(Math.abs(estimadas[i].inicio-p.inicio)<=LIMITE,p.palabra) })
  }
})
