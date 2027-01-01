// What the scripts for contributors say, without rendering.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const source=path=>fileURLToPath(new URL('../'+path,import.meta.url))
const {MOTOR_FFMPEG,MOTOR_FFPROBE,MOTOR_PLAZO_MS,SHORTS_ENGINE_FFMPEG,SHORTS_ENGINE_FFPROBE,SHORTS_ENGINE_TIMEOUT_MS,...env}=process.env
const run=(path,args,vars={},cwd)=>spawnSync(process.execPath,[source(path),...args],{cwd,encoding:'utf8',windowsHide:true,timeout:60000,env:{...env,...vars}})
const conflict={MOTOR_FFMPEG:'a',SHORTS_ENGINE_FFMPEG:'b'}

test('the English npm scripts do the same as the old ones',()=>{
  const {scripts}=JSON.parse(readFileSync(source('package.json')))
  assert.equal(scripts.group,'node scripts/grupos.mjs')
  assert.equal(scripts.grupo,scripts.group)
  assert.equal(scripts.diagram,'node scripts/diagrama.mjs')
  assert.equal(scripts.diagrama,scripts.diagram)
})

test('npm run gif follows the rules of the variables of the command',()=>{
  const two=run('scripts/gif.mjs',['none'],conflict)
  assert.deepEqual([two.status,two.stdout],[1,''])
  assert.match(two.stderr,/^MOTOR_FFMPEG and SHORTS_ENGINE_FFMPEG are two names for the same setting and have different values\./)
  const usage=run('scripts/gif.mjs',[])
  assert.deepEqual([usage.status,usage.stderr],[1,'Usage: npm run gif -- <folder with the two files> [--reusar]\n'])
})

function demoFolder(t) {
  const cwd=mkdtempSync(join(tmpdir(),'demo-'))
  t.after(()=>rmSync(cwd,{recursive:true,force:true}))
  mkdirSync(join(cwd,'ejemplos/demo'),{recursive:true})
  for (const file of ['escenas.json','palabras.json']) copyFileSync(source('ejemplos/demo/'+file),join(cwd,'ejemplos/demo',file))
  return cwd
}
test('npm run demo says its errors in English',t=>{
  const cwd=demoFolder(t)
  const missing=run('src/demo.mjs',[],{SHORTS_ENGINE_FFMPEG:'no-such-program'},cwd)
  assert.deepEqual([missing.status,missing.stdout,missing.stderr],
    [2,'','PROGRAMA_AUSENTE: Could not find no-such-program. Install version 9.1 or check its path.\n'])
})

// A program that stands for FFmpeg writes to its errors, and then the demo is canceled or the program fails.
test('the demo shows what FFmpeg said when it fails, and not when it is canceled',t=>{
  for (const canceled of [true,false]) {
    const program=`
      import cp from 'node:child_process'
      import { syncBuiltinESMExports } from 'node:module'
      const spawn=cp.spawn
      cp.spawn=()=>{
        const child=spawn(process.execPath,['-e',"console.error('last words');setTimeout(()=>process.exit(1),${canceled ? 20000 : 200})"],{windowsHide:true})
        if (${canceled}) child.stderr.once('data',()=>setTimeout(()=>{
          if (process.platform==='win32') process.emit('SIGINT')
          else process.kill(process.pid,'SIGINT')
        },50))
        return child
      }
      syncBuiltinESMExports()
      await import('${new URL('../src/demo.mjs',import.meta.url)}')`
    const r=spawnSync(process.execPath,['--input-type=module','-e',program],{cwd:demoFolder(t),encoding:'utf8',windowsHide:true,timeout:60000,env})
    assert.match(r.stderr,canceled ? /^CANCELADO: / : /^PROCESO_FALLIDO: /)
    assert.equal(r.stderr.includes('Technical details'),!canceled,r.stderr)
    assert.equal(r.stderr.includes('last words'),!canceled,r.stderr)
    if (canceled) assert.equal(r.status,130)
  }
})
