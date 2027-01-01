// The pages about the English names: their tables against the lists of the code, and what the page shows
// against what the command does. Nothing here renders.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync,mkdtempSync,readFileSync,renameSync,rmSync,writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { TABLES } from './name-rows.mjs'
import { copy,example,oldExample,page } from './english-page.mjs'

const command=fileURLToPath(new URL('../src/comando.mjs',import.meta.url))

// What the page shows as the output of a command.
const shown=code=>{
  const found=[...page.matchAll(/```text\n(.*)\n```/g)].map(m=>m[1]).filter(text=>text.includes(code))
  assert.ok(found.length,code)
  return found
}
function project(t,files=example) {
  const base=mkdtempSync(join(tmpdir(),'english-docs-'))
  t.after(()=>rmSync(base,{recursive:true,force:true}))
  copy(base,files)
  const name=files[0][0].split('/')[0]
  return {
    folder:join(base,name),
    path:file=>join(base,name,file),
    rename:(from,to)=>renameSync(join(base,name,from),join(base,name,to)),
    edit:(file,change)=>{
      const path=join(base,name,file), before=readFileSync(path,'utf8'), after=change(before)
      assert.notEqual(after,before)
      writeFileSync(path,after)
    },
    check:()=>{
      const r=spawnSync(process.execPath,[command,'check',name],{cwd:base,encoding:'utf8',windowsHide:true})
      return {status:r.status,out:r.stdout.trim(),err:r.stderr.trim().split(/\r?\n/)}
    }
  }
}
const passes=({check},warnings=[])=>{
  const r=check()
  assert.equal(r.status,0,r.err.join('\n'))
  assert.deepEqual(r.err.filter(line=>line.startsWith('Warning')),warnings)
  return r
}

for (const [file,tables] of Object.entries(TABLES)) test('the tables of '+file+' are the lists of the code',()=>{
  const text=readFileSync(new URL('../docs/'+file,import.meta.url),'utf8').replaceAll('\r\n','\n')
  const written=Object.fromEntries([...text.matchAll(/<!-- table: (.+) -->\n\n((?:\|.*\n)*)/g)].map(m=>[m[1],m[2].trimEnd().split('\n').slice(2)]))
  // Every table of the page is one of these, also one without its comment.
  assert.equal(text.match(/^\|---/gm).length,Object.keys(tables).length)
  assert.deepEqual(Object.keys(written).sort(),Object.keys(tables).sort())
  for (const [name,rows] of Object.entries(tables)) {
    assert.ok(rows.length,name)
    assert.deepEqual(written[name],rows,name)
  }
})

test('the example of the page passes check, with the last line that the page says',t=>{
  const r=passes(project(t))
  const line='Check passed.'
  assert.ok(page.includes('the last line is `'+line+'`'))
  assert.equal(r.out.split(/\r?\n/).at(-1),line)
})

test('an old project works after each step of the page, and back',t=>{
  const old=project(t,oldExample)
  passes(old)
  old.rename('escenas.json','script.json')
  passes(old)
  old.rename('palabras.json','words.json')
  passes(old)
  // One name, with the others as they were.
  old.edit('script.json',text=>text.replace('"escenas"','"scenes"'))
  passes(old)
  old.rename('script.json','escenas.json')
  old.rename('words.json','palabras.json')
  passes(old)
})

test('the same setting with both names gives what the page shows',t=>{
  const both=project(t)
  both.edit('script.json',text=>text.replace('"phrase": "A square"','"phrase": "A square", "frase": "A square"'))
  passes(both)
  both.edit('script.json',text=>text.replace('"frase": "A square"','"frase": "Another"'))
  const r=both.check()
  assert.equal(r.status,1)
  assert.ok(r.err.includes(shown('two names for the same setting')[0]),r.err.join('\n'))
})

test('two files for the same thing give what the page shows, also when they are equal',t=>{
  const words=project(t)
  copyFileSync(words.path('words.json'),words.path('palabras.json'))
  const r=words.check()
  assert.equal(r.status,1)
  assert.ok(r.err.includes(shown('two names for the same thing')[0].replace('/projects/first-video',()=>words.folder)),r.err.join('\n'))

  const scripts=project(t)
  copyFileSync(scripts.path('script.json'),scripts.path('escenas.json'))
  const s=scripts.check()
  assert.equal(s.status,1)
  assert.match(s.err.join('\n'),/^NAME_CONFLICT: .*escenas\.json, script\.json/m)
})

for (const [names,code] of [[['voice.wav','voz.wav'],'VOICE_SOURCES_CONFLICT'],[['music.wav','musica.wav'],'MUSIC_DUPLICATE']])
  test('two files such as '+names.join(' and ')+' give '+code,t=>{
    const two=project(t)
    if (code.startsWith('VOICE')) rmSync(two.path('words.json'))
    for (const name of names) writeFileSync(two.path(name),'')
    const r=two.check()
    assert.equal(r.status,1)
    assert.ok(page.includes('`'+code+'`'))
    assert.match(r.err.join('\n'),new RegExp('^'+code+': ','m'))
  })

test('English files in a project with escenas.json give the warning that the page shows',t=>{
  const old=project(t,oldExample)
  copyFileSync(old.path('palabras.json'),old.path('words.json'))
  passes(old,shown('FILES_NOT_USED'))
})
