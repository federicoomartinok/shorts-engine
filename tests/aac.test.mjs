import test from 'node:test'
import assert from 'node:assert/strict'
import { setPriority } from 'node:os'
import { audioAAC } from '../src/componer.mjs'
import { proceso, etapaAudio } from '../src/proceso.mjs'

setPriority(10)

for(const [silencio,tipo] of [[14400,'tono'],[1024,'tono'],[24000,'tono'],[14400,'ruido']])
test('AAC tras '+silencio+' ceros: '+tipo,async()=>{
  let semilla=1
  const muestras=new Float32Array(48000)
  for(let i=silencio;i<muestras.length;i++) {
    semilla=(Math.imul(1664525,semilla)+1013904223)>>>0
    muestras[i]=.75*(tipo==='tono'?Math.sin(2*Math.PI*220*(i-silencio)/48000):semilla/2**31-1)
  }
  const {log}=await etapaAudio('aac',['-f','f32le','-ar','48000','-ac','1','-i','pipe:0',
    ...audioAAC,'-f','null','-'],{cuadros:{total:1,dibujar:()=>Buffer.from(muestras.buffer)},plazo:5000,signal:AbortSignal.timeout(15000)})
  assert.ok(audioAAC.includes('twoloop'))
  assert.match(log,/audio:\s*[1-9]\d*KiB/)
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
      console.log('out_time_us=42')
      console.error('frame='+(++frame)+' time=00:00:00.00')
      if(Date.now()<fin) setImmediate(trabajar)
    }
    trabajar()`
  await assert.rejects(proceso(etapa,['-e',hijo],{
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
