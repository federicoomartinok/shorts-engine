import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chequear } from '../src/index.mjs'
import { MODULOS } from '../src/modulos.mjs'

const leer=nombre=>JSON.parse(readFileSync(new URL('corpus/solapa-con-el-marcador/'+nombre,import.meta.url)))
const revisar=escenas=>chequear(escenas,{palabras:leer('palabras.json')})
async function solape(escenas) {
  const e=await revisar(escenas).then(()=>assert.fail('pasó'),e=>e)
  assert.equal(e.codigo,'SOLAPE',e.message)
  return e
}

test('SOLAPE nombra el texto a acortar, con quién choca y cuánto entra',async ()=>{
  const escenas=leer('escenas.json')
  const e=await solape(escenas)
  const [d]=e.errores
  assert.deepEqual([d.campo,d.id,d.con],['parametros.rotulo','etiqueta','marcador-0'])
  const rotulo=escenas.escenas[0].parametros.rotulo
  assert.equal(d.letras,[...rotulo].length)
  assert.ok(d.entran>0 && d.entran<d.letras,String(d.entran))
  assert.equal(e.ingles,'Output horizontal, Scene respuesta, Field parametros.rotulo, Text ID etiqueta, Frame 0 (0.000 s)'+
    ' — It overlaps the score counter. '+d.letras+' characters, about '+d.entran+' fit depending on the letters. Shorten the text.')
  // Con lo que dice que entra, el guion pasa; con la palabra siguiente entera, no.
  const corto=[...rotulo].slice(0,d.entran).join('').trimEnd()
  escenas.escenas[0].parametros.rotulo=corto
  await revisar(escenas)
  escenas.escenas[0].parametros.rotulo=[...rotulo].slice(0,d.entran+2).join('')
  await solape(escenas)
})

test('SOLAPE sin un texto del guion que acortar queda como estaba',async ()=>{
  // Un módulo que no dice de qué campo sale cada texto.
  const {componer}=MODULOS.tarjeta
  const modulos={tarjeta:{...MODULOS.tarjeta,componer:{horizontal:(...a)=>componer.horizontal(...a),vertical:componer.vertical}}}
  await assert.rejects(()=>chequear(leer('escenas.json'),{palabras:leer('palabras.json'),modulos}),e=>{
    assert.equal(e.ingles,'Output horizontal, Scene respuesta, Text ID marcador-0, Frame 0 (0.000 s)'+
      ' — Text overlaps another element. Move the elements apart or shorten the text.')
    assert.equal(e.message,'horizontal respuesta marcador-0 cuadro 0 SOLAPE')
    return true
  })
})

test('SOLAPE no manda acortar un subtítulo que sale de lo que se dice',async ()=>{
  const frase='Los pulpos tienen tres corazones de verdad'
  const palabras={voz:frase.split(' ').map((palabra,i)=>({palabra,inicio:i*24000,fin:(i+1)*24000}))}
  const escenas=subtitulos=>({version:1,fps:30,total:0,salidas:[{id:'uno',formato:'horizontal',zonas:[
    {nombre:'general',arriba:54,derecha:96,abajo:774,izquierda:96}]}],
  escenas:[{id:'a',anim:'tarjeta',parametros:{rotulo:'01',texto:'Corazones'},voz:[{toma:'voz',frase}],...subtitulos}]})
  const error=datos=>chequear(datos,{palabras}).then(()=>assert.fail('pasó'),e=>e)
  // Palabra por palabra no hay nada escrito que acortar.
  const suelto=await error(escenas())
  assert.equal(suelto.codigo,'SOLAPE')
  assert.doesNotMatch(suelto.ingles,/characters/)
  // En grupos sí: se baja la cantidad de palabras.
  const grupos=await error(escenas({subtitulos:{palabras:4}}))
  assert.match(grupos.ingles,/Field subtitulos, .*It overlaps the title\. .*Lower subtitulos\.palabras\./)
})
