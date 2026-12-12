import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync,readFileSync,writeFileSync,rmSync,mkdirSync } from 'node:fs'
import { hash } from '../scripts/reglas.mjs'
import { proceso, entorno, exigirX264 } from '../src/proceso.mjs'
import { trabajo } from '../src/trabajo.mjs'
import { leer } from '../src/leer.mjs'
import { existsSync } from 'node:fs'
import { setPriority } from 'node:os'

setPriority(10)
test('entorno ausente',async t=>{
  assert.throws(()=>exigirX264('libx264rgb'),/ENTORNO falta libx264/)
  const original=process.env.MOTOR_FFMPEG
  t.after(()=>{if(original) process.env.MOTOR_FFMPEG=original
    else delete process.env.MOTOR_FFMPEG})
  process.env.MOTOR_FFMPEG='binario-inexistente'
  await assert.rejects(entorno(),/ENTORNO ffmpeg/)
})

const casos={
  bloqueado:'process.stdin.pause()',
  colgado:'process.stdin.resume(); setInterval(()=>console.error("frame=4 time=00:00:00.13"),100)',
  muerto:'let n=0; process.stdin.on("data",b=>{n+=b.length;if(n>=16588800)process.exit(7)})'
}
for (const [nombre,accion] of Object.entries(casos)) test(nombre,async t=>{
  mkdirSync('build',{recursive:true})
  const dir=mkdtempSync('build/falso-')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const master=dir+'/salida.mp4'
  writeFileSync(master,'anterior')
  const original=hash(readFileSync(master))
  const bin=process.execPath, buffer=Buffer.alloc(1920*1080*4)
  const inicio=performance.now()
  await assert.rejects(trabajo(dir,leer(),()=>proceso('CODIFICADOR',['-e',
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
  await assert.rejects(trabajo(dir,leer(),async()=>{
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
