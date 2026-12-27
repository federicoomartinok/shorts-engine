import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync,readFileSync,writeFileSync,rmSync,mkdirSync } from 'node:fs'
import { hash } from '../scripts/reglas.mjs'
import os from 'node:os'
import { EventEmitter } from 'node:events'
import { error, salidaDemo } from '../src/errores.mjs'
import cp from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { entorno } from '../src/index.mjs'
import { proceso, exigirX264, etapaAudio } from '../src/proceso.mjs'
import { EN_PRUEBA, solo, demo } from './comun.mjs'
import { existsSync } from 'node:fs'
import { setPriority } from 'node:os'

setPriority(10)
test('audio con progreso supera el plazo sin interrupción',async()=>{
  const inicio=performance.now(), plazo=2500
  const {log}=await etapaAudio('audio en tiempo real',['-hide_banner','-re','-f','lavfi',
    '-i','sine=duration=4:sample_rate=48000','-af','ebur128=peak=true','-f','null','-'],{plazo})
  assert.ok(performance.now()-inicio>plazo)
  assert.match(log,/Summary:/)
})

test('repetir el mismo tiempo de audio no renueva el plazo',{timeout:5000},async()=>{
  await assert.rejects(proceso('audio detenido',['-e',
    'const id=setInterval(()=>console.log("out_time_us=42"),50);setTimeout(()=>clearInterval(id),3000)'],
    {bin:process.execPath,progreso:true,plazo:800}),/sin progreso/)
})

test('el plazo termina al cerrar el hijo aunque siga el aviso',async()=>{
  let listo=false
  await proceso('rapido',['-e',''],{bin:process.execPath,plazo:1200,async alAvanzar(){
    await new Promise(resolve=>setTimeout(resolve,1600))
    listo=true
  }})
  assert.ok(listo)
})

for (const cancelar of [false,true])
test('preparación pendiente al '+(cancelar?'cancelar':'salir el hijo'),async()=>{
  const control=new AbortController()
  const args=['-e',cancelar?'process.stdin.resume()':'process.exit(1)']
  const opciones={bin:process.execPath,signal:control.signal}
  const esperado=cancelar?{name:'AbortError'}:{codigo:'PROCESO_FALLIDO'}
  if (!cancelar) await assert.rejects(proceso('CODIFICADOR',args,opciones),esperado)
  let liberar, dibujos=0
  const cuadros={total:1,
    preparar:()=>new Promise(resolve=>{ liberar=resolve }),
    dibujar(){ dibujos++; throw Error('dibujo después del cierre') }
  }
  const tarea=proceso('CODIFICADOR',args,{...opciones,cuadros})
  assert.equal(typeof liberar,'function')
  if (cancelar) control.abort()
  await assert.rejects(tarea,esperado)
  liberar()
  await new Promise(setImmediate)
  assert.equal(dibujos,0)
})

test('entorno ausente',async()=>{
  assert.throws(()=>exigirX264('libx264rgb'),/ENTORNO falta libx264/)
  await assert.rejects(entorno({ffmpeg:'binario-inexistente'}),/ENTORNO ffmpeg/)
})

const casos={
  bloqueado:'process.stdin.pause()',
  colgado:'process.stdin.resume(); setInterval(()=>console.error("frame=4 time=00:00:00.13"),100)',
  muerto:'let n=0; process.stdin.on("data",b=>{n+=b.length;if(n>=16588800)process.exit(7)})'
}
for (const formato of EN_PRUEBA) for (const [nombre,accion] of Object.entries(casos))
test(formato+': '+nombre,async t=>{
  mkdirSync('build',{recursive:true})
  const dir=mkdtempSync('build/falso-')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const master=dir+'/'+formato+'/salida.mp4'
  mkdirSync(dir+'/'+formato)
  writeFileSync(master,'anterior')
  const original=hash(readFileSync(master))
  const bin=process.execPath, buffer=Buffer.alloc(1920*1080*4)
  const inicio=performance.now()
  await assert.rejects(demo(dir,solo(formato),()=>proceso('CODIFICADOR',['-e',
    'console.error("prueba"); setInterval(()=>{},9999); '+accion],
    {bin,plazo:1200,cuadros:{total:4,dibujar:()=>buffer}})),e=>{
      assert.match(e.message,/CODIFICADOR PID \d+ último cuadro \d+/)
      assert.match(e.message,/prueba/)
      if(nombre!=='muerto') assert.match(e.message,/sin progreso/)
      if(nombre==='colgado') assert.match(e.message,/cuadro 3/)
      if(nombre==='bloqueado') assert.match(e.message,/cuadro 0/)
      if(nombre==='muerto') assert.match(e.message,/cuadro [12]/)
      assert.throws(()=>process.kill(e.pid,0),{code:'ESRCH'})
      return true
    })
  assert.ok(performance.now()-inicio<6000)
  assert.equal(hash(readFileSync(master)),original)
  assert.equal(existsSync(dir+'/render.lock'),false)
  await assert.rejects(demo(dir,solo(formato),async()=>{
    await proceso('siguiente',['-e','process.stdin.resume()'],{bin})
    throw Error('siguiente iniciado')
  }),/siguiente iniciado/)
})

