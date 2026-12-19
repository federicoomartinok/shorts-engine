import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync,existsSync,mkdirSync,mkdtempSync,rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

for(const etapa of ['chequeo','candado']) test('Ctrl+C durante '+etapa,t=>{
  const cwd=mkdtempSync(join(tmpdir(),'demo-'))
  t.after(()=>rmSync(cwd,{recursive:true,force:true}))
  mkdirSync(join(cwd,'ejemplos/demo'),{recursive:true})
  for(const archivo of ['escenas.json','palabras.json']) {
    const ruta='ejemplos/demo/'+archivo
    copyFileSync(ruta,join(cwd,ruta))
  }
  const demo=new URL('../src/demo.mjs',import.meta.url)
  const programa=`
    import cp from 'node:child_process'
    import { existsSync } from 'node:fs'
    import { syncBuiltinESMExports } from 'node:module'
    function interrumpir() {
      console.log('candado',existsSync('build/render.lock'))
      if(process.platform==='win32') {
        if(!process.emit('SIGINT')) process.exit(130)
      } else process.kill(process.pid,'SIGINT')
    }
    if('${etapa}'==='chequeo') {
      // Detener el chequeo en la primera pausa. Solo la salida inmediata sirve.
      globalThis.setImmediate=()=>{
        setTimeout(()=>process.exit(99),3000)
        interrumpir()
      }
    } else {
      const spawn=cp.spawn
      cp.spawn=()=>{
        const hijo=spawn(process.execPath,['-e','setTimeout(()=>{},5000)'],{windowsHide:true})
        hijo.once('spawn',interrumpir)
        return hijo
      }
      syncBuiltinESMExports()
    }
    await import('${demo.href}')
  `
  const r=spawnSync(process.execPath,['--input-type=module','-e',programa],
    {cwd,windowsHide:true,encoding:'utf8',timeout:60000})
  assert.ifError(r.error)
  assert.equal(r.stdout.trim(),'candado '+(etapa==='candado'),r.stderr)
  if(etapa==='chequeo' && process.platform!=='win32') assert.equal(r.signal,'SIGINT')
  else assert.equal(r.status,130,r.stderr)
  assert.ok(!existsSync(join(cwd,'build/render.lock')))
})
