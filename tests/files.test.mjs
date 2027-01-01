// The command with script.json and the other English files, and the environment variables. Nothing here
// renders: that is in files-render.test.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync,mkdirSync,mkdtempSync,readdirSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority,tmpdir } from 'node:os'
import { dirname,join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCanvas } from '@napi-rs/canvas'
import { settings } from '../src/files.mjs'
import { voz,wav } from './voces.mjs'

setPriority(10)
const source=name=>fileURLToPath(new URL('../src/'+name,import.meta.url))
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^(MOTOR|SHORTS_ENGINE)_/.test(k)))
const base=mkdtempSync(join(tmpdir(),'files-'))
test.after(()=>rmSync(base,{recursive:true,force:true}))
const recording=join(base,'one two.wav'), song=join(base,'song.wav'), photo=join(base,'photo.png')
wav(recording,voz('one two').audio)
wav(song,voz('one two three four five six seven eight').audio)
const canvas=createCanvas(2000,2000)
canvas.getContext('2d').fillRect(0,0,2000,2000)
writeFileSync(photo,canvas.encodeSync('png'))

const OLD={version:1,fps:24,total:0,idioma:'en',salidas:[{id:'wide',formato:'horizontal',zonas:[
  {nombre:'n',arriba:60,derecha:100,abajo:50,izquierda:90}]}],
  escenas:[{id:'s',anim:'tarjeta',voz:[{toma:'a',frase:'one two'}],parametros:{texto:'Title'}}]}
const NEW={version:1,fps:24,total:0,language:'en',outputs:[{id:'wide',format:'horizontal',margins:[
  {name:'n',top:60,right:100,bottom:50,left:90}]}],
  scenes:[{id:'s',anim:'card',voice:[{take:'a',phrase:'one two'}],params:{text:'Title'}}]}
const OLD_WORDS={a:[{palabra:'one',inicio:4800,fin:19200},{palabra:'two',inicio:19200,fin:38400}]}
const NEW_WORDS={a:[{word:'one',start:4800,end:19200},{word:'two',start:19200,end:38400}]}
const withScene=(script,change)=>{
  const s=structuredClone(script)
  Object.assign((s.escenas??s.scenes)[0],change)
  return s
}
const IMAGE=withScene(NEW,{anim:'image',params:{image:'photo'}}), OLD_IMAGE=withScene(OLD,{anim:'imagen',parametros:{imagen:'photo'}})
const WITH_MUSIC={...NEW,audio:{music:{volume:-20}}}

// A project with these files: an object is written as JSON, and a path is copied.
let n=0
function project(files) {
  const folder=join(base,'project '+ ++n)
  mkdirSync(folder)
  for (const [name,value] of Object.entries(files)) {
    const path=join(folder,name)
    if (name.endsWith('/')) { mkdirSync(path,{recursive:true}); continue }
    mkdirSync(dirname(path),{recursive:true})
    if ([recording,song,photo].includes(value)) copyFileSync(value,path)
    else writeFileSync(path,typeof value==='string' ? value : JSON.stringify(value))
  }
  return folder
}
const run=(args,vars)=>{
  const r=spawnSync(process.execPath,[source('comando.mjs'),...args],{encoding:'utf8',windowsHide:true,timeout:60000,cwd:base,env:{...env,...vars}})
  assert.ifError(r.error)
  return [r.status,r.stdout,r.stderr.replace(/^Warning VERSION_(?:NO_PROBADA|NOT_TESTED): .*\n/gm,'')]
}
const passes=(files,warnings='')=>{
  const [status,stdout,stderr]=run(['check',project(files)])
  assert.deepEqual([status,stdout],[0,'Check passed.\n'],stderr)
  assert.equal(stderr.replace(/^(?:reading recordings|wide: checking)\n/gm,''),warnings)
}
const fails=(files,expected)=>{
  const folder=project(files), [status,stdout,stderr]=run(['check',folder])
  assert.deepEqual([status,stdout],[1,''])
  const lines=stderr.replace(/^(?:reading recordings|wide: checking)\n/gm,'').trimEnd().split('\n')
  assert.deepEqual(lines,[expected].flat().map(l=>l.replaceAll('<folder>',folder)))
}

