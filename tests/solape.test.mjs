import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { chequear } from '../src/index.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { diagnostico } from '../src/errores.mjs'
import { recursos } from '../src/texto.mjs'

const leer=nombre=>JSON.parse(readFileSync(new URL('corpus/solapa-con-el-sello/'+nombre,import.meta.url)))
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
  assert.deepEqual([d.campo,d.id,d.con],['parametros.texto','texto','sello'])
  const {texto}=escenas.escenas[0].parametros
  assert.equal(d.letras,[...texto].length)
  assert.ok(d.entran>0 && d.entran<d.letras,String(d.entran))
  assert.equal(e.ingles,'Output horizontal, Scene respuesta, Field parametros.texto, Text ID texto, Frame 30 (1.000 s)'+
    ' — It overlaps the verdict stamp. '+d.letras+' characters, about '+d.entran+' fit depending on the letters. Shorten the text.')
  // Con lo que dice que entra, el guion pasa; con la palabra siguiente entera, no.
  const corto=[...texto].slice(0,d.entran).join('').trimEnd()
  escenas.escenas[0].parametros.texto=corto
  await revisar(escenas)
  escenas.escenas[0].parametros.texto=[...texto].slice(0,d.entran+2).join('')
  await solape(escenas)
})

test('SOLAPE sin un texto del guion que acortar queda como estaba',async ()=>{
  // Un módulo que no dice de qué campo sale cada texto.
  const {componer}=MODULOS.tarjeta
  const modulos={tarjeta:{...MODULOS.tarjeta,componer:{horizontal:(...a)=>componer.horizontal(...a),vertical:componer.vertical}}}
  await assert.rejects(()=>chequear(leer('escenas.json'),{palabras:leer('palabras.json'),modulos}),e=>{
    assert.equal(e.ingles,'Output horizontal, Scene respuesta, Text ID sello, Frame 30 (1.000 s)'+
      ' — It overlaps the title. Move the elements apart or shorten the text.')
    assert.equal(e.message,'horizontal respuesta sello cuadro 30 SOLAPE')
    return true
  })
})