test('cancelación',async()=>{
  const control=new AbortController()
  const tarea=proceso('cancelar',['-e','setInterval(()=>{},1000)'],
    {bin:process.execPath,signal:control.signal})
  control.abort()
  await assert.rejects(tarea,/cancelado/)
})

test('stdout por bloques conserva límites y rechaza una cola truncada',async()=>{
  const bloques=[]
  const leer=(bloque,recibir=b=>bloques.push(b.toString()),cola=0)=>proceso('flujo',
    ['-e','process.stdout.write("ab");setTimeout(()=>process.stdout.write("cdef"),20)'],
    {bin:process.execPath,bloque,recibir,cola})
  assert.equal((await leer(3)).datos.length,0)
  assert.deepEqual(bloques,['abc','def'])
  await assert.rejects(leer(4),/bloque incompleto/)
  await leer(4,undefined,2)
  assert.deepEqual(bloques.slice(-2),['abcd','ef'])
  await assert.rejects(leer(4,undefined,1),/bloque incompleto/)
  await assert.rejects(leer(0),/ENTORNO bloque/)
  await assert.rejects(leer(2,()=>{ throw Error('QA flujo') }),/QA flujo/)
})

test('versiones de herramientas',async t=>{
  const spawn=cp.spawn
  let versiones
  const espia=t.mock.method(cp,'spawn',bin=>{
    const texto=JSON.stringify(versiones[bin])
    const script=versiones.sinEncoder?'console.error('+texto+')':bin==='ffmpeg'?'console.error('+texto+'); console.log("libx264")':'console.log('+texto+')'
    return spawn(process.execPath,['-e',script],{windowsHide:true})
  })
  syncBuiltinESMExports()
  try {
    for(const bin of ['ffmpeg','ffprobe']) for(const v of ['9.1','n9.1-7','9.1-full_build','8.0','9.10','']) {
      versiones={ffmpeg:'ffmpeg version 9.1',ffprobe:'ffprobe version 9.1'}
      versiones[bin]=v?bin+' version '+v:'no banner'
      const avisos=[]
      await entorno({async alAvisar(a) {
        await new Promise(setImmediate)
        avisos.push(a)
      }})
      assert.deepEqual(avisos,['9.1','n9.1-7','9.1-full_build'].includes(v)?[]:[{
        codigo:'VERSION_NO_PROBADA',
        mensaje:bin+' versión '+(v||'desconocida')+'. El motor se prueba con 9.1. Si falla el render, instalá 9.1.',
        ingles:bin+' version: '+(v||'unknown')+'. The engine is tested with version 9.1. If rendering fails, install version 9.1.'
      }])
    }
    const causa=Error('aviso')
    await assert.rejects(entorno({async alAvisar(){throw causa}}),e=>e===causa)
    versiones={ffmpeg:'ffmpeg version 8.0',sinEncoder:true}
    const c=new AbortController()
    await assert.rejects(entorno({signal:c.signal,alAvisar(){c.abort(causa)}}),
      e=>e.codigo==='CANCELADO' && e.name==='AbortError' && e.cause===causa)
  } finally {
    espia.mock.restore()
    syncBuiltinESMExports()
  }
})

test('diagnósticos de herramientas',async()=>{
  await assert.rejects(entorno({ffmpeg:'missing-tool'}),{codigo:'PROGRAMA_AUSENTE',
    ingles:'Could not find missing-tool. Install version 9.1 or check its path.'})
  await assert.rejects(proceso('sondeo',['-e','setInterval(()=>{},1000)'],{bin:process.execPath,plazo:200}),
    {codigo:'PLAZO_VENCIDO',ingles:process.execPath+' made no progress for 200 ms during file inspection. Close other applications or increase the timeout.'})
  await assert.rejects(proceso('CODIFICADOR',['-invalid-option-test']),e=>{
    assert.equal(e.codigo,'PROCESO_FALLIDO')
    assert.match(e.detalle,/invalid-option-test/)
    assert.equal(e.ingles,'ffmpeg failed during video encoding. Check the installation and available disk space, then retry.')
    return true
  })
})

