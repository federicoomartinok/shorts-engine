// What is deleted and renamed in an output folder, with the two forms of the names. Nothing here renders: the
// runs are small files. The renders are in outputs-render.test.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs,{ existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,statSync,symlinkSync,writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { syncBuiltinESMExports } from 'node:module'
import { setPriority,tmpdir } from 'node:os'
import { join } from 'node:path'
import { hash } from '../scripts/reglas.mjs'
import { aviso } from '../src/errores.mjs'
import { approvalText,approve,clean,formOf,renameFailed,renameRun } from '../src/outputs.mjs'
import * as engine from '../src/index.mjs'
import { render } from '../src/api.mjs'
import { results,toEnglish } from '../src/english.mjs'
import { tomar } from '../src/guardia.mjs'
import { leer } from '../src/leer.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { trabajo } from '../src/trabajo.mjs'
import { escenas,palabras } from './paquete.mjs'
import { builtIn } from './untranslated.mjs'

setPriority(10)
// A timeline of the engine.
const [line]=await engine.chequear(escenas,{palabras})
const base=mkdtempSync(join(tmpdir(),'outputs-'))
test.after(()=>rmSync(base,{recursive:true,force:true}))
const OLD=formOf(false), ENGLISH=formOf(true), FORMS=[['old',OLD,ENGLISH],['English',ENGLISH,OLD]]
const sums=form=>Object.fromEntries(form.files.map(n=>[n,hash(n)]))
const folder=()=>{ const dir=join(base,randomUUID()); mkdirSync(dir); return dir }
// A run with its files, or with others. Gives its id.
function run(dir,form,id,files=form.files,name=randomUUID()) {
  const path=join(dir,id,form.runs,name)
  mkdirSync(path,{recursive:true})
  for (const f of files) writeFileSync(join(path,f),f)
  return name
}
const approval=(dir,form,outputs)=>writeFileSync(join(dir,form.approval),
  approvalText(form,Object.entries(outputs).map(([id,corrida])=>({id,corrida,sha256:sums(form)}))))
// The end of a render that went well, as trabajo.mjs does it, and of one that failed.
function publish(dir,form,outputs) {
  const temporal=join(dir,randomUUID()+'.tmp'), batch=Object.entries(outputs).map(([id,corrida])=>({id,corrida,sha256:sums(form)}))
  writeFileSync(temporal,approvalText(form,batch))
  const kept=approve(dir,form,temporal)
  return [...clean(dir,form,batch,true,kept)]
}
const fail=(dir,form,outputs)=>[...clean(dir,form,Object.entries(outputs).map(([id,corrida])=>({id,corrida})),false)]
const has=(dir,form,id,name)=>existsSync(join(dir,id,form.runs,name))
const codes=warnings=>warnings.map(w=>w.codigo)

test('the approval files have the exact text of each form',()=>{
  const batch=[{id:'wide',corrida:'r',sha256:{x:'1'},informe:{}}]
  assert.equal(approvalText(OLD,batch),JSON.stringify({salidas:[{id:'wide',corrida:'r',sha256:{x:'1'}}]},null,2))
  assert.equal(approvalText(ENGLISH,batch),JSON.stringify({outputs:[{id:'wide',run:'r',sha256:{x:'1'}}]},null,2))
  assert.deepEqual([OLD.approval,OLD.runs,...OLD.files],['aprobado.json','corridas','salida.mp4','linea.json','firmas.bin','mezcla.wav'])
  assert.deepEqual([ENGLISH.approval,ENGLISH.runs,...ENGLISH.files],['approved.json','runs','video.mp4','timeline.json','signatures.bin','mix.wav'])
})

