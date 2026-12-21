import test from 'node:test'
import assert from 'node:assert/strict'
import cp from 'node:child_process'
import { mkdtempSync,rmSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir,setPriority } from 'node:os'
import { join } from 'node:path'
import { mezclar } from '../src/audio.mjs'
import { etapaAudio } from '../src/proceso.mjs'

setPriority(10)

function temporal(t) {
  const dir=mkdtempSync(join(tmpdir(),'mezcla á '))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}

// Una envolvente silábica con tres golpes: el volumen necesita corrección.
function voz() {
  const x=new Float32Array(96000)
  for(let i=0;i<x.length;i++) {
    const t=i/48000, fase=2*Math.PI*(140*t+24*t*t)
    x[i]=(.12+.06*Math.sin(2*Math.PI*4*t))*(Math.sin(fase)+.5*Math.sin(2*fase)+.3*Math.sin(5*fase))
  }
  for(const i of [12000,41000,72000]) x[i]=.69
  return Buffer.from(x.buffer)
}

test('el pico informado es el de la mezcla que queda',async t=>{
  const dir=temporal(t), etapas=[]
  let informado
  const mezcla=await mezclar({lufs:-14},dir,{alAvanzar({etapa,tp}) {
    etapas.push(etapa)
    if(etapa==='loudnorm') informado=Number(tp)
  }},voz())
  assert.ok(etapas.includes('corrección'))
  const {log}=await etapaAudio('volumen',['-hide_banner','-i',mezcla,'-af','ebur128=peak=true','-f','null','-'])
  const final=Number(log.slice(log.lastIndexOf('Summary:')).match(/Peak:\s*([-\d.]+) dB/)[1])
  t.diagnostic('informado '+informado+', medido '+final)
  assert.equal(informado,final)
})

// Un FFmpeg de Node que responde cada etapa y se queda quieto en la que se pida.
// La primera medición pide corregir; la segunda ya da el objetivo.
for(const [nombre,paso] of [['corrección','loudness correction'],['medir mezcla','mix loudness measurement']])
test('el plazo corta la etapa «'+nombre+'» de la corrección',async t=>{
  const real=cp.spawn
  let mediciones=0, colgado
  t.mock.method(cp,'spawn',(bin,args)=>{
    const medir=args.includes('ebur128=peak=true')
    const corregir=args.some(a=>a.includes('alimiter=limit=0.75'))
    if(medir) mediciones++
    const quieto=nombre==='corrección' ? corregir : medir && mediciones===2
    const informe=medir
      ? 'Summary: I: '+(mediciones===1?'-20.0':'-14.0')+' LUFS Peak: -3.0 dBFS'
      : JSON.stringify({input_i:'-20',input_tp:'-3',input_lra:'1',input_thresh:'-30',
          target_offset:'0',normalization_type:'dynamic',output_tp:'-3'})
    const hijo=real(process.execPath,['-e',quieto?'setTimeout(()=>{},60000)':
      'process.stderr.write('+JSON.stringify(informe)+')'],{windowsHide:true})
    if(quieto) colgado=hijo
    return hijo
  })
  syncBuiltinESMExports()
  try {
    await assert.rejects(mezclar({lufs:-14},temporal(t),{plazo:5000},Buffer.alloc(4)),e=>{
      assert.equal(e.codigo,'PLAZO_VENCIDO')
      assert.match(e.ingles,new RegExp('for 5000 ms during '+paso))
      return true
    })
    assert.equal(colgado.signalCode,'SIGKILL')
  } finally {
    t.mock.restoreAll()
    syncBuiltinESMExports()
  }
})
