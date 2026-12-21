import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chequear } from '../src/index.mjs'

const leer=nombre=>JSON.parse(readFileSync(new URL('corpus/ancla-con-apostrofo/'+nombre,import.meta.url)))
// Una palabra cada 15 cuadros, con los dos apóstrofos mezclados.
const DICHAS=["dogs'",'’cause','isn’t',"isn't"]
function cuadro(en) {
  const escenas=leer('escenas.json')
  escenas.escenas[0].voz[0].frase=DICHAS.join(' ')
  escenas.escenas[0].veredicto.en=en
  const palabras={sun:DICHAS.map((palabra,i)=>({palabra,inicio:i*24000,fin:(i+1)*24000}))}
  return chequear(escenas,{palabras}).then(([linea])=>linea.eventos[0].cuadro)
}

test('un ancla encuentra palabras con apóstrofo, recto o tipográfico',async ()=>{
  for (const [en,esperado] of [
    ["@isn't",30],['@isn’t',30],["@'isn't'",30],["@'isn’t'",30],
    ["@isn’t#2",45],["@'isn't'$",45],["@sun:isn't#2+0.1",48],
    ["@dogs'",0],['@dogs’',0],["@'dogs''",0],
    ["@''cause'",15],['@’cause',15],["@'’cause'",15]
  ]) assert.equal(await cuadro(en),esperado,en)
})

test('un apóstrofo mal puesto o una comilla sin cerrar se rechazan',async ()=>{
  for (const en of ["@'cause","@'cause#2","@'isn't","@''cause","@isn''t","@dogs''","@'''","@'a'#2'"])
    await assert.rejects(()=>cuadro(en),e=>e.codigo==='ANCLA_INVALIDA' && e.message.includes("@''cause'"),en)
  await assert.rejects(()=>cuadro("@isn't#3"),/ANCLA_NO_ENCONTRADA/)
})

test('un año abreviado se ancla como dice el error, entre comillas',async ()=>{
  const escenas=leer('escenas.json')
  escenas.escenas[0].voz[0].frase='los ’90s'
  const palabras={sun:['los','’90s'].map((palabra,i)=>({palabra,inicio:i*24000,fin:(i+1)*24000}))}
  for (const en of ["@''90s'","@sun:''90s'#1","@'90s'"]) {
    escenas.escenas[0].veredicto.en=en
    const [linea]=await chequear(escenas,{palabras})
    assert.equal(linea.eventos[0].cuadro,15,en)
  }
  // El apóstrofo ante un número solo vale al abrir la palabra.
  for (const en of ["@'a'2'","@'a'#2'","@''#'","@'x''9'"]) {
    escenas.escenas[0].veredicto.en=en
    await assert.rejects(()=>chequear(escenas,{palabras}),e=>e.codigo==='ANCLA_INVALIDA',en)
  }
})