const cortes=['EPIPE','ECONNRESET','EOF','ERR_STREAM_DESTROYED']
for(const origen of ['dibujar','catálogo','EACCES','EMFILE','stdin','prioridad','write','abortar','plazo'])
for(const code of ['stdin','write'].includes(origen)?['EIO',...cortes]:[origen])
test('contexto de proceso '+origen+' '+code,async t=>{
  const causa=origen==='catálogo'?error('FUENTE_FALTA'):Object.assign(Error('falló'),{code})
  const lanzar=()=>{throw causa}
  const inicio=['EACCES','EMFILE'].includes(origen)
  const hijo=Object.assign(new EventEmitter(),{pid:inicio?undefined:42,exitCode:null,kill(){},
    stdin:Object.assign(new EventEmitter(),{end(){},write(){if(origen==='write') lanzar(); return true}}),
    stdout:new EventEmitter(),stderr:new EventEmitter()})
  const spawn=t.mock.method(cp,'spawn',()=>hijo)
  const prioridad=t.mock.method(os,'setPriority',origen==='prioridad'?lanzar:()=>{})
  syncBuiltinESMExports()
  try {
    const control=new AbortController()
    const cuadros=!inicio && {total:2,dibujar:i=>i && ['dibujar','catálogo'].includes(origen)?lanzar():Buffer.alloc(1)}
    const tarea=proceso('CODIFICADOR',[],{cuadros,signal:control.signal,plazo:origen==='plazo'?1:30000})
    hijo.stderr.emit('data','informe')
    if(inicio) hijo.emit('error',causa)
    if(origen==='abortar') {
      hijo.stdin.emit('error',Object.assign(Error('pipe'),{code:'EPIPE'}))
      control.abort()
    }
    if(origen==='plazo') await new Promise(r=>setTimeout(r,20))
    if(['abortar','plazo'].includes(origen)) hijo.stdin.emit('error',Object.assign(Error('pipe'),{code:'EPIPE'}))
    if(origen==='stdin') hijo.stdin.emit('error',causa)
    hijo.emit('close',1)
    await assert.rejects(tarea,e=>{
      if(origen==='abortar') return e.codigo==='CANCELADO' && e.cause===control.signal.reason
      if(origen==='plazo') return e.codigo==='PLAZO_VENCIDO'
      assert.equal(e.codigo,cortes.includes(code)?'PROCESO_FALLIDO':origen==='catálogo'?'FUENTE_FALTA':'INESPERADO')
      if(e.codigo==='INESPERADO') assert.equal(e.cause,causa)
      const f=inicio || ['prioridad','write'].includes(origen)?-1:origen==='stdin'?1:0
      assert.equal(e.message,'CODIFICADOR PID '+hijo.pid+' último cuadro '+f+' '+causa.message+'\ninforme')
      assert.equal(e.detalle,'informe')
      assert.equal(e.errores[0].etapa,'CODIFICADOR')
      assert.equal(salidaDemo(e),2)
      return true
    })
  } finally {
    spawn.mock.restore()
    prioridad.mock.restore()
    syncBuiltinESMExports()
  }
})

test('el hijo termina mientras se escribe en stdin',async()=>{
  const buffer=Buffer.alloc(1024*1024)
  const script="process.stderr.write('informe',()=>{process.stdin.destroy();process.exit(1)})"
  for(let i=0;i<3;i++) await assert.rejects(proceso('CODIFICADOR',['-e',script],
    {bin:process.execPath,cuadros:{total:32,dibujar:()=>buffer}}),
    {codigo:'PROCESO_FALLIDO',detalle:'informe'})
})

for(const etapa of ['audio','CODIFICADOR'])
test(etapa+': la CPU y los cuadros no renuevan el plazo sin avance de audio',async()=>{
  const hijo=`
    process.stdin.resume()
    let frame=0
    const fin=Date.now()+5000
    function trabajar(){
      const hasta=Date.now()+50
      while(Date.now()<hasta) {}
      if(process.argv[1]==='audio') console.log('out_time_us=42')
      console.error('frame='+(++frame)+' time=00:00:00.00')
      if(Date.now()<fin) setImmediate(trabajar)
    }
    trabajar()`
  await assert.rejects(proceso(etapa,['-e',hijo,etapa],{
    bin:process.execPath,progreso:etapa!=='CODIFICADOR',plazo:1200,signal:AbortSignal.timeout(8000),
    cuadros:{total:1,dibujar:()=>Buffer.alloc(1024)}
  }),e=>{
    assert.equal(e.codigo,'PLAZO_VENCIDO')
    const frames=Array.from(e.detalle.matchAll(/frame=(\d+)/g),m=>Number(m[1]))
    assert.ok(frames.at(-1)>frames[0],e.detalle)
    assert.throws(()=>process.kill(e.pid,0),{code:'ESRCH'})
    return true
  })
})

