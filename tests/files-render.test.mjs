// The same project with the old files and with the English ones, rendered by the command: the same timeline,
// picture and sound. In its own file because it renders.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync,spawnSync } from 'node:child_process'
import { existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority,tmpdir } from 'node:os'
import { dirname,join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCanvas } from '@napi-rs/canvas'
import { results as shapes,toEnglish } from '../src/english.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { builtIn } from './untranslated.mjs'
import { voz,wav } from './voces.mjs'

setPriority(10)
const PROJECTS={
  old:{script:'escenas.json',timeline:'linea.json',voice:'voz.wav',music:'musica.wav',image:'imagenes/photo.png',content:{version:1,fps:30,total:0,idioma:'en',
    audio:{musica:{volumen:-20}},salidas:[{id:'wide',formato:'horizontal',zonas:[{nombre:'n',arriba:54,derecha:96,abajo:54,izquierda:96}]}],
    escenas:[{id:'s',anim:'imagen',voz:[{toma:'a',frase:'one two'}],parametros:{imagen:'photo',modo:'entera'}}]}},
  english:{script:'script.json',timeline:'timeline.json',voice:'voice.wav',music:'music.wav',image:'images/photo.png',content:{version:1,fps:30,total:0,language:'en',
    audio:{music:{volume:-20}},outputs:[{id:'wide',format:'horizontal',margins:[{name:'n',top:54,right:96,bottom:54,left:96}]}],
    scenes:[{id:'s',anim:'image',voice:[{take:'a',phrase:'one two'}],params:{image:'photo',mode:'fit'}}]}}
}

test('the same project with old and English names gives the same hash, timeline, picture and sound',t=>{
  const base=mkdtempSync(join(tmpdir(),'files-render-'))
  t.after(()=>rmSync(base,{recursive:true,force:true}))
  const canvas=createCanvas(2000,2000)
  canvas.getContext('2d').fillRect(0,0,2000,2000)
  const results=Object.entries(PROJECTS).map(([name,{script,timeline,voice,music,image,content}])=>{
    const folder=join(base,name)
    mkdirSync(dirname(join(folder,image)),{recursive:true})
    writeFileSync(join(folder,script),JSON.stringify(content))
    wav(join(folder,voice),voz('one two').audio)
    wav(join(folder,music),voz('one two three four five six seven eight').audio)
    writeFileSync(join(folder,image),canvas.encodeSync('png'))
    const r=spawnSync(process.execPath,[fileURLToPath(new URL('../src/comando.mjs',import.meta.url)),'render',folder],{encoding:'utf8',windowsHide:true})
    assert.equal(r.status,0,r.stderr)
    const mp4=/^wide (.+)$/m.exec(r.stdout)[1].trim()
    // Each one has its own file, and not the one of the other.
    for (const p of Object.values(PROJECTS)) assert.equal(existsSync(join(dirname(mp4),p.timeline)),p.timeline===timeline,name+' '+p.timeline)
    const line=JSON.parse(readFileSync(join(dirname(mp4),timeline)))
    const sums=execFileSync('ffmpeg',['-v','error','-i',mp4,'-map','0:v','-f','md5','-','-map','0:a','-f','md5','-'],{encoding:'utf8',windowsHide:true})
    return {line,sums,stderr:r.stderr.replace(/VERSION_\w+/,'VERSION')}
  })
  const [old,english]=results
  assert.match(old.line.huella,/^\w{64}$/)
  assert.ok(old.line.musica && old.line.imagenes.photo)
  assert.match(old.sums,/^MD5=\w+\s+MD5=\w+\s*$/)
  // The English timeline has the fields of the old one with the names of the table, no more and no less.
  const expected=toEnglish(old.line,shapes(MODULOS,builtIn).timelines.items)
  for (const line of [expected,english.line]) {
    assert.match(line.run,/^[\w-]{36}$/)
    delete line.run
  }
  assert.deepEqual(english.line,expected)
  assert.equal(english.sums,old.sums)
  assert.equal(english.stderr,old.stderr)
})