for (const [name,form,other] of FORMS) test(name+' names: a folder with an approval of the other form',()=>{
  const dir=folder(), before={wide:run(dir,other,'wide'),tall:run(dir,other,'tall')}, left=run(dir,other,'wide')
  approval(dir,other,before)
  // A render that fails does not touch the approval nor its runs.
  const failed=run(dir,form,'wide',['senal.f32'])
  fail(dir,form,{wide:failed})
  assert.ok(existsSync(join(dir,other.approval)))
  for (const [id,r] of Object.entries(before)) assert.ok(has(dir,other,id,r))
  assert.ok(has(dir,form,'wide',failed))
  // One that goes well removes the approval, and keeps what it named.
  const now={wide:run(dir,form,'wide'),tall:run(dir,form,'tall')}
  assert.deepEqual(publish(dir,form,now),[])
  assert.ok(!existsSync(join(dir,other.approval)))
  for (const [id,r] of Object.entries(before)) assert.ok(has(dir,other,id,r))
  assert.ok(!has(dir,other,'wide',left))
  for (const [id,r] of Object.entries(now)) assert.ok(has(dir,form,id,r))
  // The next one deletes the runs that no approval names any more.
  const next={wide:run(dir,form,'wide'),tall:run(dir,form,'tall')}
  assert.deepEqual(publish(dir,form,next),[])
  for (const id of ['wide','tall']) {
    assert.deepEqual(readdirSync(join(dir,id,other.runs)),[])
    assert.ok(has(dir,form,id,next[id]))
  }
})

test('there and back: each form finds the other one and ends alone',()=>{
  const dir=folder()
  let last
  for (const [i,form] of [OLD,ENGLISH,OLD,ENGLISH,ENGLISH,OLD,OLD].entries()) {
    const r=run(dir,form,'wide')
    assert.deepEqual(publish(dir,form,{wide:r}),[],String(i))
    assert.deepEqual(readdirSync(dir).sort(),[form.approval,'wide'].sort())
    assert.ok(has(dir,form,'wide',r))
    if (last && last[0]!==form) assert.ok(has(dir,...[last[0],'wide',last[1]]),'the previous one waits')
    last=[form,r]
  }
})

test('only whole folders of the engine are deleted',t=>{
  for (const [,form,other] of FORMS) {
    const dir=folder(), R=randomUUID
    const keep=[run(dir,other,'wide',[...other.files,'notes.txt']),run(dir,other,'wide',other.files,'my-copy'),
      run(dir,other,'wide',other.files,R().toUpperCase())]
    const inside=run(dir,other,'wide')
    mkdirSync(join(dir,'wide',other.runs,inside,'folder'))
    writeFileSync(join(dir,'wide',other.runs,'loose.txt'),'x')
    writeFileSync(join(dir,'wide',other.runs,R()),'a file with the name of a run')
    // A link to a folder that is like a run.
    const outside=folder(), target=run(outside,other,'x'), link=R()
    symlinkSync(join(outside,'x',other.runs,target),join(dir,'wide',other.runs,link),'junction')
    const before=readdirSync(join(dir,'wide',other.runs)).sort()
    const goes=[run(dir,other,'wide'),run(dir,other,'wide',[]),run(dir,other,'wide',['senal.f32','mezcla.wav.part.wav','linea.part.json','timeline.part.json']),
      run(dir,other,'wide',['video.mp4','timeline.json','linea.json','firmas.bin','mix.wav']),run(dir,other,'wide',['salida.part.mp4','video.part.mp4'])]
    writeFileSync(join(dir,'notes.txt'),'x')
    assert.deepEqual(publish(dir,form,{wide:run(dir,form,'wide')}),[])
    assert.deepEqual(readdirSync(join(dir,'wide',other.runs)).sort(),before)
    for (const r of goes) assert.ok(!has(dir,other,'wide',r))
    for (const r of [...keep,inside]) assert.ok(has(dir,other,'wide',r))
    assert.deepEqual(readdirSync(join(outside,'x',other.runs,target)).sort(),[...other.files].sort())
    assert.ok(existsSync(join(dir,'notes.txt')))
    // The folder of the runs is itself a link.
    const linked=folder()
    mkdirSync(join(linked,'wide'))
    symlinkSync(join(outside,'x',other.runs),join(linked,'wide',other.runs),'junction')
    publish(linked,form,{wide:run(linked,form,'wide')})
    assert.ok(has(outside,other,'x',target))
  }
})

