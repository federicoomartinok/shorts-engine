// The zoom punch of a still image ends in a step so small that the encoder kept the frame
// before it, and a correct video was rejected with IMAGEN_ORDEN. That step is a key frame.
import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { claves } from '../src/claves.mjs'
import { componer } from '../src/componer.mjs'
import { comparable,firmar } from '../src/firma.mjs'
import { golpes } from '../src/fondo.mjs'
import { FORMATOS } from '../src/formatos.mjs'
import { verificar } from '../src/verificar.mjs'
import { carpeta } from './carpetas.mjs'
import { salidaDe } from './comun.mjs'
import { draw,encode,faults,leaves,script,STILL,texture } from './quieta.mjs'

setPriority(10)

function photo(t,format,paint,options) {
  const dir=carpeta(t,'golpe-quieto'), {ancho,alto}=FORMATOS[format]
  writeFileSync(dir+'/p.png',paint(ancho,alto,options).encodeSync('png'))
  return dir
}
const LEAVES={vertical:{amp:10,tone:120,small:8,edge:60},horizontal:{amp:25,tone:60,small:6,edge:90}}

test('the key frame is the later frame of the compared pair that changes least in each zoom punch, and only in still scenes',async t=>{
  const p=photo(t,'horizontal',leaves,LEAVES.horizontal)+'/p.png', make=(fps,o,...rest)=>script(p,'horizontal',fps,o,...rest)
  // At 30 fps the ninth step still moves the corners; at 60, the one before the last.
  assert.deepEqual(await claves(await make(30)),[9])
  assert.deepEqual(await claves(await make(60)),[17])
  const {transicion,...cut}=STILL
  assert.deepEqual(await claves(await make(30,{seconds:2,parameters:{planos:[STILL,cut,STILL]}})),[9,40+9])
  assert.deepEqual(await claves(await make(30,{parameters:cut})),[])
  // The picture of a clip changes by itself.
  const shots=[{clip:'c',transicion:'golpe'},{imagen:'p',transicion:'golpe',desde:60}]
  assert.deepEqual(golpes(shots,{inicio:0,fin:120},30),[{desde:60,ultimo:69}])
  // With movement the scene has another order rule.
  assert.deepEqual(await claves(await make(30,{parameters:{...STILL,movimiento:{tipo:'acercar'}}})),[])
})

test('a caption that changes when the zoom ends does not hide the small step',async t=>{
  const p=photo(t,'horizontal',leaves,LEAVES.horizontal)+'/p.png'
  // At 60 fps the second word starts at frame 18, one after the small step.
  const l=await script(p,'horizontal',60,{voz:[{toma:'a',frase:'uno dos'}]},
    {a:[{palabra:'uno',inicio:0,fin:14400},{palabra:'dos',inicio:14400,fin:38400}]},salidaDe('horizontal').zonas)
  const signs=(await draw(l)).map(b=>firmar(b,1920))
  assert.ok(comparable(signs[17],signs[18])>comparable(signs[16],signs[17]) && comparable(signs[16],signs[17])>0)
  assert.deepEqual(await claves(l),[17])
})

for(const [format,fps,small] of [['vertical',30,9],['horizontal',60,17]])
test(format+' at '+fps+' fps: a correct still image is approved, and its faults are not',async t=>{
  const dir=photo(t,format,leaves,LEAVES[format]), l=await script(dir+'/p.png',format,fps), mp4=dir+'/salida.part.mp4'
  await componer(l,dir,{})
  await verificar(mp4)
  const raw=await draw(l), keys=await claves(l), order=raw.map((_,f)=>f), result=async(...a)=>(await encode(l,raw,dir+'/v.mp4',...a)).code
  assert.deepEqual(keys,[small])
  // Without the key frame, the same correct video is rejected.
  assert.equal(await result(order,[]),'IMAGEN_ORDEN')
  for(const [name,wrong] of Object.entries(faults(l.cuadros,small))) assert.equal(await result(wrong,keys),'IMAGEN_ORDEN',name)
})

test('a frame that only differs from the one two before it is the key frame',async t=>{
  const dir=photo(t,'horizontal',leaves,{amp:10,tone:80,small:8,edge:60})
  const l=await script(dir+'/p.png','horizontal',60,{parameters:{...STILL,titulo:'Two words'}},{},salidaDe('horizontal').zonas)
  const raw=await draw(l), signs=raw.map(b=>firmar(b,1920)), keys=await claves(l), order=raw.map((_,f)=>f)
  assert.deepEqual([[16,17],[17,18],[16,18]].map(([a,b])=>comparable(signs[a],signs[b])>0),[false,false,true])
  assert.deepEqual(keys,[18])
  const result=async(...a)=>(await encode(l,raw,dir+'/v.mp4',...a)).code
  assert.equal(await result(order,keys),undefined)
  // On the last step between consecutive frames, the key frame makes it worse.
  assert.equal(await result(order,[16]),'IMAGEN_ORDEN')
  assert.ok(await result(faults(l.cuadros,18,2).repeat,keys))
})

for(const [format,options] of [['horizontal',{amp:50,fine:1,grain:20,bars:0,seed:70}],['vertical',{amp:30,fine:1,grain:20,bars:40,seed:90}]])
test(format+' at 60 fps: a repeated frame that used to pass is rejected',async t=>{
  const dir=photo(t,format,texture,options), l=await script(dir+'/p.png',format,60), raw=await draw(l), keys=await claves(l)
  assert.deepEqual(keys,[16])
  const {repeat}=faults(l.cuadros,16)
  assert.equal((await encode(l,raw,dir+'/v.mp4',repeat,[])).code,undefined)
  assert.equal((await encode(l,raw,dir+'/v.mp4',repeat,keys)).code,'IMAGEN_ORDEN')
})