test('a project with the English files',()=>{
  passes({'script.json':NEW,'words.json':NEW_WORDS})
  passes({'script.json':'\uFEFF'+JSON.stringify(NEW),'words.json':'\uFEFF'+JSON.stringify(NEW_WORDS)})
  passes({'script.json':NEW,'voice.wav':recording})
  passes({'script.json':NEW,'voice/a.wav':recording})
  passes({'script.json':WITH_MUSIC,'words.json':NEW_WORDS,'music.wav':song})
  passes({'script.json':IMAGE,'words.json':NEW_WORDS,'images/photo.png':photo})
})

test('a script.json project can keep old files and old names, in any mix',()=>{
  passes({'script.json':OLD,'palabras.json':OLD_WORDS})
  passes({'script.json':NEW,'palabras.json':NEW_WORDS})
  passes({'script.json':NEW,'voz.wav':recording})
  passes({'script.json':NEW,'voz/a.wav':recording})
  passes({'script.json':WITH_MUSIC,'words.json':OLD_WORDS,'musica.wav':song})
  passes({'script.json':IMAGE,'words.json':NEW_WORDS,'imagenes/photo.png':photo})
})

test('the files are read: each one missing or wrong is an error, in English',()=>{
  fails({'script.json':NEW},'FILE_MISSING: Folder <folder> — The file words.json is missing. Add it to this folder.')
  fails({'script.json':'{"version": 1,}'},['JSON_INVALID: Folder <folder> — The file script.json is not valid JSON at line 1, column 15. Check commas, quotes and brackets.',
    'FILE_MISSING: Folder <folder> — The file words.json is missing. Add it to this folder.'])
  fails({'script.json':NEW,'palabras.json':'{'},'JSON_INVALID: Folder <folder> — The file palabras.json is not valid JSON at line 1, column 2. Check commas, quotes and brackets.')
  fails({'script.json':IMAGE,'words.json':NEW_WORDS},'IMAGE_MISSING: Scene s, Image photo — Image missing. Add a JPEG, PNG or WebP file with this name.')
  for (const [file,take] of [['voice.wav','voice'],['voz.wav','voz'],['voice/a.wav','a, Phrase 1'],['voz/a.wav','a, Phrase 1']]) fails({'script.json':NEW,[file]:'no'},
    `RECORDING_UNREADABLE: Take ${take} — Could not read audio from this recording. Export it again as WAV, M4A or MP3 and check that it has sound.`)
  fails({'escenas.json':OLD,'voz.wav':'no'},
    'GRABACION_ILEGIBLE: Take voz — Could not read audio from this recording. Export it again as WAV, M4A or MP3 and check that it has sound.')
})

test('the messages name the files that the project has, or the English ones',()=>{
  const settings='These settings need a music file. Add music.wav, music.m4a or music.mp3 next to script.json, pass music to the API or remove audio.music.'
  fails({'script.json':WITH_MUSIC,'words.json':NEW_WORDS},'MUSIC_MISSING: Field audio.music — '+settings)
  for (const words of ['words.json','palabras.json']) {
    fails({'script.json':NEW,[words]:{}},`TAKE_UNKNOWN: Scene s, Take a — This take is missing. Add it to ${words} or correct the take ID.`)
    fails({'script.json':withScene(NEW,{voice:[{take:'a',phrase:'one three'}]}),[words]:NEW_WORDS},
      `PHRASE_MISMATCH: Scene s, Take a, Word 2 — Expected “two” but found “three”. Match phrase to the words in ${words}.`)
    fails({'script.json':NEW,[words]:{a:[{word:'one',start:'x',end:3}]}},
      `TYPE_INVALID: Field ${words.replace('.json','')}/a/0/start — The value has the wrong type. Use integer.`)
  }
  // With one recording, the words come from it.
  fails({'script.json':NEW,'voice.wav':recording,'words.json':NEW_WORDS},
    'WORD_TIMES_NOT_ALLOWED: Take a, Phrase 1 — Remove words.json or switch to one recording per take in voice/.')
  fails({'script.json':{...NEW,style:{font:'none.ttf'}},'words.json':NEW_WORDS},
    'FONT_MISSING: Field style/font — Cannot find the font none.ttf. Put it next to script.json or correct style.font.')
  // What is missing is in English, also if the script is in Spanish.
  fails({'script.json':withScene(OLD,{parametros:{}}),'words.json':NEW_WORDS},
    'FIELD_MISSING: Scene s, Field escenas/0/parametros/text — A required field is missing. Add it to the input.')
  passes({'script.json':NEW,'voz/a.wav':recording,'voz/b.wav':recording},
    'Warning RECORDING_UNUSED: Take b — No take uses this recording. Name it after a take in script.json or remove it.\n')
  // The same mistakes with escenas.json read as always.
  fails({'escenas.json':OLD,'palabras.json':{}},'TOMA_DESCONOCIDA: Scene s, Take a — This take is missing. Add it to palabras or correct the take ID.')
  fails({'escenas.json':NEW,'palabras.json':{}},'TOMA_DESCONOCIDA: Scene s, Take a — This take is missing. Add it to palabras or correct the take ID.')
})