const BAD=form=>{
  const good=JSON.parse(approvalText(form,[{id:'wide',corrida:randomUUID(),sha256:sums(form)}])), list=good[form.outputs]
  const entry=change=>JSON.stringify({[form.outputs]:[{...list[0],...change}]})
  return ['','{','null','[]','{}','3',JSON.stringify({[form.outputs]:[]}),JSON.stringify({...good,note:1}),JSON.stringify({[form.outputs]:{}}),
    entry({extra:1}),entry({[form.run]:'x'}),entry({[form.run]:'../../other'}),entry({id:3}),entry({sha256:{}}),entry({sha256:{...sums(form),x:hash('x')}}),
    entry({sha256:{...sums(form),[form.files[0]]:'x'}}),JSON.stringify(good).slice(0,-3)]
}
test('an approval of the other form that is not as the engine writes it: it stays, and so do its runs',()=>{
  for (const [,form,other] of FORMS) for (const text of BAD(other)) {
    const dir=folder(), runs=[run(dir,other,'wide'),run(dir,other,'wide')]
    writeFileSync(join(dir,other.approval),text)
    const warnings=publish(dir,form,{wide:run(dir,form,'wide')})
    assert.equal(readFileSync(join(dir,other.approval),'utf8'),text)
    for (const r of runs) assert.ok(has(dir,other,'wide',r),text)
    // Who uses the old names sees nothing new.
    assert.deepEqual(codes(warnings),form===ENGLISH ? ['INDICADOR_ILEGIBLE'] : [])
    if (form===ENGLISH) assert.match(warnings[0].ingles,/Check aprobado\.json\./)
  }
})

test('an approval that is a folder stays, and the warning names it',()=>{
  for (const [,form,other] of FORMS) {
    const dir=folder(), before=run(dir,other,'wide')
    mkdirSync(join(dir,other.approval))
    publish(dir,form,{wide:run(dir,form,'wide')})
    assert.ok(statSync(join(dir,other.approval)).isDirectory() && has(dir,other,'wide',before))
  }
  assert.match(aviso('INDICADOR_ILEGIBLE',{ruta:'x',archivo:'aprobado.json',motivo:'EISDIR'}).ingles,/\(EISDIR\) .* Check aprobado\.json\.$/)
})

test('an approved.json that the engine did not write is not lost, and no run is deleted',()=>{
  for (const text of BAD(ENGLISH)) {
    const dir=folder(), before=run(dir,ENGLISH,'wide'), now=run(dir,ENGLISH,'wide')
    writeFileSync(join(dir,'approved.json'),text)
    assert.deepEqual(codes(fail(dir,ENGLISH,{wide:now})),['INDICADOR_ILEGIBLE'])
    assert.equal(readFileSync(join(dir,'approved.json'),'utf8'),text)
    const [warning,...rest]=publish(dir,ENGLISH,{wide:now})
    assert.deepEqual([warning.codigo,rest],['INDICADOR_ILEGIBLE',[]])
    const kept=readdirSync(dir).find(n=>n.startsWith('approved.json.kept-'))
    assert.equal(readFileSync(join(dir,kept),'utf8'),text)
    assert.ok(warning.ingles.includes('Check '+kept+'.'))
    assert.equal(JSON.parse(readFileSync(join(dir,'approved.json'))).outputs[0].run,now)
    assert.ok(has(dir,ENGLISH,'wide',before))
  }
  // Nor if the new one cannot be put in place.
  const dir=folder()
  writeFileSync(join(dir,'approved.json'),'mine')
  assert.throws(()=>approve(dir,ENGLISH,join(dir,'missing.tmp')),{code:'ENOENT'})
  assert.deepEqual(readdirSync(dir),['approved.json'])
  assert.equal(readFileSync(join(dir,'approved.json'),'utf8'),'mine')
})

