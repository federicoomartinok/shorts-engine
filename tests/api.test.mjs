// The English entry, shorts-engine/api: the same engine as src/index.mjs with other names. Every name that
// comes in or out is in the lists of src/english.mjs, and a new one without its English name fails here.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { setPriority,tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import * as api from 'shorts-engine/api'
import * as engine from 'shorts-engine'
import { catalogo } from '../src/errores.mjs'
import { CODES,ERROR_DATA,OPTIONS,STAGES,WARNING,results,tables } from '../src/english.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { escenas,palabras,temporal } from './paquete.mjs'
import { minimo } from './minimo.mjs'
import { voz,wav } from './voces.mjs'

setPriority(10)
const {check,render,checkTools}=api
const dir=mkdtempSync(join(tmpdir(),'api-'))
test.after(()=>rmSync(dir,{recursive:true,force:true}))

const canvas=createCanvas(2400,2400), ctx=canvas.getContext('2d')
ctx.fillStyle='#345'
ctx.fillRect(0,0,2400,2400)
const photo=join(dir,'photo.png'), moving=join(dir,'moving.mp4'), squeezed=join(dir,'squeezed.mp4'), music=join(dir,'music.wav')
writeFileSync(photo,canvas.encodeSync('png'))
wav(music,voz('one two three four five six seven eight').audio)
const ffmpeg=(...args)=>execFileSync('ffmpeg',['-v','error','-y',...args],{windowsHide:true})
ffmpeg('-f','lavfi','-i','testsrc2=s=1920x1080:r=30:d=3','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p',moving)
// Pixels that are not square, and a second without frames.
ffmpeg('-f','lavfi','-i','testsrc2=s=1440x1080:r=30:d=3','-vf',"setsar=4/3,select='not(between(t,1,2))'",'-fps_mode','passthrough',
  '-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p',squeezed)

// A short script in English, with no files.
const outputs=[{id:'wide',format:'horizontal',margins:[{name:'n',top:60,right:100,bottom:50,left:90}]}]
const words={a:[{word:'one',start:4800,end:19200},{word:'two',start:19200,end:38400}]}
const scene=more=>({id:'s',anim:'card',duration:48000,voice:[{take:'a',phrase:'one two'}],params:{text:'Title'},...more})
const script=(more,rest)=>({version:1,fps:24,total:0,language:'en',outputs,scenes:[scene(more)],...rest})

const failure=async promise=>{
  try { await promise }
  catch(e) { return e }
  assert.fail('it did not fail')
}
// The same call through each entry.
const both=async(input,options,old)=>[await failure(check(input,options)),await failure(engine.chequear(input,old))]

test('the two entries of the package',()=>{
  assert.deepEqual(Object.keys(api),['VERSION','check','checkTools','render'])
  assert.deepEqual(Object.keys(engine),['VERSION','chequear','entorno','renderizar'])
  assert.equal(api.VERSION,engine.VERSION)
})

test('every name maps once in each direction',()=>{
  assert.ok(tables.length>20)
  for (const rows of tables) for (const side of [0,1]) {
    const names=rows.map(r=>r[side])
    assert.deepEqual(names.filter((n,i)=>names.indexOf(n)!==i),[])
  }
})

test('every code has its English name',()=>{
  assert.deepEqual(Object.values(CODES.values).sort(),Object.keys(catalogo).sort())
})

// The code of the engine without comments, by file.
const sources=Object.fromEntries(readdirSync(new URL('../src/',import.meta.url)).filter(f=>f.endsWith('.mjs') && !['english.mjs','api.mjs','demo.mjs'].includes(f))
  .map(f=>[f,readFileSync(new URL('../src/'+f,import.meta.url),'utf8').replace(/^\s*\/\/.*$/gm,'')]))