test('two files for the same thing are an error, also when they are equal',()=>{
  const two=list=>`NAME_CONFLICT: Folder <folder> — ${list} are two names for the same thing. Keep only one.`
  fails({'script.json':NEW,'words.json':NEW_WORDS,'palabras.json':NEW_WORDS},two('palabras.json, words.json'))
  fails({'script.json':NEW,'words.json':NEW_WORDS,'images/':'','imagenes/':''},two('imagenes/, images/'))
  fails({'script.json':NEW,'words.json':NEW_WORDS,'palabras.json':{},'images/':'','imagenes/':''},[two('palabras.json, words.json'),two('imagenes/, images/')])
  const voice=list=>'VOICE_SOURCES_CONFLICT: Keep one voice source and remove the others from this list: '+list+'.'
  for (const list of [['voice.wav','voz.wav'],['voice.mp3','voice.wav'],['voice.m4a','voz/'],['voz.wav','voice/'],['voz/','voice/']])
    fails({'script.json':NEW,...Object.fromEntries(list.map(f=>[f,'']))},voice(list.join(', ')))
  for (const list of [['music.wav','musica.wav'],['music.mp3','music.wav'],['musica.m4a','musica.mp3']])
    fails({'script.json':NEW,...Object.fromEntries(list.map(f=>[f,'']))},'MUSIC_DUPLICATE: More than one music file: '+list.join(', ')+'. Keep only one.')
  fails({'script.json':NEW,'voz/a.wav':'','voz/a.mp3':''},'RECORDING_DUPLICATE: Take a, Phrase 1 — More than one file records this take: a.mp3, a.wav. Keep only one.')
})

test('script.json beside escenas.json: an error only if it is a script of the engine',()=>{
  const old={'escenas.json':OLD,'palabras.json':OLD_WORDS}
  const both='NAME_CONFLICT: Folder <folder> — escenas.json, script.json are two names for the same thing. Keep only one.'
  for (const script of [NEW,OLD,{version:1,scenes:[]},{version:1,escenas:3},JSON.stringify(NEW).replace(/}$/,',}')]) fails({...old,'script.json':script},both)
  for (const other of [{name:'x',version:'1.0'},{scenes:[]},[],null,3,'','{"version": 1,','// "version" "scenes"']) passes({...old,'script.json':other===null ? 'null' : other})
  passes({...old,'script.json/':''})
})

test('English files beside escenas.json are not used, and one warning lists them',()=>{
  const old={'escenas.json':OLD,'palabras.json':OLD_WORDS}
  const unused=list=>`Warning FILES_NOT_USED: These are not used: ${list}. Their names are for projects with a script.json, and this one has escenas.json. Rename escenas.json to script.json to use them, or remove them.\n`
  passes({...old,'voice.wav':'no'},unused('voice.wav'))
  passes({...old,'words.json':'no','voice.mp3':'','voice/a.wav':'no','music.wav':'no','images/photo.png':'no'},
    unused('words.json, voice.mp3, music.wav, voice/, images/'))
  // They do not take the place of what is missing either.
  for (const [files,missing] of [[{'escenas.json':OLD,'words.json':NEW_WORDS},'ARCHIVO_FALTA: Folder <folder> — The file palabras.json is missing. Add it to this folder.'],
    [{'escenas.json':OLD_IMAGE,'palabras.json':OLD_WORDS,'images/photo.png':photo},'IMAGEN_FALTA: Scene s, Image photo — Image missing. Add a JPEG, PNG or WebP file with this name.']])
    fails(files,[unused(files['words.json'] ? 'words.json' : 'images/').trimEnd(),missing])
  // Files and folders with other names say nothing.
  passes({...old,'voices/':'','music.txt':'','image.png':'','clips/':'','words.txt':''})
  passes({'script.json':NEW,'words.json':NEW_WORDS,'clips/':''})
})

