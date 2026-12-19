import { setPriority } from 'node:os'
import { mkdirSync } from 'node:fs'
import { proceso } from './src/proceso.mjs'
import { mezclar } from './src/audio.mjs'
import { revisar } from './src/trabajo.mjs'
import { bandas,VENTANA } from './src/voz.mjs'
import { solo,MARCAS_DEMO } from './tests/comun.mjs'
import assert from 'node:assert/strict'

setPriority(10)
const [id,inicio]=process.argv.slice(2)
const [coder,k]=id.split('-')
const args=['-c:a','aac','-b:a',k+'k','-ar','48000']
if(coder==='abr') args.push('-aac_rc','abr')
else if(!['nmr','floor'].includes(coder)) args.push('-aac_coder',coder)
const opts=()=>({signal:AbortSignal.timeout(5000)})
async function rms(){
  mkdirSync('build',{recursive:true})
  const [l]=await revisar(solo('horizontal'),{marcas:MARCAS_DEMO})
  const wav=await mezclar(l,'build',opts())
  await proceso('aac',['-y','-i',wav,...args,'build/test.m4a'],opts())
  const b=bandas()
  await proceso('mezcla',['-i','build/test.m4a','-i',wav,'-filter_complex','[0:a][1:a]amerge=inputs=2',
    '-f','f32le','-'],{...opts(),bloque:VENTANA*8,recibir:x=>b.medir(new Float32Array(x.buffer,x.byteOffset,x.length/4))})
  console.log('RMS',id,...b.maximos)
}
try { await rms() } catch(e){console.log('RMS_ERROR',id,e.message)}
const casos=[]
for(const n of [14400,1024,4800,0,512,2048,9600,24000,48000])
for(const d of [0,300])
for(const a of [.75,.05,.3,.99])
for(const r of [0,1])
for(const t of ['tono','ruido','cuadrada','voz','clic','tope'])
  casos.push([n+d,a,r,t,false])
for(const a of [.75,.05,.3,.99])
for(const r of [0,1])
for(const t of ['tono','ruido','cuadrada','voz','clic','tope'])
  casos.push([14400,a,r,t,true])
function crear(n,a,r,t,doble){
  const ini=doble?9600:0
  const x=new Float32Array(Math.max(48000,ini+n+4800))
  let seed=1
  const ruido=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**31-1)
  for(let i=0;i<x.length;i++){
    if(i>=ini && i<ini+n){
      if(coder==='floor') x[i]=ruido()*Math.sqrt(3)*10**(-90/20)
      continue
    }
    const j=i<ini?i:i-ini-n
    const s=Math.sin(2*Math.PI*220*j/48000)
    const v=t==='tono'?s:t==='ruido'?ruido():t==='cuadrada'?Math.sign(s):
      t==='voz'?Math.exp(-(j%400)/75)*Math.sin(j*Math.PI/40):
      t==='clic'?+(j===(r?240:0)):Math.max(-1,Math.min(1,4*s))
    x[i]=a*v*(r?Math.min(1,j/480):1)
  }
  return Buffer.from(x.buffer)
}
let total=0,cuelgues=0,errores=0
for(const c of casos){
  if(Date.now()>Date.parse(inicio)+1150000) break
  const b=crear(...c)
  try{
    await proceso('aac',['-v','error','-f','f32le','-ar','48000','-ac','1','-i','pipe:0',...args,'-f','null','-'],
      {...opts(),cuadros:{total:1,dibujar:()=>b}})
  }catch(e){
    if(e.pid) assert.throws(()=>process.kill(e.pid,0),{code:'ESRCH'})
    if(e.codigo==='CANCELADO'){cuelgues++;console.log('HANG',id,...c)}
    else {console.log('ERROR',id,e.message);errores++;break}
  }
  total++
  if(total%100===0) console.log('STEP',id,total,cuelgues)
}
console.log('RESULT',id,total,cuelgues,errores)
