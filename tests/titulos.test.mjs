// A long title over a picture, in vertical. Draws frames, renders nothing.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { mkdtempSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority,tmpdir } from 'node:os'
import { join } from 'node:path'
import { chequear } from '../src/index.mjs'

setPriority(10)

const dir=mkdtempSync(join(tmpdir(),'titles-'))
test.after(()=>rmSync(dir,{recursive:true,force:true}))
const imagenes={tall:join(dir,'tall.png'),wide:join(dir,'wide.png')}
for (const [ruta,w,h] of [[imagenes.tall,1080,1920],[imagenes.wide,1920,1080]]) {
  const canvas=createCanvas(w,h), g=canvas.getContext('2d')
  g.fillStyle='#777'
  g.fillRect(0,0,w,h)
  writeFileSync(ruta,canvas.encodeSync('png'))
}
const ZONES={vertical:{arriba:288,derecha:192,abajo:480,izquierda:120},horizontal:{arriba:54,derecha:96,abajo:54,izquierda:96}}
// Caption size of each format.
const CAPTION={vertical:88,horizontal:80}

async function check(formato,parametros) {
  const [linea]=await chequear({version:1,fps:30,idioma:'en',total:0,
    salidas:[{id:formato,formato,zonas:[{nombre:'z',...ZONES[formato]}]}],
    escenas:[{id:'e',anim:'imagen',ventana:192000,voz:[],
      parametros:{imagen:formato==='vertical' ? 'tall' : 'wide',...parametros}}]},{imagenes,palabras:{}})
  return linea
}
const title=linea=>linea.composicion.escenas[0].textos.find(t=>t.id==='titulo')
const drawn=async(...args)=>{ const t=title(await check(...args)); return [t.letra,t.renglones] }
const rejection=(...args)=>check(...args).then(()=>assert.fail('passed'),e=>e)

const SHORT='Why do octopuses have three'                                  // 27 characters
const MEDIUM='Why do octopuses have three hearts and'                      // 38
const LONG='Why do octopuses have three hearts and blue blood flowing'     // 57
const TOO_LONG=LONG+' through their soft bodies in the cold deep ocean'    // 106

test('vertical: a title under the caption size takes more lines, up to five, never above that size',async()=>{
  assert.deepEqual(await drawn('vertical',{titulo:SHORT}),[104,3])
  assert.deepEqual(await drawn('vertical',{titulo:MEDIUM}),[CAPTION.vertical,4])
  const [size,lines]=await drawn('vertical',{titulo:LONG})
  assert.ok(size>=70 && size<=CAPTION.vertical,size+' px')
  assert.equal(lines,5)
  // Over a picture lower than the frame too.
  assert.ok((await drawn('vertical',{imagen:'wide',titulo:LONG}))[0]>=70)
})

test('horizontal keeps three lines, and a title three lines cannot hold is still rejected',async()=>{
  const [size,lines]=await drawn('horizontal',{titulo:TOO_LONG+' waters at night'})
  assert.ok(size<CAPTION.horizontal,size+' px')
  assert.equal(lines,3)
  assert.equal((await rejection('vertical',{titulo:TOO_LONG})).codigo,'BLOQUE_NO_ENTRA')
})

test('where more lines would reach the proteger region, the title stays small and the script still passes',async()=>{
  const region={modo:'llena',proteger:{x:0.3,y:0.3,ancho:0.4,alto:0.2},lugar:'arriba'}
  assert.deepEqual(await drawn('vertical',{titulo:MEDIUM,...region}),[68,3])
  // Five lines would reach the region and four do not.
  assert.deepEqual(await drawn('vertical',{titulo:LONG,...region}),[66,4])
})
