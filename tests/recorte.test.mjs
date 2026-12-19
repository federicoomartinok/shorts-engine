import test from 'node:test'
import assert from 'node:assert/strict'
import cp from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { mkdirSync,mkdtempSync,rmSync } from 'node:fs'
import { setPriority } from 'node:os'
import { leer } from '../src/leer.mjs'
import { trabajo } from '../src/trabajo.mjs'
import { componer } from '../src/componer.mjs'
import { modoAAC } from '../src/proceso.mjs'
import { porCuadro } from '../src/reloj.mjs'
import { LIMITE_AUDIO } from '../src/voz.mjs'
import { solo } from './comun.mjs'

setPriority(10)

// Voz grave generada: 150 Hz con vibrato de 2 % a 5 Hz, sílabas de 100 ms
// fuertes y el resto suave, así la mezcla queda con picos altos.
function grave(l) {
  const x=new Float32Array(l.cuadros*porCuadro(l.fps))
  for(let i=0;i<x.length;i++) {
    const t=i/48000
    x[i]=(i%48000<4800?.9:.15)*Math.sin(2*Math.PI*150*t+.6*Math.sin(2*Math.PI*5*t))
  }
  return Buffer.from(x.buffer)
}

test('una voz grave y fuerte no se recorta al codificar',async t=>{
  mkdirSync('build',{recursive:true})
  const raiz=mkdtempSync('build/recorte-')
  t.after(()=>rmSync(raiz,{recursive:true,force:true}))
  const datos=leer()
  datos.total=0
  datos.palabras={}
  datos.escenas=[{id:'grave',anim:'tarjeta',parametros:{rotulo:'R',texto:'T'},voz:[],ventana:192000}]
  const render=cambio=>(l,dir,config)=>componer(l,dir,{...config,...cambio},grave(l))
  const [informe]=await trabajo(raiz+'/motor',solo('horizontal',datos),render())
  t.diagnostic('bandas '+informe.bandas.join(' '))
  assert.ok(informe.bandas.every(rms=>rms<LIMITE_AUDIO/2))
  // Control negativo: el mismo render con el codificador rápido se rechaza.
  await assert.rejects(trabajo(raiz+'/rapido',solo('horizontal',datos),
    render({aac:['-aac_coder','fast']})),e=>{
      t.diagnostic(e.message)
      return /QA AUDIO banda/.test(e.message)
    })
})

test('el modo ABR se usa solo si el FFmpeg elegido lo conoce',async t=>{
  const spawn=cp.spawn
  let ayuda
  const ordenes=[]
  const espia=t.mock.method(cp,'spawn',(bin,args)=>{
    ordenes.push([bin,...args])
    return spawn(process.execPath,['-e','console.log('+JSON.stringify(ayuda)+')'],{windowsHide:true})
  })
  syncBuiltinESMExports()
  try {
    ayuda='  -aac_coder <int>\n  -aac_rc <int>'
    assert.deepEqual(await modoAAC({ffmpeg:'elegido'}),['-aac_rc','abr'])
    ayuda='  -aac_coder <int>'
    assert.deepEqual(await modoAAC({ffmpeg:'elegido'}),[])
  } finally {
    espia.mock.restore()
    syncBuiltinESMExports()
  }
  assert.deepEqual(ordenes[0],['elegido','-hide_banner','-h','encoder=aac'])
})