test('beside a script.json of another program, the warning does not say to rename escenas.json',()=>{
  const old={'escenas.json':OLD,'palabras.json':OLD_WORDS}
  const unused=list=>`Warning FILES_NOT_USED: These are not used: ${list}. Their names are for projects with a script.json of this engine, and this one has escenas.json. If they are for this video, give them the names that go with escenas.json.\n`
  passes({...old,'script.json':{name:'x'},'images/':''},unused('images/'))
  passes({...old,'script.json':'no','words.json':'[]','voice.wav':''},unused('words.json, voice.wav'))
  passes({...old,'script.json/':'','music.wav':''},unused('music.wav'))
})

test('a folder is not taken for a file, nor a file for a folder',()=>{
  const missing=name=>'Folder <folder> — The file '+name+' is missing. Add it to this folder.'
  // Without a script the folder is as if it were empty.
  for (const files of [{'script.json/':''},{'script.json/':'','words.json':NEW_WORDS}])
    fails(files,['ARCHIVO_FALTA: '+missing('escenas.json'),'ARCHIVO_FALTA: '+missing('palabras.json')])
  for (const name of ['words.json/','palabras.json/','voice.wav/','voz.mp3/','voice','voz']) fails({'script.json':NEW,[name]:''},'FILE_MISSING: '+missing('words.json'))
  for (const [name,file] of [['words.json/','palabras.json'],['palabras.json/','words.json']]) passes({'script.json':NEW,[name]:'',[file]:NEW_WORDS})
  passes({'script.json':NEW,'words.json/':'','voice.wav':recording})
  for (const name of ['voice.mp3/','voz.wav/','voice','voz']) passes({'script.json':NEW,'voice.wav':recording,[name]:''})
  for (const name of ['music.mp3/','musica.wav/']) passes({'script.json':WITH_MUSIC,'words.json':NEW_WORDS,'music.wav':song,[name]:''})
  for (const [name,folder] of [['images','imagenes'],['imagenes','images']]) passes({'script.json':IMAGE,'words.json':NEW_WORDS,[name]:'',[folder+'/photo.png']:photo})
  fails({'script.json':IMAGE,'words.json':NEW_WORDS,images:''},'IMAGE_MISSING: Scene s, Image photo — Image missing. Add a JPEG, PNG or WebP file with this name.')
  fails({'script.json':withScene(NEW,{anim:'image',params:{shots:[{clip:'moving'}]}}),'words.json':NEW_WORDS,clips:''},
    'CLIP_MISSING: Scene s, Clip moving — Clip missing. Add an MP4, MOV, M4V, WebM or MKV file with this name.')
  // Nothing of this is a file that escenas.json does not use.
  passes({'escenas.json':OLD,'palabras.json':OLD_WORDS,'words.json/':'','voice.wav/':'','music.mp3/':'',images:'',voice:''})
  // A folder called escenas.json is not a project with the old names either.
  passes({'script.json':NEW,'words.json':NEW_WORDS,'escenas.json/':''})
})

test('check writes nothing in the folder',()=>{
  const folder=project({'script.json':NEW,'words.json':NEW_WORDS})
  assert.equal(run(['check',folder])[0],0)
  assert.deepEqual(readdirSync(folder).sort(),['script.json','words.json'])
})

const PAIRS=[['MOTOR_FFMPEG','SHORTS_ENGINE_FFMPEG','ffmpeg','/one','/two','ffmpeg'],['MOTOR_FFPROBE','SHORTS_ENGINE_FFPROBE','ffprobe','/one','/two','ffprobe'],
  ['MOTOR_PLAZO_MS','SHORTS_ENGINE_TIMEOUT_MS','plazo','5000','6000',30000]]