test('without an approval, or with one whose run is missing, no run is deleted',()=>{
  for (const [,form,other] of FORMS) {
    const dir=folder(), runs=[[form,run(dir,form,'wide')],[other,run(dir,other,'wide')]], all=()=>runs.every(([f,r])=>has(dir,f,'wide',r))
    fail(dir,form,{wide:run(dir,form,'wide',[])})
    assert.ok(all())
    for (const f of [form,other]) {
      approval(dir,f,{wide:randomUUID()})
      const warnings=fail(dir,form,{wide:run(dir,form,'wide',[])})
      assert.deepEqual(codes(warnings),form===ENGLISH ? ['CORRIDA_AUSENTE'] : [])
      // The approval of another output says nothing of this one.
      approval(dir,f,{tall:run(dir,f,'tall')})
      fail(dir,form,{wide:run(dir,form,'wide',[])})
      assert.ok(all())
      rmSync(join(dir,f.approval))
    }
  }
})

for (const [name,form,other] of FORMS) test(name+' names: an approval of the other form with a missing run stays, with all its runs, after a good render',()=>{
  // The output with the missing run is in the render, or is not.
  for (const ids of [['wide','tall'],['wide']]) {
    const dir=folder(), good=run(dir,other,'wide'), extra=[['wide',run(dir,other,'wide')],['tall',run(dir,other,'tall')]], lost=randomUUID()
    approval(dir,other,{wide:good,tall:lost})
    const text=readFileSync(join(dir,other.approval),'utf8')
    let now
    for (let i=0;i<3;i++) {
      now=Object.fromEntries(ids.map(id=>[id,run(dir,form,id)]))
      assert.deepEqual(codes(publish(dir,form,now)),form===ENGLISH ? ['CORRIDA_AUSENTE'] : [])
      assert.deepEqual(JSON.parse(readFileSync(join(dir,form.approval)))[form.outputs].map(o=>o[form.run]),Object.values(now))
      assert.equal(readFileSync(join(dir,other.approval),'utf8'),text)
      for (const [id,r] of [['wide',good],...extra]) assert.ok(has(dir,other,id,r))
    }
    // Once it is back, the cleaning goes on.
    run(dir,other,'tall',other.files,lost)
    for (let i=0;i<2;i++) publish(dir,form,now)
    assert.ok(!existsSync(join(dir,other.approval)))
    for (const id of ids) assert.deepEqual(readdirSync(join(dir,id,other.runs)),[])
  }
})

test('the runs of an approval that was set aside stay while it is there, also after a cut',()=>{
  const cases=before=>{
    const good=JSON.parse(approvalText(ENGLISH,[{id:'wide',corrida:before,sha256:sums(ENGLISH)}]))
    return [[JSON.stringify({...good,note:1}),'named'],[JSON.stringify(good).slice(0,-3),'unreadable'],['{"mine":true}','none']]
  }
  for (const cut of [false,true]) for (const form of [ENGLISH,OLD]) for (const i of [0,1,2]) {
    const dir=folder(), before=run(dir,ENGLISH,'wide'), extra=run(dir,ENGLISH,'wide'), [text,kind]=cases(before)[i]
    writeFileSync(join(dir,'approved.json'),text)
    const first=run(dir,ENGLISH,'wide')
    if (cut) {
      // The temporal is written and the file set aside. The new approval does not get to its place.
      const r=spawnSync(process.execPath,['--input-type=module','-e',CUT,dir,'true',JSON.stringify([{id:'wide',corrida:first,sha256:sums(ENGLISH)}]),'2'],{encoding:'utf8',windowsHide:true})
      assert.equal(r.status,9,r.stderr)
      assert.ok(!existsSync(join(dir,'approved.json')))
    } else publish(dir,ENGLISH,{wide:first})
    const kept=readdirSync(dir).filter(n=>n.startsWith('approved.json.kept-'))
    assert.equal(kept.length,1)
    for (let n=0;n<3;n++) {
      const warnings=publish(dir,form,{wide:run(dir,form,'wide')})
      assert.equal(has(dir,ENGLISH,'wide',before),kind!=='none')
      assert.equal(has(dir,ENGLISH,'wide',extra),kind==='unreadable')
      assert.deepEqual(codes(warnings),form===ENGLISH && kind!=='none' ? ['INDICADOR_ILEGIBLE'] : [])
      for (const w of warnings) assert.match(w.ingles,/stay while it is there\. Check approved\.json\.kept-[\w-]+\. You can delete it/)
      assert.equal(readFileSync(join(dir,kept[0]),'utf8'),text)
    }
    rmSync(join(dir,kept[0]))
    for (let n=0;n<2;n++) assert.deepEqual(publish(dir,form,{wide:run(dir,form,'wide')}),[])
    assert.ok(!has(dir,ENGLISH,'wide',before) && !has(dir,ENGLISH,'wide',extra))
  }
})

