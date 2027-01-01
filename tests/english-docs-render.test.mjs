// The example of docs/english-names.md, rendered by the command and by the program of the page. In its own
// file because it renders.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync,mkdirSync,mkdtempSync,readdirSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { join,relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { copy,example,page,program } from './english-page.mjs'

setPriority(10)

test('the example of the page renders with the command and with the program, and leaves the files it says',t=>{
  // Inside the repository, so that the program of the page finds shorts-engine/api.
  const build=fileURLToPath(new URL('../build/',import.meta.url))
  mkdirSync(build,{recursive:true})
  const base=mkdtempSync(join(build,'english-docs-'))
  t.after(()=>rmSync(base,{recursive:true,force:true}))
  copy(base,example)
  writeFileSync(join(base,'program.mjs'),program)
  const run=(...args)=>{
    const r=spawnSync(process.execPath,args,{cwd:base,encoding:'utf8',windowsHide:true})
    assert.equal(r.status,0,r.stderr)
    return r.stdout.trim().split(/\r?\n/)
  }
  // One line per video, with its id and where it is.
  const videos=lines=>Object.fromEntries(lines.map(line=>{
    const [,id,path]=/^(\w+) (.+\.mp4)$/.exec(line)
    assert.ok(existsSync(join(base,relative(base,path))),path)
    return [id,relative(join(base,'first-video','build'),join(base,relative(base,path))).replaceAll('\\','/')]
  }))
  assert.ok(page.includes('`build/<id>/runs/<run>/video.mp4`'))
  const first=videos(run(fileURLToPath(new URL('../src/comando.mjs',import.meta.url)),'render','first-video'))
  assert.deepEqual(Object.keys(first),['wide','tall'])
  for (const [id,path] of Object.entries(first)) {
    assert.match(path,new RegExp('^'+id+'/runs/[\\w-]+/video\\.mp4$'))
    assert.ok(existsSync(join(base,'first-video','build',id,'approved.json')))
  }
  // No old name is left in build/.
  assert.deepEqual(readdirSync(join(base,'first-video','build'),{recursive:true}).filter(name=>/aprobado|corridas|salida|linea|firmas|mezcla/.test(name)),[])

  const lines=run('program.mjs')
  assert.match(lines[0],/^wide \d+$/)
  assert.match(lines[1],/^tall \d+$/)
  const second=videos(lines.slice(2))
  assert.deepEqual(Object.keys(second),['wide','tall'])
  assert.notEqual(second.wide,first.wide)
})