test('SOLAPE no manda acortar un subtítulo que sale de lo que se dice',async ()=>{
  const frase='Los pulpos tienen tres corazones de verdad'
  const palabras={voz:frase.split(' ').map((palabra,i)=>({palabra,inicio:i*24000,fin:(i+1)*24000}))}
  const escenas=subtitulos=>({version:1,fps:30,total:0,salidas:[{id:'uno',formato:'horizontal',zonas:[
    {nombre:'general',arriba:54,derecha:96,abajo:786,izquierda:96}]}],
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

function foto(dir) {
  const ruta=join(dir,'foto.png'), lienzo=createCanvas(1920,1080)
  lienzo.getContext('2d').fillRect(0,0,1920,1080)
  writeFileSync(ruta,lienzo.encodeSync('png'))
  return ruta
}

// Una palabra cada medio segundo, con los bloques que se pidan.
function guion(frase,{titulo='Corazones',abajo=54,arriba=54,bloques,modulo}={}) {
  const palabras={voz:frase.split(' ').map((palabra,i)=>({palabra,inicio:i*24000,fin:(i+1)*24000}))}
  const escenas={version:1,fps:30,total:0,salidas:[{id:'uno',formato:'horizontal',zonas:[
    {nombre:'general',arriba,derecha:96,abajo,izquierda:96}]}],
  escenas:[{id:'a',anim:'tarjeta',parametros:{rotulo:'01',texto:titulo},voz:[{toma:'voz',frase}],
    ...(bloques && {subtitulos:{bloques}}),...modulo}]}
  return {escenas,palabras}
}
const falla=({escenas,palabras},opciones)=>
  chequear(escenas,{palabras,...opciones}).then(()=>assert.fail('pasó'),e=>e)
const FRASE='Los pulpos tienen tres corazones de verdad'
const chocan={arriba:200,abajo:630}

test('un bloque escrito que choca pide partirlo, y partido pasa',async ()=>{
  const resto='y además su sangre es de un color azul intenso', frase=FRASE+' '+resto
  const zona={arriba:200,abajo:580}, fin=frase.split(' ').length*24000
  const e=await falla(guion(frase,{...zona,bloques:[{texto:frase,inicio:0,fin}]}))
  assert.equal(e.codigo,'SOLAPE',e.message)
  assert.match(e.ingles,/Field subtitulos\.bloques\[0\]\.texto, .*It overlaps the title\. 89 characters, about \d+ fit depending on the letters\. Split this block into two or more blocks\.$/)
  const [a,b]=[5,10].map(n=>n*24000), palabras=frase.split(' ')
  const partido=guion(frase,{...zona,bloques:[[0,a],[a,b],[b,fin]].map(([inicio,fin])=>
    ({texto:palabras.slice(inicio/24000,fin/24000).join(' '),inicio,fin}))})
  await chequear(partido.escenas,{palabras:partido.palabras})
})

test('un bloque de una palabra no se puede partir ni acortar: va el mensaje general',async ()=>{
  const larga='Otorrinolaringologicamente'.repeat(6)
  const e=await falla(guion(larga,{titulo:'Uno',bloques:[{texto:larga,inicio:0,fin:24000}]}))
  assert.equal(e.codigo,'TEXTO_DESBORDA',e.message)
  assert.match(e.ingles,/ — Text extends beyond the safe area\. Shorten it or reduce the margins\.$/)
})

test('si entran menos de cinco letras no se aconseja acortar',async ()=>{
  const e=await falla(guion(FRASE,{titulo:'Tres corazones',arriba:400,abajo:480}))
  assert.equal(e.codigo,'SOLAPE',e.message)
  assert.match(e.ingles,/ — It overlaps the title\. The captions stay at one height in the whole video and there is no room left for this text\. Shorten it, change estilo\.lugar or make the captions shorter\.$/)
})

test('el título de una imagen se nombra en inglés',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'solape-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const g=guion(FRASE+' y también sangre de color azul',{arriba:680,modulo:{anim:'imagen',
    parametros:{imagen:'foto',titulo:'Corazones',lugar:'centro'},subtitulos:{palabras:8,renglones:4}}})
  Object.assign(g.escenas.salidas[0].zonas[0],{izquierda:700,derecha:700})
  // El título solo coincide con los subtítulos si se pide que dure la escena.
  g.escenas.estilo={titulo:{dura:'escena'}}
  const e=await falla(g,{imagenes:{foto:foto(dir)}})
  assert.equal(e.codigo,'SOLAPE',e.message)
  assert.match(e.ingles,/Field subtitulos, .*It overlaps the title\./)
})

// Lo que se ve en cada módulo, con todos sus textos: ninguno sale con su id.
test('cada texto de los módulos incluidos tiene nombre en inglés',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'solape-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const imagenes={foto:foto(dir)}
  for (const [anim,modulo] of Object.entries(MODULOS)) {
    const {campos={}}=modulo.componer.horizontal
    const textos=Object.fromEntries(Object.values(campos).filter(v=>typeof v==='string').map(v=>[v,'Uno']))
    const g=guion('Uno dos',{modulo:{anim,parametros:{...modulo.ejemplo,...textos},veredicto:{valor:'CIERTO',en:0.1}}})
    g.escenas.total=1
    const [linea]=await chequear(g.escenas,{palabras:g.palabras,...(modulo.imagen && {imagenes})})
    const escena=linea.escenas[0]
    const vistos=modulo.componer.horizontal({parametros:escena.parametros,escena,fps:linea.fps,linea},
      linea.zona,recursos(linea.fuente)).map(x=>x.id)
    for (const id of new Set([...vistos,...Object.keys(campos).filter(k=>k!=='subtitulos')]))
    {
      const {ingles}=diagnostico('SOLAPE',{con:id,campo:'parametros.x',letras:10,entran:9},'')
      assert.ok(!ingles.includes('overlaps '+id+'.'),anim+' '+id+': '+ingles)
    }
  }
})