test('English names: a render deletes the runs that no approval names, as always',()=>{
  const dir=folder(), first=run(dir,ENGLISH,'wide'), failed=run(dir,ENGLISH,'wide',['mix.wav','video.part.mp4'])
  publish(dir,ENGLISH,{wide:first})
  assert.ok(!has(dir,ENGLISH,'wide',failed))
  const again=run(dir,ENGLISH,'wide',['mix.wav'])
  assert.deepEqual(fail(dir,ENGLISH,{wide:again}),[])
  assert.ok(has(dir,ENGLISH,'wide',first) && has(dir,ENGLISH,'wide',again))
  const second=run(dir,ENGLISH,'wide')
  publish(dir,ENGLISH,{wide:second})
  assert.deepEqual(readdirSync(join(dir,'wide/runs')),[second])
})

test('a folder that never had the other form does not change',()=>{
  const dir=folder(), r=run(dir,OLD,'wide'), extra=run(dir,OLD,'wide')
  const look=()=>readdirSync(dir,{recursive:true}).sort().map(n=>n+' '+statSync(join(dir,n)).mtimeMs)
  approval(dir,OLD,{wide:r})
  writeFileSync(join(dir,'approved.json'),'{"mine":true}')
  const before=look()
  // What the old form cleans of its own is in trabajo.mjs.
  assert.deepEqual([...clean(dir,OLD,[{id:'wide',corrida:r}],true)],[])
  assert.deepEqual([...clean(dir,OLD,[{id:'wide',corrida:extra}],false)],[])
  assert.deepEqual(look(),before)
})

// The process ends, without time for anything else, just before each operation on the disk.
const CUT=`
  import fs from 'node:fs'
  import { syncBuiltinESMExports } from 'node:module'
  const [dir,english,outputs,left]=process.argv.slice(1)
  let n=+left
  for (const name of ['writeFileSync','renameSync','unlinkSync','rmdirSync','rmSync']) {
    const real=fs[name]
    fs[name]=(...args)=>{ if (n--===0) process.exit(9); return real(...args) }
  }
  syncBuiltinESMExports()
  const { approvalText,approve,clean,formOf }=await import('${new URL('../src/outputs.mjs',import.meta.url)}')
  const form=formOf(english==='true'), batch=JSON.parse(outputs), temporal=dir+'/'+crypto.randomUUID()+'.tmp'
  fs.writeFileSync(temporal,approvalText(form,batch))
  const kept=approve(dir,form,temporal)
  for (const w of clean(dir,form,batch,true,kept)) console.log(w.codigo)
`
for (const [name,form,other] of FORMS) test(name+' names: cut at any step, an approval names whole runs, and the next render ends the job',()=>{
  let steps=0
  for (let left=0;;left++) {
    const dir=folder(), before={wide:run(dir,other,'wide'),tall:run(dir,other,'tall')}
    approval(dir,other,before)
    for (const f of [form,other]) run(dir,f,'wide')
    const now={wide:run(dir,form,'wide'),tall:run(dir,form,'tall')}
    const batch=Object.entries(now).map(([id,corrida])=>({id,corrida,sha256:sums(form)}))
    const r=spawnSync(process.execPath,['--input-type=module','-e',CUT,dir,String(form===ENGLISH),JSON.stringify(batch),String(left)],{encoding:'utf8',windowsHide:true})
    assert.ok([0,9].includes(r.status),r.stderr)
    assert.equal(r.stdout,'')
    let named=0
    for (const f of [form,other]) {
      const path=join(dir,f.approval)
      if (!existsSync(path)) continue
      named++
      for (const o of JSON.parse(readFileSync(path))[f.outputs])
        assert.deepEqual(readdirSync(join(dir,o.id,f.runs,o[f.run])).sort(),[...f.files].sort(),'cut '+left)
    }
    assert.ok(named>0,'cut '+left)
    // The next render, and one more for the runs that the other approval named.
    for (let i=0;i<2;i++) {
      const next={wide:run(dir,form,'wide'),tall:run(dir,form,'tall')}
      assert.deepEqual(publish(dir,form,next),[])
      assert.ok(!existsSync(join(dir,other.approval)))
      for (const id of ['wide','tall']) assert.ok(has(dir,form,id,next[id]))
    }
    for (const id of ['wide','tall']) assert.deepEqual(readdirSync(join(dir,id,other.runs)),[])
    if (r.status===0) break
    steps++
  }
  // Writing, putting in place, four files and a folder of a run or two, and the other approval.
  assert.equal(steps,form===ENGLISH ? 13 : 8)
})

