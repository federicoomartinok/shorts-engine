// The output folder of each form, with real renders of two outputs: which files there are, what they have, and
// what happens when one form renders where the other one did. In its own file because it renders.
// The cuts, and what is never deleted, are in outputs.test.mjs, without rendering.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync,existsSync,readFileSync,readdirSync } from 'node:fs'
import { setPriority } from 'node:os'
import { join } from 'node:path'
import * as engine from 'shorts-engine'
import { check,render } from 'shorts-engine/api'
import { hash } from '../scripts/reglas.mjs'
import { spanishNames } from '../src/names.mjs'
import { temporal } from './paquete.mjs'

setPriority(10)
const FORMATS={wide:'horizontal',tall:'vertical'}
const old={version:1,fps:30,total:0,
  salidas:Object.entries(FORMATS).map(([id,formato])=>({id,formato,zonas:[{nombre:'all',arriba:54,derecha:96,abajo:54,izquierda:96}]})),
  escenas:[{id:'s',anim:'tarjeta',ventana:48000,parametros:{rotulo:'01',texto:'A cloud'},voz:[{toma:'a',frase:'Cloud'}]}]}
const palabras={a:[{palabra:'Cloud',inicio:8000,fin:24000}]}
const english={version:1,fps:30,total:0,
  outputs:Object.entries(FORMATS).map(([id,format])=>({id,format,margins:[{name:'all',top:54,right:96,bottom:54,left:96}]})),
  scenes:[{id:'s',anim:'card',duration:48000,params:{label:'01',text:'A cloud'},voice:[{take:'a',phrase:'Cloud'}]}]}
const words={a:[{word:'Cloud',start:8000,end:24000}]}
const OLD={approval:'aprobado.json',outputs:'salidas',run:'corrida',runs:'corridas',files:['firmas.bin','linea.json','mezcla.wav','salida.mp4'],mp4:'salida.mp4'}
const ENGLISH={approval:'approved.json',outputs:'outputs',run:'run',runs:'runs',files:['mix.wav','signatures.bin','timeline.json','video.mp4'],mp4:'video.mp4'}

const json=(...path)=>JSON.parse(readFileSync(join(...path),'utf8'))
const sums=file=>execFileSync('ffmpeg',['-v','error','-i',file,'-map','0:v','-f','md5','-','-map','0:a','-f','md5','-'],{encoding:'utf8',windowsHide:true})
const named=(dir,form)=>Object.fromEntries(json(dir,form.approval)[form.outputs].map(o=>[o.id,o[form.run]]))
const at=(dir,form,id,run)=>join(dir,id,form.runs,run)
// The bytes of an approval and of everything in the runs that it names.
const approved=(dir,form)=>[hash(readFileSync(join(dir,form.approval))),...Object.entries(named(dir,form)).map(([id,run])=>
  readdirSync(at(dir,form,id,run)).sort().map(n=>n+' '+hash(readFileSync(join(at(dir,form,id,run),n)))))]
// The approval has the hashes of the files that are there, in folders with those files and no others.
function whole(dir,form) {
  const value=json(dir,form.approval)
  assert.deepEqual(Object.keys(value),[form.outputs])
  assert.deepEqual(value[form.outputs].map(o=>o.id),Object.keys(FORMATS))
  for (const o of value[form.outputs]) {
    assert.deepEqual(Object.keys(o),['id',form.run,'sha256'])
    const folder=at(dir,form,o.id,o[form.run])
    assert.deepEqual(readdirSync(folder).sort(),form.files)
    assert.deepEqual(o.sha256,Object.fromEntries(form.files.map(n=>[n,hash(readFileSync(join(folder,n)))])))
  }
}
// Everything in the folder, with the names of the runs of an approval.
const tree=dir=>readdirSync(dir,{recursive:true}).map(n=>n.replaceAll('\\','/')).sort()
const exact=(form,runs)=>[form.approval,...Object.entries(runs).flatMap(([id,run])=>[id,id+'/'+form.runs,id+'/'+form.runs+'/'+run,
  ...form.files.map(n=>id+'/'+form.runs+'/'+run+'/'+n)])].sort()
const keys=value=>value===null || typeof value!=='object' ? [] : Array.isArray(value) ? value.flatMap(keys) :
  Object.entries(value).flatMap(([k,v])=>[k,...keys(v)])