test('CODIFICADOR: el tiempo de salida creciente renueva el plazo',async()=>{
  const hijo=`
    let t=0
    const id=setInterval(()=>{
      console.error('frame=1 time=00:00:00.'+(10+t++))
      if(t===20) clearInterval(id)
    },100)`
  await proceso('CODIFICADOR',['-e',hijo],{
    bin:process.execPath,plazo:1200,signal:AbortSignal.timeout(8000)
  })
})

test('CODIFICADOR: el primer y el ultimo cuadro dan tiempo para abrir y cerrar',async()=>{
  const hijo=`
    process.stdin.resume()
    setTimeout(()=>console.error('frame=1 time=N/A'),750)
    setTimeout(()=>console.error('frame=2 time=00:00:00.01'),1500)
    setTimeout(()=>console.error('frame=3 time=00:00:00.01'),2250)
    setTimeout(()=>{},3000)`
  await proceso('CODIFICADOR',['-e',hijo],{
    bin:process.execPath,plazo:1200,signal:AbortSignal.timeout(8000),
    cuadros:{total:3,dibujar:()=>Buffer.alloc(1024)}
  })
})

test('CODIFICADOR: dibujar despacio mientras se llena la cola inicial',async()=>{
  const buffer=Buffer.alloc(1024*1024)
  const pausa=new Int32Array(new SharedArrayBuffer(4))
  const hijo=`
    let bytes=0, cuadros=0
    process.stdin.on('data',b=>{
      bytes+=b.length
      const n=Math.floor(bytes/1048576)
      if(n>=20 && n>cuadros){
        cuadros=n
        console.error('frame='+(n-19)+' time=00:00:00.'+n)
      }
    })
    process.stdin.on('end',()=>{if(cuadros!==30) process.exitCode=1})`
  await proceso('CODIFICADOR',['-e',hijo],{
    bin:process.execPath,plazo:1200,signal:AbortSignal.timeout(10000),
    cuadros:{total:30,dibujar(){
      Atomics.wait(pausa,0,0,100)
      return buffer
    }}
  })
})

// FFmpeg deja quieto el tiempo de salida mientras el video alcanza al audio.
// Informa el primer cuadro y no vuelve a avanzar hasta recibir todos.
const quieto=`
  let informado=false
  process.stdin.on('data',()=>{
    if(!informado) console.error('frame=1 time=00:00:00.01')
    informado=true
  })`
const lento=(total,ms)=>{
  const buffer=Buffer.alloc(1024*1024), pausa=new Int32Array(new SharedArrayBuffer(4))
  return {total,dibujar(){ Atomics.wait(pausa,0,0,ms); return buffer }}
}

test('CODIFICADOR: dibujar despacio con la salida quieta no vence el plazo',async()=>{
  const inicio=performance.now()
  await proceso('CODIFICADOR',['-e',quieto],
    {bin:process.execPath,plazo:1200,signal:AbortSignal.timeout(20000),cuadros:lento(30,100)})
  assert.ok(performance.now()-inicio>2400)
})

test('CODIFICADOR: recibir cuadros sin que avance la salida no renueva el plazo sin límite',async()=>{
  await assert.rejects(proceso('CODIFICADOR',['-e',quieto],
    {bin:process.execPath,plazo:1200,signal:AbortSignal.timeout(30000),cuadros:lento(1000,40)}),e=>{
    assert.equal(e.codigo,'PLAZO_VENCIDO')
    assert.ok(Number(/último cuadro (\d+)/.exec(e.message)[1])<200,e.message)
    return true
  })
})

test('CODIFICADOR: while a frame is being prepared, its own error arrives before the timeout of the encoder',async()=>{
  const opciones={bin:process.execPath,plazo:1200,signal:AbortSignal.timeout(20000)}
  const esperar=preparar=>proceso('CODIFICADOR',['-e','process.stdin.resume()'],
    {...opciones,cuadros:{total:1,preparar,dibujar:()=>Buffer.alloc(1024)}})
  const clip=()=>new Promise((_,mal)=>setTimeout(()=>mal(error('PLAZO_VENCIDO',{programa:'ffmpeg',paso:'clip decoding',ms:1200})),1500))
  await assert.rejects(esperar(clip),{codigo:'PLAZO_VENCIDO',ingles:/during clip decoding/})
  // A preparation that never ends still runs out of time, after one more timeout.
  const inicio=performance.now()
  await assert.rejects(esperar(()=>new Promise(()=>{})),{codigo:'PLAZO_VENCIDO',ingles:/during video encoding/})
  assert.ok(performance.now()-inicio>=2300)
})