// A run as the verification leaves it.
const MADE={'salida.mp4':'picture','linea.json':JSON.stringify({...line,corrida:'r',hashAudio:'a',hashFirmas:'f'},null,2),
  'firmas.bin':'signatures','mezcla.wav':'sound'}
const SUMS=Object.fromEntries(Object.entries(MADE).map(([n,text])=>[n,hash(text)]))
function made(dir=folder(),files=MADE) {
  for (const [n,text] of Object.entries(files)) writeFileSync(join(dir,n),text)
  return dir
}
const content=dir=>Object.fromEntries(readdirSync(dir).sort().map(n=>[n,readFileSync(join(dir,n),'utf8')]))
const TIMELINE=JSON.stringify(toEnglish(JSON.parse(MADE['linea.json']),results(MODULOS,builtIn).timelines.items),null,2)
const RENAMED={'mix.wav':'sound','signatures.bin':'signatures','timeline.json':TIMELINE,'video.mp4':'picture'}

test('a verified run gets its English names, and the hashes are of the files that stay',async()=>{
  const dir=made(), sums=await renameRun(dir,SUMS,line)
  assert.deepEqual(content(dir),RENAMED)
  assert.deepEqual(sums,Object.fromEntries(Object.entries(RENAMED).map(([n,text])=>[n,hash(text)])))
  const timeline=JSON.parse(RENAMED['timeline.json'])
  assert.deepEqual([timeline.run,timeline.mixHash,timeline.signaturesHash,timeline.inputHash],['r','a','f',line.huella])
  // A file that is not the verified one is not approved.
  for (const [i,name] of OLD.files.entries()) {
    const other=made(folder(),{...MADE,[name]:MADE[name]+' '})
    await assert.rejects(renameRun(other,SUMS,line),e=>{
      assert.deepEqual([e.codigo,e.errores[0].archivo],['ARCHIVO_MODIFICADO',ENGLISH.files[i]])
      return true
    })
  }
})

// Each operation on the disk fails once, from the first to the last.
async function eachFailure(t,action) {
  const names=['writeFileSync','renameSync','unlinkSync']
  for (let left=0;;left++) {
    const reason=Object.assign(Error('no'),{code:'EBUSY'}), mocks=names.map(name=>{
      const real=fs[name]
      return t.mock.method(fs,name,(...args)=>{ if (n--===0) throw reason; return real(...args) })
    })
    let n=Infinity
    const arm=()=>{ n=left }, disarm=()=>{ n=Infinity }
    syncBuiltinESMExports()
    let more
    try { more=await action(arm,disarm,reason) }
    finally { for (const m of mocks) m.mock.restore(); syncBuiltinESMExports() }
    if (!more) return left
  }
}