test('both forms, in their own folder and one where the other one was',async t=>{
  const base=temporal(t), dir=join(base,'first'), alone=join(base,'english')
  const before=await engine.renderizar(old,{palabras,trabajo:dir})
  let busy=0
  const now=await render(english,{words,outDir:alone,async onProgress({stage,id}) {
    // The lock is the same for both.
    if (stage==='output' && id==='tall') {
      await assert.rejects(engine.renderizar(old,{palabras,trabajo:alone}),{codigo:'CANDADO_OCUPADO'})
      busy++
    }
  }})
  assert.equal(busy,1)

  await t.test('exactly the files of its form, and the hashes of those files',()=>{
    for (const [folder,form] of [[dir,OLD],[alone,ENGLISH]]) {
      whole(folder,form)
      assert.deepEqual(tree(folder),exact(form,named(folder,form)))
    }
  })
  await t.test('the result names the files that exist',()=>{
    const list=[...before.salidas.map(o=>[dir,OLD,o,o.informe]),...now.outputs.map(o=>[alone,ENGLISH,o,o.report])]
    assert.equal(list.length,4)
    for (const [folder,form,o,report] of list) {
      assert.equal(join(o.mp4),join(at(folder,form,o.id,named(folder,form)[o.id]),form.mp4))
      assert.equal(report.mp4,o.mp4)
      assert.equal(o.sha256,hash(readFileSync(o.mp4)))
    }
  })
  await t.test('the same picture and sound',()=>{
    for (const [i,{mp4}] of now.outputs.entries()) {
      const value=sums(mp4)
      assert.match(value,/^MD5=\w+\s+MD5=\w+\s*$/)
      assert.equal(value,sums(before.salidas[i].mp4))
    }
  })
  await t.test('timeline.json is the timeline of the check, with three more fields',async()=>{
    const lines=await check(english,{words}), runs=named(alone,ENGLISH), spanish=new Set(spanishNames())
    for (const line of lines) {
      const folder=at(alone,ENGLISH,line.output,runs[line.output]), {run,mixHash,signaturesHash,...rest}=json(folder,'timeline.json')
      assert.deepEqual(rest,JSON.parse(JSON.stringify(line)))
      assert.deepEqual([run,mixHash,signaturesHash],
        [runs[line.output],hash(readFileSync(join(folder,'mix.wav'))),hash(readFileSync(join(folder,'signatures.bin')))])
      assert.deepEqual(keys(rest).filter(k=>spanish.has(k)),[])
    }
  })

  const first=named(dir,OLD), was=approved(dir,OLD)
  await t.test('canceled in the second output: the approval of the other form and its runs stay',async()=>{
    const c=new AbortController()
    let tall
    await assert.rejects(render(english,{words,outDir:dir,signal:c.signal,onProgress({stage,id}) {
      if (stage==='output') tall=id==='tall'
      if (tall && stage==='encode') c.abort(Error('stop'))
    }}),{code:'CANCELED'})
    assert.deepEqual(approved(dir,OLD),was)
    assert.ok(!existsSync(join(dir,ENGLISH.approval)) && !existsSync(join(dir,'render.lock')))
  })
  await t.test('a file that changes after its verification is not approved',async()=>{
    await assert.rejects(render(english,{words,outDir:dir,onProgress({stage,id}) {
      if (stage!=='output' || id!=='tall') return
      const runs=readdirSync(join(dir,'wide/runs')).filter(n=>existsSync(join(dir,'wide/runs',n,'video.mp4')))
      for (const n of runs) appendFileSync(join(dir,'wide/runs',n,'mix.wav'),'x')
    }}),e=>{
      assert.equal(e.code,'FILE_CHANGED')
      assert.match(e.message,/mix\.wav/)
      return true
    })
    assert.deepEqual(approved(dir,OLD),was)
    assert.ok(!existsSync(join(dir,ENGLISH.approval)))
  })
  let second
  await t.test('from the old names to the English ones',async()=>{
    const warnings=[]
    await render(english,{words,outDir:dir,onWarning:w=>warnings.push(w.code)})
    assert.ok(!warnings.some(c=>/^(APPROVAL_UNREADABLE|RUN_MISSING|CLEANUP_FAILED)$/.test(c)),warnings.join())
    whole(dir,ENGLISH)
    second=named(dir,ENGLISH)
    assert.ok(!existsSync(join(dir,OLD.approval)))
    for (const id of Object.keys(FORMATS)) {
      assert.deepEqual(readdirSync(join(dir,id,'runs')),[second[id]])
      assert.deepEqual(readdirSync(at(dir,OLD,id,first[id])).sort(),OLD.files)
    }
  })
  await t.test('and back',async()=>{
    const files=approved(dir,ENGLISH).slice(1)
    await engine.renderizar(old,{palabras,trabajo:dir})
    whole(dir,OLD)
    const third=named(dir,OLD)
    assert.ok(!existsSync(join(dir,ENGLISH.approval)))
    for (const [i,id] of Object.keys(FORMATS).entries()) {
      assert.deepEqual(readdirSync(join(dir,id,'corridas')),[third[id]])
      const folder=at(dir,ENGLISH,id,second[id])
      assert.deepEqual(readdirSync(folder).sort().map(n=>n+' '+hash(readFileSync(join(folder,n)))),files[i])
    }
  })
})
