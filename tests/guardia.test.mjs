import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn,spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync } from 'node:fs'
import { tomar } from '../src/guardia.mjs'

function preparar(t) {
  mkdirSync('build',{recursive:true})
  const dir=mkdtempSync('build/guardia-')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  mkdirSync(dir+'/render.lock')
  return dir+'/render.lock'
}

function muerto() {
  const hijo=spawnSync(process.execPath,['-e',''],{windowsHide:true})
  assert.equal(hijo.status,0)
  assert.throws(()=>process.kill(hijo.pid,0),{code:'ESRCH'})
  return String(hijo.pid)
}

test('candado vivo se respeta',t=>{
  const dir=preparar(t)
  writeFileSync(dir+'/pid',String(process.pid))
  assert.throws(()=>tomar(dir),/PC ocupada/)
  assert.equal(readFileSync(dir+'/pid','utf8'),String(process.pid))
})

for (const caso of ['vacío','ilegible','muerto']) test('recuperación de candado '+caso,t=>{
  const dir=preparar(t)
  if (caso!=='vacío') writeFileSync(dir+'/pid',caso==='muerto'?muerto():'???')
  const aviso=t.mock.method(console,'warn',()=>{})
  const liberar=tomar(dir)
  assert.match(aviso.mock.calls[0].arguments[0],/recuperó/)
  assert.throws(()=>tomar(dir),/PC ocupada/)
  liberar()
  tomar(dir)()
})

test('dos procesos recuperan el mismo candado y solo uno entra',{timeout:10000},async t=>{
  const dir=preparar(t)
  writeFileSync(dir+'/pid',muerto())
  const codigo=`
    import { tomar } from './src/guardia.mjs'
    process.once('message',()=>{
      try {
        const liberar=tomar(process.argv[1])
        process.once('message',()=>{ liberar(); process.disconnect() })
        process.send('adquirido')
      } catch(e) { process.send(e.message); process.disconnect() }
    })
    process.send('listo')
  `
  const hijos=[0,1].map(()=>spawn(process.execPath,['--input-type=module','-e',codigo,dir],
    {windowsHide:true,stdio:['ignore','ignore','inherit','ipc']}))
  t.after(()=>{for(const h of hijos) if (h.exitCode===null) h.kill()})
  const salidas=hijos.map(h=>once(h,'exit'))
  await Promise.all(hijos.map(h=>once(h,'message')))
  const respuestas=hijos.map(h=>once(h,'message').then(([m])=>m))
  for(const h of hijos) h.send('tomar')
  const resultado=await Promise.all(respuestas)
  assert.deepEqual([...resultado].sort(),['PC ocupada','adquirido'])
  const ganador=hijos[resultado.indexOf('adquirido')]
  assert.equal(readFileSync(dir+'/'+readdirSync(dir)[0],'utf8'),String(ganador.pid))
  ganador.send('liberar')
  assert.deepEqual(await Promise.all(salidas),[[0,null],[0,null]])
  tomar(dir)()
})