test('each variable: alone, equal, different and empty',()=>{
  const defaults={ffmpeg:'ffmpeg',ffprobe:'ffprobe',plazo:30000}
  assert.deepEqual(settings({}),defaults)
  for (const [old,now,option,one,two,none] of PAIRS) {
    const value=vars=>{
      const {[option]:found,...rest}=settings(vars)
      assert.deepEqual({...rest,[option]:none},{...defaults})
      return String(found)
    }
    assert.equal(value({[old]:one}),one)
    assert.equal(value({[now]:one}),one)
    assert.equal(value({[old]:one,[now]:one}),one)
    assert.equal(value({[now]:''}),String(none))
    assert.equal(value({[old]:one,[now]:''}),one)
    assert.throws(()=>settings({[old]:one,[now]:two}),e=>{
      assert.equal(e.codigo,'NAME_CONFLICT')
      assert.equal(e.ingles,`${old} and ${now} are two names for the same setting and have different values. Keep only one.`)
      return true
    })
  }
  // An empty old one: a path is the default, as always, and the timeout is 0, which is an error later.
  assert.equal(settings({MOTOR_FFMPEG:''}).ffmpeg,'ffmpeg')
  assert.equal(settings({MOTOR_FFMPEG:'',SHORTS_ENGINE_FFMPEG:'/two'}).ffmpeg,'/two')
  assert.equal(settings({MOTOR_PLAZO_MS:''}).plazo,0)
  assert.equal(settings({MOTOR_PLAZO_MS:'',SHORTS_ENGINE_TIMEOUT_MS:''}).plazo,0)
  assert.throws(()=>settings({MOTOR_PLAZO_MS:'',SHORTS_ENGINE_TIMEOUT_MS:'5000'}),{codigo:'NAME_CONFLICT'})
  // All the conflicts at once.
  assert.throws(()=>settings(Object.fromEntries(PAIRS.flatMap(([old,now,,one,two])=>[[old,one],[now,two]]))),e=>e.errores.length===3)
})

test('the command and the demo use the variables',()=>{
  const english=project({'script.json':NEW,'words.json':NEW_WORDS}), old=project({'escenas.json':OLD,'palabras.json':OLD_WORDS})
  const text=' Could not find no-such-program. Install version 9.1 or check its path.\n'
  for (const [folder,missing,timeout] of [[english,'PROGRAM_MISSING:','TIMEOUT_INVALID:'],[old,'PROGRAMA_AUSENTE:','PLAZO_INVALIDO:']]) {
    for (const name of ['MOTOR_FFMPEG','SHORTS_ENGINE_FFMPEG']) {
      const [status,,stderr]=run(['render',folder],{[name]:'no-such-program'})
      assert.equal(status,2)
      assert.ok(stderr.endsWith(missing+text),stderr)
    }
    for (const vars of [{MOTOR_PLAZO_MS:''},{SHORTS_ENGINE_TIMEOUT_MS:'0'}]) {
      const [status,,stderr]=run(['render',folder],vars)
      assert.equal(status,2)
      assert.ok(stderr.endsWith(timeout+' The timeout is 0 ms. Choose a whole number from 1 to 2147483647 ms.\n'),stderr)
    }
    assert.deepEqual(run(['check',folder],{MOTOR_FFPROBE:'a',SHORTS_ENGINE_FFPROBE:'b'}),
      [1,'','NAME_CONFLICT: MOTOR_FFPROBE and SHORTS_ENGINE_FFPROBE are two names for the same setting and have different values. Keep only one.\n'])
  }
  const demo=vars=>spawnSync(process.execPath,[source('demo.mjs')],{encoding:'utf8',windowsHide:true,timeout:60000,cwd:demoFolder,env:{...env,...vars}})
  const demoFolder=join(base,'demo')
  mkdirSync(join(demoFolder,'ejemplos/demo'),{recursive:true})
  for (const file of ['escenas.json','palabras.json']) copyFileSync(new URL('../ejemplos/demo/'+file,import.meta.url),join(demoFolder,'ejemplos/demo',file))
  const missing=demo({SHORTS_ENGINE_FFMPEG:'no-such-program'})
  assert.equal(missing.status,2)
  assert.match(missing.stderr,/no-such-program/)
  const conflict=demo({MOTOR_FFMPEG:'no-such-program',SHORTS_ENGINE_FFMPEG:'other'})
  assert.equal(conflict.status,1)
  assert.match(conflict.stderr,/NAME_CONFLICT: MOTOR_FFMPEG and SHORTS_ENGINE_FFMPEG/)
})
