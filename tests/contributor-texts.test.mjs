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

test('npm run demo says its errors in English',t=>{
  const cwd=mkdtempSync(join(tmpdir(),'demo-'))
  t.after(()=>rmSync(cwd,{recursive:true,force:true}))
  mkdirSync(join(cwd,'ejemplos/demo'),{recursive:true})
  for (const file of ['escenas.json','palabras.json']) copyFileSync(source('ejemplos/demo/'+file),join(cwd,'ejemplos/demo',file))
  const missing=run('src/demo.mjs',[],{SHORTS_ENGINE_FFMPEG:'no-such-program'},cwd)
  assert.deepEqual([missing.status,missing.stdout,missing.stderr],
    [2,'','PROGRAMA_AUSENTE: Could not find no-such-program. Install version 9.1 or check its path.\n'])
})
