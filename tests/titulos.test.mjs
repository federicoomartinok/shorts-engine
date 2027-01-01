// A long title over a picture, in vertical, and what the check advises when a title covers
// the proteger region. Draws frames, renders nothing.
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

async function check(formato,parametros,said,estilo) {
  let t=4800
  const palabras=said ? {t:said.split(' ').map(palabra=>({palabra,inicio:t,fin:t+=14400}))} : {}
  const [linea]=await chequear({version:1,fps:30,idioma:'en',total:0,...(estilo && {estilo}),
    salidas:[{id:formato,formato,zonas:[{nombre:'z',...ZONES[formato]}]}],
    escenas:[{id:'e',anim:'imagen',ventana:192000,voz:said ? [{toma:'t',frase:said}] : [],
      parametros:{imagen:formato==='vertical' ? 'tall' : 'wide',...parametros}}]},{imagenes,palabras})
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

// With the captions in the middle, a taller title would send a low picture under them.
test('a title takes no more lines where they would drop a low picture below the captions',async()=>{
  const args=[{imagen:'wide',titulo:MEDIUM,lugar:'centro'},'This is a new day for us all here',{lugar:'centro'}]
  const linea=await check('vertical',...args)
  assert.deepEqual([title(linea).letra,title(linea).renglones],[68,3])
  const escena=linea.composicion.escenas[0], captions=escena.textos.filter(t=>t.clase==='subtitulo')
  assert.ok(escena.imagenes[0].caja.y<Math.max(...captions.map(t=>t.caja.y+t.caja.alto)))
})

// The region sits where a title placed at the top goes.
const TOP={x:0.2,y:0.16,ancho:0.6,alto:0.12}
const HEARTS={titulo:'Octopuses have three beating hearts and blue blood',destacado:'three beating hearts'}

test('a title over the region: the message names each place that was tried and passes',async()=>{
  const parametros={...HEARTS,proteger:TOP,lugar:'arriba'}
  const e=await rejection('vertical',parametros)
  assert.equal(e.codigo,'REGION_TAPADA')
  assert.match(e.ingles,/covers the proteger region\. Tried and passing: set lugar to centro or abajo; or remove lugar\.$/)
  assert.match(e.message,/Probado y pasa: poné lugar en centro o abajo; o sacá lugar$/)
  for (const lugar of ['centro','abajo',undefined]) await check('vertical',{...parametros,lugar})
  // Shortening does not help here, so it is not advised.
  await assert.rejects(check('vertical',{...parametros,titulo:'Hearts',destacado:'Hearts'}),{codigo:'REGION_TAPADA'})
})

const MIDDLE={x:0.2,y:0.25,ancho:0.6,alto:0.45}

test('a shorter title is advised with a length that passes, and not when the title hides captions',async()=>{
  const parametros={...HEARTS,proteger:MIDDLE}
  const e=await rejection('horizontal',parametros)
  const found=/Tried and passing: cut the title to its first (\d+) characters\.$/.exec(e.ingles)
  assert.ok(found,e.ingles)
  await check('horizontal',{...parametros,titulo:HEARTS.titulo.slice(0,+found[1])})
  const spoken=await rejection('horizontal',parametros,HEARTS.titulo+'.')
  assert.match(spoken.ingles,/Move the region off the text or use another image for this format\.$/)
})

test('when nothing tried passes, the message says to move the region or change the image',async()=>{
  const e=await rejection('horizontal',{...HEARTS,proteger:MIDDLE,lugar:'centro'})
  assert.match(e.ingles,/covers the proteger region\. Move the region off the text or use another image for this format\.$/)
  assert.doesNotMatch(e.ingles,/smaller|shorten|entera/)
})

// A region that grows from the middle of the picture toward a title written at the top.
const moving=(velocidad,y)=>({imagen:'wide',modo:'llena',titulo:'A house',lugar:'arriba',
  movimiento:{tipo:'acercar',velocidad},proteger:{x:0.45,y,ancho:0.1,alto:1-2*y}})

test('a moving region: the lowest velocidad is advised only when it passes',async()=>{
  const slow=await rejection('horizontal',moving(10,0.18))
  assert.match(slow.ingles,/use a lower velocidad, such as 1\./)
  await check('horizontal',moving(1,0.18))
  // Already under the title at the start: speed is not the way out.
  const still=await rejection('horizontal',moving(10,0.12))
  assert.equal(still.codigo,'REGION_TAPADA')
  assert.doesNotMatch(still.ingles,/velocidad/)
  await assert.rejects(check('horizontal',moving(1,0.12)),{codigo:'REGION_TAPADA'})
})