test('every stage has its English name',()=>{
  const found=new Set()
  for (const [file,code] of Object.entries(sources))
    for (const m of code.matchAll(/\b(?:etapa:\s*|(?:proceso|etapaAudio)\(\s*|medir\((?='[^']{2}))'([^']+)'/g)) if (file!=='comando.mjs') found.add(m[1])
  assert.ok(found.has('loudnorm') && found.has('chequeo') && found.has('firmas'))
  assert.deepEqual([...found].sort(),Object.values(STAGES.values).sort())
})

test('every value in the data of an error has its English name',()=>{
  const end=(s,i)=>{
    for (let depth=0;i<s.length;i++) {
      if ('({['.includes(s[i])) depth++
      else if (')}]'.includes(s[i]) && !--depth) return i+1
    }
    return s.length
  }
  // The fields of an object, not those of the ones inside it.
  const fields=s=>{
    const found=[]
    let depth=0, part=''
    for (const c of s.slice(1,-1)+',') {
      if ('({['.includes(c)) depth++
      if (')}]'.includes(c)) depth--
      if (c!==',' || depth) { part+=c; continue }
      const name=/^\s*(\w+)\s*(?::|$)/.exec(part)?.[1]
      if (name) found.push(name)
      part=''
    }
    return found
  }
  const known=new Set([...Object.values(ERROR_DATA.names),...Object.values(ERROR_DATA.inside.remedios.names)]), unknown=new Set()
  // Objects with the same look that are not the data of an error.
  const OTHER=['frase','sha256','omitir','pausa','destacado','tramo']
  let total=0
  for (const [file,text] of Object.entries(sources)) {
    const code=text.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g,"''"), parts=[]
    // What is given to the functions that make errors, and the objects they take their data from.
    for (const m of code.matchAll(/\b(?:error|diagnostico|aviso|errorTexto|fallo|exigir|falloHijo)\(|\[''(?=,\{)|\b(?:datos|info|pista|donde)=(?=\{)/g)) {
      const i=m.index+m[0].search(/[([]|$/)
      parts.push(code.slice(i,end(code,i)))
    }
    for (const m of code.matchAll(/\binfo\.(\w+)=/g)) parts.push('{'+m[1]+'}')
    for (const m of code.matchAll(/\{/g)) {
      const literal=code.slice(m.index,end(code,m.index))
      if (/^\{[^{}();]*\b(?:campo|letras|remedios|toma)\b/.test(literal) && !/;|=>|const/.test(literal)) parts.push(literal)
    }
    for (const part of parts) for (const m of part.matchAll(/\{/g)) for (const name of fields(part.slice(m.index,end(part,m.index)))) {
      total++
      if (!known.has(name) && !OTHER.includes(name)) unknown.add(file+' '+name)
    }
  }
  assert.ok(total>300,total)
  assert.deepEqual([...unknown],[])
})

// Goes over a result of the engine with the lists, and gives what they do not have.
const SAME=new Set(['id','anim','clip','x','y','normal'])
function compare(value,shape,path,missing,seen) {
  if (typeof shape==='function') shape=shape(value)
  if (value===null || value===undefined || shape?.convert) return
  if (shape?.values) {
    if (typeof value==='string' && !SAME.has(value) && !Object.values(shape.values).includes(value)) missing.add(path+'='+value)
    return
  }
  if (typeof value!=='object') return
  if (Array.isArray(value)) {
    if (value.every(v=>typeof v!=='object' || v===null)) return
    if (!shape?.items) missing.add(path)
    else for (const v of value) compare(v,shape.items,path,missing,seen)
    return
  }
  if (!shape) {
    if (!Object.keys(value).every(k=>SAME.has(k))) missing.add(path)
    return
  }
  for (const [key,v] of Object.entries(value)) {
    const inner=shape.each ?? (Object.hasOwn(shape.inside??{},key) ? shape.inside[key] : undefined)
    if (!shape.each) {
      if (key!==shape.without && !SAME.has(key) && !Object.values(shape.names).includes(key)) missing.add(path+'/'+key)
      seen.add(path+'/'+key)
    }
    compare(v,inner,path+'/'+(shape.each ? '*' : key),missing,seen)
  }
}
const builtIn=()=>true

// Each kind of scene, with every field of a result.
const LONG='one two three four five six seven eight'
const long=voz(LONG), take=name=>({take:name,phrase:LONG})
const FULL={version:1,fps:30,total:1,language:'en',
  style:{size:'large',position:'bottom',title:{duration:1},entrance:'soft',highlight:true,colors:{text:'#FFFFFF',outline:'#0E0F13',highlight:'#FFD166',background:'#101010'}},
  audio:{music:{volume:-20,pauseBoost:3,start:.1,fadeIn:.2}},
  outputs,
  scenes:[
    {id:'card',anim:'card',voice:[take('a')],params:{label:'01',text:'A card',highlight:'card'},captions:{maxWords:3,maxLines:2,pause:4800,highlight:['two']},verdict:{value:'TRUE',at:1}},
    {id:'image',anim:'image',voice:[take('b')],params:{title:'An image',credit:'Me',position:'top',shots:[
      {image:'photo',mode:'fill',focus:{x:.5,y:.5},motion:{type:'zoom-in',speed:4}},
      {clip:'moving',mode:'fill',start:.5,speed:1,transition:'punch',atEnd:'freeze'},{clip:'squeezed',atEnd:'freeze'}]}},
    {id:'fact',anim:'fact',voice:[take('c')],params:{image:'photo',mode:'fit',label:'L',value:7,detail:'D',countUp:true,spoken:'seven',at:0}},
    {id:'closing',anim:'closing',voice:[],duration:96000,params:{image:'photo',question:'Why?',options:['a','b'],hint:'H',at:0}}
  ]}
const FILES={words:Object.fromEntries(['a','b','c'].map(k=>[k,long.palabras.map(({palabra,inicio,fin})=>({word:palabra,start:inicio,end:fin}))])),
  images:{photo},clips:{moving,squeezed},music}
const OLD_FILES={palabras:FILES.words,imagenes:FILES.images,clips:FILES.clips,musica:music}

test('every field of a check has its English name',async()=>{
  const missing=new Set(), seen=new Set(), {timelines}=results(MODULOS,builtIn)
  const look=lines=>{
    compare(lines,timelines,'check',missing,seen)
    for (const l of lines) compare(l.composicion,timelines.items.inside.composicion,'layout',missing,seen)
  }
  const warnings=[]
  look(await engine.chequear(FULL,{...OLD_FILES,alAvisar:a=>warnings.push(a)}))
  look(await engine.chequear(script({captions:{blocks:[{text:'one two',start:4800,end:38400}]}},{style:{font:'assets/archivo/ArchivoSemiCondensed-Black.ttf'}}),{palabras:words}))
  compare(warnings,{items:WARNING},'warning',missing,seen)
  // The scripts of the corpus that need no files.
  const corpus=new URL('./corpus/',import.meta.url)
  for (const name of readdirSync(corpus)) {
    const read=file=>{ try { return JSON.parse(readFileSync(new URL(name+'/'+file,corpus))) } catch {} }
    const input=read('escenas.json')
    if (!input || read('material.json')) continue
    try { look(await engine.chequear(input,{palabras:read('palabras.json')})) }
    catch(e) { compare(e.errores,{items:{...ERROR_DATA,names:{...ERROR_DATA.names,c:'codigo',m:'mensaje',i:'ingles'}}},'error',missing,seen) }
  }
  assert.deepEqual([...missing],[])
  // So that the lists are really compared. Only a render gives the rest, and no layout warning has a phrase number.
  const all=[]
  const list=(shape,path,value)=>{
    if (!shape || typeof shape==='function' || shape.values || shape.convert) return
    if (shape.items || shape.each) return list(shape.items??shape.each,path+(shape.each ? '/*' : ''))
    for (const name of Object.values(shape.names??{})) { all.push(path+'/'+name); list(shape.inside?.[name],path+'/'+name) }
  }
  list(timelines.items,'check')
  list(timelines.items.inside.composicion,'layout')
  const never=all.filter(p=>!seen.has(p) && !p.startsWith('check/composicion'))
  assert.deepEqual(never,['check/corrida','check/hashAudio','check/hashFirmas','layout/avisos/numero','layout/etapas',
    'layout/etapas/nombre','layout/etapas/ms'])
})

// The options of the full script: each with its two names.
const PAIRS=Object.entries(OPTIONS).filter(([english,spanish])=>english!==spanish)

test('the English options do the same as the old ones, alone or together',async()=>{
  const events=[], warnings=[]
  const old=await engine.chequear(FULL,{...OLD_FILES,modulos:MODULOS,plazo:60000,alAvanzar:e=>events.push(e),alAvisar:a=>warnings.push(a)})
  const stages=[], notes=[]
  const given={...FILES,modules:MODULOS,timeout:60000,onProgress:e=>stages.push(e),onWarning:w=>notes.push(w)}
  const lines=await check(FULL,given)
  assert.deepEqual(stages.map(e=>e.stage),events.map(e=>Object.entries(STAGES.values).find(([,v])=>v===e.etapa)[0]))
  assert.ok(stages.some(e=>e.stage==='check' && e.id==='wide'))
  for (const e of stages) assert.ok(Object.keys(e).every(k=>['stage','id','pid','type','peak'].includes(k)),JSON.stringify(e))
  assert.ok(notes.length)
  assert.deepEqual(notes.map(w=>[CODES.values[w.code],w.message]),warnings.map(a=>[a.codigo,a.ingles]))
  for (const w of notes) assert.ok(Object.keys(w).every(k=>['code','message','phraseNumber'].includes(k)))

  assert.deepEqual(lines.map(l=>l.inputHash),old.map(l=>l.huella))
  const [l]=lines, [o]=old
  assert.deepEqual([l.output,l.format,l.frames,l.safeArea,l.language],[o.salida,o.formato,o.cuadros,o.zona,o.idioma])
  assert.deepEqual(l.scenes.map(s=>s.anim),['card','image','fact','closing'])
  assert.deepEqual(l.events,[{scene:'card',value:'TRUE',frame:o.eventos[0].cuadro}])
  const shots=l.scenes[1].params.shots
  assert.deepEqual([shots[0].mode,shots[0].motion,shots[1].transition,shots[1].atEnd],['fill',{type:'zoom-in',speed:4},'punch','freeze'])
  assert.equal(l.style.title.duration,1)
  assert.deepEqual(l.scenes[0].captions.map(c=>c.text),o.escenas[0].subtitulos.map(c=>c.texto))
  assert.ok(!Object.keys(l).includes('layout'))
  assert.deepEqual(l.layout.scenes[2].texts.map(t=>t.kind).filter((k,i,a)=>a.indexOf(k)===i).sort(),['caption','detail','label','number','score'])
  assert.deepEqual(l.layout.scenes[1].images.map(i=>[i.name,i.type]),[['photo','image'],['moving','clip'],['squeezed','clip']])
  assert.deepEqual(l.layout.scenes.flatMap(s=>s.texts.map(t=>t.box.width)),o.composicion.escenas.flatMap(s=>s.textos.map(t=>t.caja.ancho)))
  assert.deepEqual(l.warnings,l.layout.warnings.map(w=>w.message))
  assert.ok(l.warnings.length)
  assert.deepEqual(l.warnings,o.composicion.avisos.map(a=>a.ingles))
})

test('an option with its old name is not ignored',async()=>{
  // Each of them alone stops the call, so it was read.
  for (const [english,spanish,value,code] of [['words','palabras',{a:3},'TYPE_INVALID'],['voices','voces',{a:3},'TYPE_INVALID'],
    ['recording','grabacion',3,'TYPE_INVALID'],['images','imagenes',{p:3},'TYPE_INVALID'],['clips','clips',{p:3},'TYPE_INVALID'],
    ['music','musica',3,'TYPE_INVALID'],['modules','modulos',{minimo},'VALUE_INVALID'],['timeout','plazo',0,'TIMEOUT_INVALID']]) {
    const call=name=>code==='TIMEOUT_INVALID' ? checkTools({[name]:value}) : check(script(),{...(english!=='words' && {words}),[name]:value})
    for (const name of [english,spanish]) {
      const e=await failure(call(name))
      assert.equal(e.code,code,name+' '+e.message)
      // The error names the option as it was written.
      if (code==='TYPE_INVALID') assert.ok(e.errors.some(d=>d.field.split('/')[0]===name),name+' '+e.message)
    }
  }
  for (const name of ['onProgress','alAvanzar']) {
    const stages=[]
    await check(script(),{words,[name]:e=>stages.push(e)})
    assert.deepEqual(stages,[{stage:'check',id:'wide'}])
  }
  for (const name of ['outDir','trabajo']) {
    const e=await failure(render(script(),{words,[name]:' '}))
    assert.equal(e.message,`Field ${name} — The output folder is missing. Set ${name} to a folder path.`)
    assert.equal(e.errors[0].field,name)
  }
  assert.equal((await failure(render(script(),{words}))).errors[0].field,'outDir')
})

test('an option with both names: the same value is accepted, two values are an error',async()=>{
  const report=()=>{}, [line]=await check(script(),{words,palabras:structuredClone(words),onProgress:report,alAvanzar:report})
  assert.equal(line.frames,24)
  for (const [english,spanish] of PAIRS) {
    const e=await failure(check(script(),{[english]:'x',[spanish]:'y'}))
    assert.equal(e.code,'NAME_CONFLICT')
    assert.equal(e.message,`Field ${spanish} — ${spanish} and ${english} are two names for the same setting and have different values. Keep only one.`)
    assert.deepEqual(e.errors,[{code:'NAME_CONFLICT',message:e.message,field:spanish,name:spanish,other:english}])
  }
  const all=await failure(checkTools({timeout:1,plazo:2,onProgress(){},alAvanzar(){}}))
  assert.deepEqual(all.errors.map(d=>d.name),['plazo','alAvanzar'])
  // Undefined is the same as not given.
  await check(script(),{words,palabras:undefined,voices:undefined,voces:undefined})
})

test('errors: the code, the texts and the places are in English and as they were written',async()=>{
  const input=script({anim:'image',params:{image:'photo',mode:'x',motion:{nope:1}}})
  const [e,old]=await both(input,{words,images:{photo}},{palabras:words,imagenes:{photo}})
  assert.ok(e instanceof Error)
  assert.equal(e.message,old.ingles)
  assert.deepEqual(Object.keys(e).sort(),['code','errors'])
  assert.deepEqual(e.errors,[
    {code:'VALUE_INVALID',message:'Scene s, Field scenes/0/params/mode — This value is not supported. Choose from fit, fill.',
      field:'scenes/0/params/mode',scene:'s',allowedValues:['fit','fill'],options:'fit, fill'},
    {code:'FIELD_UNKNOWN',message:'Scene s, Field scenes/0/params/motion/nope — This field is not supported. Remove it or correct its spelling.',
      field:'scenes/0/params/motion/nope',scene:'s',additionalProperty:'nope'},
    {code:'FIELD_MISSING',message:'Scene s, Field scenes/0/params/motion/type — A required field is missing. Add it to the input.',
      field:'scenes/0/params/motion/type',scene:'s',missingProperty:'type'}
  ].sort((a,b)=>e.errors.findIndex(d=>d.field===a.field)-e.errors.findIndex(d=>d.field===b.field)))

  // A name written in Spanish is shown that way, and a missing one in English.
  const mixed=script()
  mixed.escenas=mixed.scenes.map(({params,...s})=>({...s,parametros:{rotulo:3}}))
  delete mixed.scenes
  const m=await failure(check(mixed,{palabras:words}))
  assert.deepEqual(m.errors.map(d=>d.field).sort(),['escenas/0/parametros/rotulo','escenas/0/parametros/text'])
  const spanish=await failure(check({...escenas,escenas:[{...escenas.escenas[0],parametros:{rotulo:'01'}}]},{palabras}))
  assert.deepEqual(spanish.errors.map(d=>d.field),['escenas/0/parametros/text'])

  const word='w'.repeat(90), caption=await failure(check(script({voice:[{take:'a',phrase:word}],captions:{blocks:[{text:word,start:4800,end:38400}]}}),
    {words:{a:[{word,start:4800,end:38400}]}}))
  assert.equal(caption.errors[0].field,'captions.blocks[0].text')
  assert.match(caption.message,/Field captions\.blocks\[0\]\.text, Text ID caption-0,/)
  const anchor=await failure(check(script({verdict:{value:'?',at:'@nope'}}),{words}))
  assert.deepEqual([anchor.code,anchor.errors[0].field,anchor.errors[0].anchor],['ANCHOR_NOT_FOUND','verdict.at','@nope'])
  const range=await failure(check(script({},{audio:{music:{volume:5}}}),{words,music}))
  assert.deepEqual(range.errors,[{code:'VALUE_OUT_OF_RANGE',message:range.message,field:'audio/music/volume',comparison:'<=',limit:0,allowed:'at most 0'}])
  const wide=await failure(check(script({params:{text:'much too long for one card '.repeat(9)}}),{words}))
  assert.equal(wide.errors[0].id,'text')
  assert.match(wide.message,/Field params\.text, Text ID text,/)
  const sources=await failure(check(script(),{recording:'a',voces:{}}))
  assert.equal(sources.errors[0].files,'recording, voces')
  assert.match(sources.message,/recording, voces\.$/)
})

test('the names chosen by the person are never translated',async()=>{
  // All of them look like a Spanish field, value or option.
  const names={voz:words.a,palabra:words.a}
  const input={...script(),outputs:[{...outputs[0],id:'salida'}],scenes:[
    scene({id:'titulo',voice:[{take:'voz',phrase:'one two'}],params:{text:'parametros'}}),
    scene({id:'escena',anim:'image',voice:[{take:'palabra',phrase:'one two'}],params:{image:'imagen',mode:'fit'}})]}
  const [line]=await check(input,{words:names,images:{imagen:photo}})
  assert.equal(line.output,'salida')
  assert.deepEqual(line.scenes.map(s=>[s.id,s.voice[0].take]),[['titulo','voz'],['escena','palabra']])
  assert.equal(line.scenes[0].params.text,'parametros')
  assert.equal(line.scenes[1].params.image,'imagen')
  assert.deepEqual(Object.keys(line.images),['imagen'])
  assert.deepEqual(line.layout.scenes.map(s=>s.id),['titulo','escena'])
  assert.equal(line.layout.scenes[1].images[0].name,'imagen')
  const e=await failure(check(input,{words:{...names,voz:[{word:'one',inicio:1,end:'x'}]},images:{imagen:3}}))
  assert.deepEqual(e.errors.map(d=>d.field).sort(),['images/imagen','words/voz/0/end'])
  const take=await failure(check(input,{words:{voz:words.a},images:{imagen:photo}}))
  assert.deepEqual([take.code,take.errors[0].scene,take.errors[0].take],['TAKE_UNKNOWN','escena','palabra'])
  const absent=await failure(check(input,{words:names,images:{}}))
  assert.deepEqual([absent.code,absent.errors[0].image],['IMAGE_MISSING','imagen'])
  // The slash of a name comes as in the other entry.
  const [slash,old]=await both(script(),{words,clips:{'titulo/voz':3}},{palabras:words,clips:{'titulo/voz':3}})
  assert.equal(slash.errors[0].field,old.errores[0].campo)
})

test('an own animation keeps its contract: its parameters, times and text ids are not renamed',async()=>{
  const own={...MODULOS,minimo}, input=script({anim:'minimo',params:{texto:'Own',desde:0,hasta:.5,sale:'fin'}})
  const [line]=await check(input,{words,modules:own}), [old]=await engine.chequear(input,{palabras:words,modulos:own})
  const [s]=line.scenes, [o]=old.escenas
  assert.equal(s.anim,'minimo')
  assert.deepEqual(s.params,o.parametros)
  assert.equal(s.params.texto,'Own')
  assert.deepEqual(s.times,o.tiempos)
  assert.equal(line.layout.scenes[0].texts[0].id,'texto')
  assert.equal(line.inputHash,old.huella)
  const e=await failure(check(script({anim:'minimo',params:{text:'Own'}}),{words,modules:own}))
  assert.deepEqual(e.errors.map(d=>d.field).sort(),['scenes/0/params/text','scenes/0/params/texto'])
  const wide=await failure(check(script({anim:'minimo',params:{texto:'Too wide '.repeat(20),desde:0,sale:'fin'}}),{words,modules:own}))
  assert.deepEqual([wide.code,wide.errors[0].id],['TEXT_OUTSIDE_SAFE_AREA','texto'])
})

test('the input is copied before the promise comes back',async()=>{
  const input=script(), times=structuredClone(words)
  const promise=check(input,{words:times})
  input.scenes[0].params.text='Changed'
  times.a[0].start=9600
  const [line]=await promise
  assert.equal(line.scenes[0].params.text,'Title')
  assert.equal(line.scenes[0].voice[0].words[0].startSample,4800)
  for (const [name,call] of [['script',()=>check({a(){}},{words})],['words',()=>render(script(),{outDir:'build',words:{a(){}}})]]) {
    const e=await failure(call())
    assert.equal(e.message,'Could not copy '+name+'. Use plain JSON data without functions.')
    assert.deepEqual([e.code,e.errors[0].field,e.cause.name],['INPUT_NOT_COPYABLE',name,'DataCloneError'])
  }
})

test('cancel, callbacks that throw and failures of the system behave as in the other entry',async t=>{
  const reason=Object.freeze(Error('stop'))
  for (const call of [o=>check(script(),{words,...o}),o=>render(script(),{words,outDir:dir,...o}),checkTools]) {
    const e=await failure(call({signal:AbortSignal.abort(reason)}))
    assert.deepEqual([e.name,e.code,e.cause,e.message],['AbortError','CANCELED',reason,'The operation was canceled. Start again when ready.'])
  }
  const late=new AbortController()
  const canceled=await failure(check(script(),{words,signal:late.signal,onProgress(){ late.abort(reason) }}))
  assert.deepEqual([canceled.name,canceled.cause],['AbortError',reason])

  // What a callback throws comes out as it is, also an error of either entry.
  const ofEngine=await failure(engine.chequear(script(),{})), ofApi=await failure(check(script(),{}))
  for (const thrown of [reason,ofEngine,ofApi,undefined,5]) {
    let e='nothing'
    try { await check(script(),{words,async onProgress(){ throw thrown }}) } catch(x) { e=x }
    assert.equal(e,thrown)
  }
  // A call made by a callback has its own names.
  let inner, text, folder
  await check(script(),{words,async onProgress(){
    inner=await failure(check(script({params:{}}),{words}))
    text=(await failure(engine.chequear(script(),{palabras:{}}))).ingles
    folder=(await failure(engine.renderizar(script()))).ingles
  }})
  assert.equal(inner.errors[0].field,'scenes/0/params/text')
  assert.equal(text,(await failure(engine.chequear(script(),{palabras:{}}))).ingles)
  assert.equal(folder,(await failure(engine.renderizar(script()))).ingles)
  assert.match(folder,/trabajo/)

  const missing=await failure(checkTools({ffmpeg:'no-such-program'}))
  assert.deepEqual([missing.code,missing.errors[0].program,missing.errors[0].stage],['PROGRAM_MISSING','no-such-program','tools ffmpeg'])
  assert.ok('pid' in missing && 'detail' in missing)
  const slow=await failure(checkTools({timeout:1}))
  assert.deepEqual([slow.code,slow.errors[0].ms],['TIMED_OUT',1])

  for (const code of ['ENOSPC','EACCES']) {
    const cause=Object.assign(Error('disk'),{code}), spy=t.mock.method(fs,'mkdirSync',()=>{ throw cause })
    syncBuiltinESMExports()
    try {
      const e=await failure(render(script(),{words,outDir:join(dir,'none')}))
      assert.deepEqual([e.code,e.errors.length,e.cause,e.cause.code],['UNEXPECTED',1,cause,code])
    } finally {
      spy.mock.restore()
      syncBuiltinESMExports()
    }
  }
  assert.equal((await failure(check(script(),null))).code,'UNEXPECTED')
  const getter=await failure(check({get version(){ throw reason }}))
  assert.deepEqual([getter.code,getter.cause],['UNEXPECTED',reason])
})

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
