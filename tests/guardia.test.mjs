import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn,spawnSync } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,utimesSync,writeFileSync } from 'node:fs'
import { join } from 'node:path'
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
  assert.throws(()=>tomar(dir),{codigo:'CANDADO_OCUPADO',
    ingles:'Folder '+join(dir,'pid')+' — Process '+process.pid+' is using this render lock. Wait for it to finish before retrying.'})
  assert.throws(()=>tomar(dir),/PC ocupada/)
  assert.equal(readFileSync(dir+'/pid','utf8'),String(process.pid))
})

for (const caso of ['vacío','ilegible','muerto']) test('recuperación de candado '+caso,t=>{
  const dir=preparar(t)
  if (caso!=='vacío') writeFileSync(dir+'/pid',caso==='muerto'?muerto():'???')
  const aviso=t.mock.fn()
  const liberar=tomar(dir,aviso)
  assert.match(aviso.mock.calls[0].arguments[0],/recuperó/)
  assert.throws(()=>tomar(dir),/PC ocupada/)
  liberar()
  tomar(dir)()
})

// Otro programa que está vivo mientras dura la prueba.
function ajeno(t) {
  const hijo=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{windowsHide:true,stdio:'ignore'})
  t.after(()=>hijo.kill())
  return String(hijo.pid)
}

test('un candado anterior al proceso que hoy usa su PID es huérfano',t=>{
  const dir=preparar(t)
  writeFileSync(dir+'/pid',ajeno(t))
  const antes=new Date(Date.now()-3600000)
  utimesSync(dir+'/pid',antes,antes)
  t.mock.method(console,'warn',()=>{})
  tomar(dir)()
})

test('el candado identifica al proceso y no solo a su PID',t=>{
  const dir=preparar(t)
  rmSync(dir,{recursive:true})
  const liberar=tomar(dir)
  const [propio]=readdirSync(dir)
  assert.match(propio,/_[0-9a-f-]+\.pid$/)
  // El dueño vivo de verdad se respeta, y el mensaje dice qué candado es.
  assert.throws(()=>tomar(dir),e=>e.message==='PC ocupada: candado '+join(dir,propio)+' del PID '+process.pid)
  liberar()
  // La misma identidad con el PID de otro programa: el PID se reutilizó.
  mkdirSync(dir)
  writeFileSync(dir+'/'+propio,ajeno(t))
  t.mock.method(console,'warn',()=>{})
  tomar(dir)()
})

// Simula Windows y hace fallar con EPERM una operación de fs sobre una ruta.
function fallar(t,metodo,ruta,{antes=()=>{},veces=Infinity}={}) {
  const plataforma=Object.getOwnPropertyDescriptor(process,'platform')
  Object.defineProperty(process,'platform',{...plataforma,value:'win32'})
  const error=Object.assign(Error('EPERM simulado'),{code:'EPERM'})
  const real=fs[metodo]
  let fallas=0
  const mock=t.mock.method(fs,metodo,(...args)=>{
    const destino=metodo==='renameSync'?args[1]:args[0]
    if (destino!==ruta || fallas>=veces) return real(...args)
    fallas++
    antes()
    throw error
  })
  syncBuiltinESMExports()
  const restaurar=()=>{
    Object.defineProperty(process,'platform',plataforma)
    mock.mock.restore()
    syncBuiltinESMExports()
  }
  t.after(restaurar)
  return {error,restaurar,fallas:()=>fallas}
}

for (const veces of [1,Infinity]) {
  const pasajero=veces===1
  test('EPERM '+(pasajero?'pasajero':'permanente')+' al leer un candado vivo conserva al dueño',t=>{
    const dir=preparar(t)
    const archivo=join(dir,'pid')
    writeFileSync(archivo,String(process.pid))
    const leer=readFileSync
    const falla=fallar(t,'readFileSync',archivo,{veces})
    assert.throws(()=>tomar(dir),pasajero?/PC ocupada/:e=>e===falla.error)
    assert.equal(falla.fallas(),pasajero?1:51)
    assert.equal(leer(archivo,'utf8'),String(process.pid))
  })
}

// El otro proceso entra justo cuando falla la operación.
for (const [metodo,destino] of [['readdirSync',d=>d],['unlinkSync',d=>join(d,'pid')],['rmdirSync',d=>d]])
  test('EPERM de '+metodo+' mientras otro toma el candado termina en PC ocupada',t=>{
    const dir=preparar(t)
    writeFileSync(dir+'/pid',muerto())
    const antes=()=>{
      rmSync(dir+'/pid',{force:true})
      writeFileSync(dir+'/ganador',String(process.pid))
    }
    const falla=fallar(t,metodo,destino(dir),{antes,veces:metodo==='readdirSync'?1:Infinity})
    assert.throws(()=>tomar(dir),/PC ocupada/)
    assert.equal(falla.fallas(),1)
  })

// El destino estorbó al renombrar y ya no está al volver a mirar.
test('EPERM de renameSync sin destino a la vista se reintenta',t=>{
  const dir=preparar(t)
  rmSync(dir,{recursive:true})
  const falla=fallar(t,'renameSync',dir,{veces:1})
  tomar(dir)()
  assert.equal(falla.fallas(),1)
})

for (const metodo of ['readdirSync','rmdirSync']) test('EPERM permanente de '+metodo+' sale con el error original en poco tiempo',t=>{
  const dir=preparar(t)
  writeFileSync(dir+'/pid',muerto())
  const falla=fallar(t,metodo,dir)
  const inicio=Date.now()
  assert.throws(()=>tomar(dir),e=>e===falla.error)
  assert.ok(Date.now()-inicio<5000)
  assert.equal(falla.fallas(),51)
})

test('la liberación del candado propio informa su EPERM sin reintentar',t=>{
  const dir=preparar(t)
  rmSync(dir,{recursive:true})
  const liberar=tomar(dir)
  const falla=fallar(t,'rmdirSync',dir)
  assert.throws(liberar,e=>e===falla.error)
  assert.equal(falla.fallas(),1)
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
  const [ocupada,adquirido]=[...resultado].sort()
  assert.equal(adquirido,'adquirido')
  assert.ok(ocupada.startsWith('PC ocupada: candado '+join(dir,readdirSync(dir)[0])+' del PID '))
  const ganador=hijos[resultado.indexOf('adquirido')]
  assert.equal(readFileSync(dir+'/'+readdirSync(dir)[0],'utf8'),String(ganador.pid))
  ganador.send('liberar')
  assert.deepEqual(await Promise.all(salidas),[[0,null],[0,null]])
  tomar(dir)()
})
