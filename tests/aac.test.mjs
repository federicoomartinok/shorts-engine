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

for(const etapa of ['medicion','CODIFICADOR'])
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
    assert.match(e.detalle,/frame=2 /)
    assert.throws(()=>process.kill(e.pid,0),{code:'ESRCH'})
    return true
  })
})

import { demo, vigente } from './comun.mjs'
import { verificar } from '../src/verificar.mjs'
import { readFileSync } from 'node:fs'

for(const progreso of [true,false])
test('real nmr '+progreso,async()=>{
  const b=Buffer.alloc(48000*4)
  for(let i=14400;i<48000;i++) b.writeFloatLE(.75*Math.sin(2*Math.PI*220*(i-14400)/48000),4*i)
  const args=['-f','f32le','-ar','48000','-ac','1','-i','pipe:0',...audioAAC,'-aac_coder','nmr','-f','null','-']
  const opts={plazo:4000,cuadros:{total:1,dibujar:()=>b}}
  await assert.rejects(progreso?etapaAudio('aac',args,opts):proceso('CODIFICADOR',args,opts),e=>{
    assert.throws(()=>process.kill(e.pid,0),{code:'ESRCH'})
    console.log('REAL',progreso,e.codigo,e.pid,'dead')
    return e.codigo==='PLAZO_VENCIDO'
  })
})

for(const coder of ['nmr','twoloop'])
test('demo '+coder,async()=>{
  if(coder==='twoloop') audioAAC.push('-aac_coder',coder)
  const raiz='build/medir-'+coder
  await demo(raiz)
  for(const formato of ['horizontal','vertical']){
    const dir=vigente(raiz+'/'+formato)
    const {corrida,hashAudio,hashFirmas}=JSON.parse(readFileSync(dir+'/linea.json'))
    console.log('HASH',coder,formato,hashAudio,hashFirmas)
    const master=dir+'/salida.mp4'
    for(const kb of [0,192,96]){
      const ruta=kb?raiz+'/otra.mp4':master
      if(kb) await proceso('copia',['-y','-i',master,'-c:v','copy','-af','atrim=end_sample=576000','-c:a','aac','-b:a',kb+'k',ruta])
      const {bandas,lufs,pico}=await verificar(ruta,dir,corrida)
      console.log('METRIC',coder,formato,kb,...bandas,lufs,pico)
    }
  }
})
