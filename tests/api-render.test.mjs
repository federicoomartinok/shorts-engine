// One render through each entry, and what a render gives back. In its own file because it renders.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync,mkdirSync } from 'node:fs'
import { setPriority } from 'node:os'
import { join } from 'node:path'
import { render } from 'shorts-engine/api'
import * as engine from 'shorts-engine'
import { STAGES,results } from '../src/english.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { escenas,palabras,temporal } from './paquete.mjs'
import { builtIn,compare } from './untranslated.mjs'

setPriority(10)
const ffmpeg=(...args)=>execFileSync('ffmpeg',['-v','error','-y',...args],{windowsHide:true})
const failure=async promise=>{
  try { await promise }
  catch(e) { return e }
  assert.fail('it did not fail')
}

test('a render through each entry gives the same video and sound',async t=>{
  const folder=temporal(t), before=[], stages=[]
  const old=await engine.renderizar(escenas,{palabras,trabajo:join(folder,'old'),alAvanzar:e=>before.push(e)})
  const english={version:1,fps:30,total:0,outputs:[{id:'uno',format:'horizontal',margins:[{name:'general',top:54,right:96,bottom:54,left:96}]}],
    scenes:[{id:'inicio',anim:'card',duration:96000,params:{label:'01',text:'Una nube'},voice:[{take:'cielo',phrase:'Nube'}]}]}
  const now=await render(english,{words:{cielo:[{word:'Nube',start:16000,end:48000}]},outDir:join(folder,'new'),onProgress:e=>stages.push(e)})
  const [a]=old.salidas, [b]=now.outputs
  const sums=file=>ffmpeg('-i',file,'-map','0:v','-f','md5','-','-map','0:a','-f','md5','-').toString()
  assert.match(sums(a.mp4),/MD5=\w+\s+MD5=\w+/)
  assert.equal(sums(b.mp4),sums(a.mp4))
  assert.ok(existsSync(b.mp4))

  // What a render gives back, in both.
  const missing=new Set()
  compare(old,results(MODULOS,builtIn).result,'render',missing,new Set())
  assert.deepEqual([...missing],[])
  assert.deepEqual(Object.keys(now),['version','outputs'])
  assert.deepEqual(Object.keys(b),['id','mp4','sha256','report'])
  assert.deepEqual([b.report.output,b.report.frames,b.report.lufs,b.report.peak],[a.informe.salida,a.informe.cuadros,a.informe.lufs,a.informe.pico])
  assert.deepEqual(b.report.layout.stages.map(s=>s.name),['check','render','verify'])
  assert.deepEqual(new Set(stages.map(e=>STAGES.values[e.stage])),new Set(before.map(e=>e.etapa)))
  for (const e of stages) assert.ok(Object.hasOwn(STAGES.values,e.stage) && Object.keys(e).every(k=>['stage','id','pid','type','peak'].includes(k)),JSON.stringify(e))

  // A cancel in the middle, and the lock of a run that stopped.
  const c=new AbortController(), reason=Error('stop')
  const e=await failure(render(english,{words:{cielo:[{word:'Nube',start:16000,end:48000}]},outDir:join(folder,'new'),signal:c.signal,
    onProgress(p) { if (p.stage==='encode') c.abort(reason) }}))
  assert.deepEqual([e.name,e.code,e.cause],['AbortError','CANCELED',reason])
  const lock=join(folder,'new','render.lock'), notes=[]
  assert.ok(!existsSync(lock))
  mkdirSync(lock)
  await assert.rejects(render(english,{words:{cielo:[{word:'Nube',start:16000,end:48000}]},outDir:join(folder,'new'),
    onWarning(w) { notes.push(w); throw reason }}),x=>x===reason)
  assert.deepEqual(notes.map(w=>[w.code,Object.keys(w).join()]),[['LOCK_RECOVERED','code,message']])
})
