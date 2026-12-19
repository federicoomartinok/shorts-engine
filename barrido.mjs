import { setPriority } from 'node:os'
import { mkdirSync,writeFileSync } from 'node:fs'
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
if(coder==='stereo') args.push('-ac','2')
else if(coder==='abr') args.push('-aac_rc','abr')
else if(!['nmr','floor'].includes(coder)) args.push('-aac_coder',coder)
const opts=()=>({signal:AbortSignal.timeout(5000)})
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
mkdirSync('build',{recursive:true})
function wav(b,f32){
  const n=b.length/4,w=f32?4:2
  const out=Buffer.alloc(44+n*w)
  out.write('RIFF');out.writeUInt32LE(36+n*w,4);out.write('WAVEfmt ',8);out.writeUInt32LE(16,16)
  out.writeUInt16LE(f32?3:1,20);out.writeUInt16LE(1,22);out.writeUInt32LE(48000,24)
  out.writeUInt32LE(48000*w,28);out.writeUInt16LE(w,32);out.writeUInt16LE(8*w,34)
  out.write('data',36);out.writeUInt32LE(n*w,40)
  if(f32) b.copy(out,44)
  else for(let i=0;i<n;i++) out.writeInt16LE(Math.round(b.readFloatLE(i*4)*32767),44+i*2)
  writeFileSync('build/in.wav',out)
}
const mp4='build/out.mp4'
function encode(p,args){
  const a=p==='faststart'?args.filter((_,i)=>i!==4&&i!==5):args
  const filter=p==='loudnorm'?['-af','loudnorm=I=-14:TP=-1.5:LRA=11']:[]
  const extra=p==='faststart'?['-movflags','+faststart']:p==='loudnorm'?['-shortest']:['-movie_timescale','48000']
  return proceso('aac',['-v','error','-y','-i','build/in.wav',...filter,...a,...extra,mp4],opts())
}
function spectrum(x){
  const power=[0,0,0,0],N=4096
  for(let offset=0;offset+N<=x.length;offset+=N){
    const re=new Float64Array(N),im=new Float64Array(N)
    for(let i=0,j=0;i<N;i++){
      re[j]=x[offset+i]*(1-Math.cos(2*Math.PI*i/N))/2
      let bit=N>>1
      while(bit && (j&bit)){j^=bit;bit>>=1}
      j^=bit
    }
    for(let n=2;n<=N;n*=2)for(let i=0;i<N;i+=n)for(let k=0;k<n/2;k++){
      const u=i+k,v=u+n/2,t=-2*Math.PI*k/n
      const a=re[v]*Math.cos(t)-im[v]*Math.sin(t),b=re[v]*Math.sin(t)+im[v]*Math.cos(t)
      re[v]=re[u]-a;im[v]=im[u]-b;re[u]+=a;im[u]+=b
    }
    for(let k=0;k*48000/N<16000;k++){
      const f=k*48000/N
      power[f<300?0:f<3400?1:f<8000?2:3]+=re[k]**2+im[k]**2
    }
  }
  return power
}
async function medir(label,x,a){
  wav(Buffer.from(x.buffer),true)
  await encode('demo',a)
  const {datos}=await proceso('ffprobe',['-v','error','-show_entries','packet=size','-of','csv=p=0',mp4],{...opts(),bin:'ffprobe'})
  const bytes=datos.toString().split(/\r?\n/).reduce((s,n)=>s+(parseInt(n)||0),0)
  const {datos:pcm}=await proceso('decode',['-v','error','-i',mp4,'-f','f32le','-'],opts())
  const stereo=a.includes('-ac')
  assert.ok(pcm.length>=x.length*(stereo?8:4))
  for(const canal of stereo?['L','R','avg','sum']:['M']){
    const err=new Float32Array(x.length),b=bandas(),pares=new Float32Array(2*VENTANA)
    for(let i=0;i<x.length;i++){
      const l=pcm.readFloatLE(i*(stereo?8:4)),r=stereo?pcm.readFloatLE(i*8+4):l
      const y=canal==='L'?l:canal==='R'?r:canal==='sum'?(l+r)/Math.SQRT2:(l+r)/2
      err[i]=y-x[i]
      pares[(i%VENTANA)*2]=y;pares[(i%VENTANA)*2+1]=x[i]
      if((i+1)%VENTANA===0) b.medir(pares)
    }
    const power=spectrum(x)
    console.log('QUALITY',id,label,canal,bytes,bytes*384/x.length,...b.maximos,
      ...spectrum(err).map((e,i)=>(10*Math.log10(power[i]/e)).toFixed(2)))
  }
}
async function calidad(){
  const [l]=await revisar(solo('horizontal'),{marcas:MARCAS_DEMO})
  const mix=await mezclar(l,'build',opts())
  const {datos}=await proceso('decode',['-v','error','-i',mix,'-f','f32le','-'],opts())
  await medir('demo',new Float32Array(datos.buffer,datos.byteOffset,576000),args)
  let seed=1
  const x=Float32Array.from({length:480000},(_,i)=>{
    const t=i/48000,p=2*Math.PI*(160*t+3*Math.sin(5*t))
    const noise=((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**31-1)
    return .003*noise+.34*(.55+.45*Math.sin(24*t))*(Math.sin(p)+.5*Math.sin(2*p)+.25*Math.sin(5*p)+.12*Math.sin(15*p)+.05*Math.sin(30*p)+.02*Math.sin(65*p))
  })
  for(const kb of new Set([k,'192','160','128'])) {
    const a=args.slice();a[3]=kb+'k'
    try{await medir('voice'+kb,x,a)}catch(e){console.log('ERROR',id,kb,e.message)}
  }
}
try{await calidad()}catch(e){console.log('ERROR',id,e.message)}
const limite=Date.parse(inicio)+1160000
const projects=['demo','faststart','loudnorm']
async function intentar(p,a){
  try{await encode(p,a);return 0}
  catch(e){
    if(e.pid) assert.throws(()=>process.kill(e.pid,0),{code:'ESRCH'})
    if(e.codigo==='CANCELADO')return 1
    throw e
  }
}
if(id==='stereo-192')for(const p of projects)for(const n of [14400,1024,4800]){
  wav(crear(n,.75,0,'tono',false),p==='demo')
  console.log('BASE',p,n,await intentar(p,args.slice(0,6)))
}
const stats=projects.map(()=>[0,0,0,0])
for(const c of casos){
  if(Date.now()>limite-45000) break
  const b=crear(...c)
  for(const [i,p] of projects.entries()){
    wav(b,p==='demo')
    let n=0
    for(let j=0;j<3;j++)n+=await intentar(p,args)
    stats[i][n]++
    if(n)console.log('HANG',id,p,n,...c)
  }
}
console.log('RESULT',id,JSON.stringify(stats))