test('a failure or a cut at any step of the switch: the approval before it stays whole, and the next render cleans',async t=>{
  for (const before of [OLD,ENGLISH]) {
    const steps=await eachFailure(t,async(arm,disarm,reason)=>{
      const dir=folder(), good=run(dir,before,'wide')
      approval(dir,before,{wide:good})
      const look=()=>[readFileSync(join(dir,before.approval),'utf8'),content(join(dir,'wide',before.runs,good))], was=look()
      const cut=randomUUID(), failed=randomUUID(), at=id=>join(dir,'wide/runs',id)
      for (const id of [cut,failed]) { mkdirSync(at(id),{recursive:true}); made(at(id)) }
      const attempt=async id=>{
        arm()
        try { await renameRun(at(id),SUMS,line) } catch(e) { assert.equal(e,reason); return true } finally { disarm() }
      }
      const broke=await attempt(cut)
      assert.equal(await attempt(failed),broke)
      // What failed has its English names at the end. What was cut stays as it was.
      if (broke) renameFailed(at(failed),line)
      assert.deepEqual(content(at(failed)),RENAMED)
      assert.deepEqual(look(),was)
      assert.deepEqual(fail(dir,ENGLISH,{wide:failed}),[])
      assert.ok(!existsSync(at(cut)) && existsSync(at(failed)))
      assert.deepEqual(look(),was)
      const next=run(dir,ENGLISH,'wide')
      assert.deepEqual(publish(dir,ENGLISH,{wide:next}),[])
      assert.ok(!existsSync(at(failed)) && existsSync(at(next)))
      return broke
    })
    // The timeline is written, put in place and the old one removed. Then, the other three.
    assert.equal(steps,6)
  }
})

const english={version:1,fps:30,total:0,outputs:[{id:'uno',format:'horizontal',margins:[{name:'general',top:54,right:96,bottom:54,left:96}]}],
  scenes:[{id:'inicio',anim:'card',duration:96000,params:{label:'01',text:'Una nube'},voice:[{take:'cielo',phrase:'Nube'}]}]}
const words={cielo:[{word:'Nube',start:16000,end:48000}]}

test('a render that does not pass the check: its files have the names of its form, and the approval stays',async t=>{
  for (const [,form,other] of FORMS) for (const before of [form,other]) {
    const dir=folder(), good=run(dir,before,'horizontal')
    approval(dir,before,{horizontal:good})
    const was=readFileSync(join(dir,before.approval),'utf8'), data=leer('tests/guion')
    data.salidas=data.salidas.filter(s=>s.id==='horizontal')
    const broken=(l,d)=>{
      made(d,{...MADE,'linea.json':JSON.stringify(l),'senal.f32':'x','salida.part.mp4':'not a video'})
      rmSync(join(d,'salida.mp4'))
    }
    const e=await trabajo(dir,data,broken,{candado:join(dir,'render.lock'),english:form===ENGLISH}).then(()=>assert.fail(),x=>x)
    assert.ok(e.errores,String(e))
    const [failed]=readdirSync(join(dir,'horizontal',form.runs)).filter(n=>n!==good)
    assert.deepEqual(readdirSync(join(dir,'horizontal',form.runs,failed)).sort(),
      [form===ENGLISH ? 'video.part.mp4' : 'salida.part.mp4',...form.files.slice(1)].sort())
    // What FFmpeg says of the file names the one that is there.
    if (e.detalle) for (const [path] of e.detalle.matchAll(/\S*\.part\.mp4/g)) assert.ok(existsSync(path),path)
    assert.equal(readFileSync(join(dir,before.approval),'utf8'),was)
    assert.ok(has(dir,before,'horizontal',good))
    assert.ok(!existsSync(join(dir,'render.lock')))
  }
})

test('the lock is the same for both forms',async()=>{
  const dir=folder(), free=tomar(join(dir,'render.lock'),()=>{})
  try {
    await assert.rejects(engine.renderizar(escenas,{palabras,trabajo:dir}),{codigo:'CANDADO_OCUPADO'})
    await assert.rejects(render(english,{words,outDir:dir}),{code:'LOCK_BUSY'})
    assert.deepEqual(readdirSync(dir),['render.lock'])
  } finally { free() }
})
