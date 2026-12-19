import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync,readFileSync,writeFileSync,rmSync,mkdirSync } from 'node:fs'
import { hash } from '../scripts/reglas.mjs'
import { proceso, entorno, exigirVersion, exigirX264, etapaAudio } from '../src/proceso.mjs'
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
  assert.equal(existsSync('build/render.lock'),false)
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

test('versiones de herramientas',()=>{
  exigirVersion('ffmpeg','ffmpeg version n9.1-7')
  exigirVersion('ffprobe','ffprobe version 9.1-full_build')
  for(const bin of ['ffmpeg','ffprobe']) for(const v of ['9.10','8.0'])
    assert.throws(()=>exigirVersion(bin,bin+' version '+v),{codigo:'VERSION_INCOMPATIBLE',
      ingles:'Found '+bin+' version '+v+'. Install version 9.1 and check its path.'})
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
