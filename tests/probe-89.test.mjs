// Temporary probe for issue 89, to be removed: it reports and never fails.
// Still images at the end of a zoom punch, correct and with real faults, then encoded.
import test from 'node:test'
import { writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { crc32,deflateSync } from 'node:zlib'
import { createCanvas,ImageData } from '@napi-rs/canvas'
import { chequear } from '../src/index.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { comparar,diferencias,firmar,vecinos,CELDAS,DISTINTO } from '../src/firma.mjs'
import { FORMATOS } from '../src/formatos.mjs'
import { proceso } from '../src/proceso.mjs'
import { vistas } from '../src/verificar.mjs'
import { carpeta } from './carpetas.mjs'

setPriority(10)
// Lossless PNG at the fastest level: the default one was the slowest step.
function png(c) {
  const {width:w,height:h}=c, a=c.data(), raw=Buffer.alloc(h*(w*4+1))
  for(let y=0;y<h;y++) a.copy(raw,y*(w*4+1)+1,y*w*4,(y+1)*w*4)
  const chunk=(type,data)=>{
    const b=Buffer.alloc(12+data.length)
    b.writeUInt32BE(data.length); b.write(type,4,'latin1'); data.copy(b,8)
    b.writeUInt32BE(crc32(b.subarray(4,8+data.length)),8+data.length)
    return b
  }
  const head=Buffer.from([0,0,0,0,0,0,0,0,8,6,0,0,0])
  head.writeUInt32BE(w); head.writeUInt32BE(h,4)
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),chunk('IDAT',deflateSync(raw,{level:1})),chunk('IEND',Buffer.alloc(0))])
}
const rng=s=>()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/2**32
// Texture at several scales plus grain; optional hard bars near the edges.
// The texture is linear in amp, so each size and fineness is computed once.
const textures={}
function texture(w,h,fine) {
  return textures[[w,h,fine]]??=(()=>{
    const r=rng(7+fine*100|0), l=new Float32Array(w*h), s=v=>v*v*(3-2*v)
    for(let step=256,k=1;step>=4;step/=2,k*=fine) {
      const a=Math.ceil(w/step)+2,b=Math.ceil(h/step)+2, g=Float32Array.from({length:a*b},()=>r()*2-1)
      const row=new Float32Array(a), cell=new Int32Array(w), mix=new Float32Array(w)
      for(let i=0;i<w;i++) { cell[i]=i/step|0; mix[i]=s(i/step-cell[i]) }
      for(let y=0;y<h;y++) {
        const j=y/step|0, v=s(y/step-j)
        for(let p=0;p<a;p++) row[p]=k*(g[j*a+p]*(1-v)+g[j*a+a+p]*v)
        for(let i=0,o=y*w;i<w;i++) l[o+i]+=row[cell[i]]*(1-mix[i])+row[cell[i]+1]*mix[i]
      }
    }
    return l
  })()
}
function paint(w,h,{amp,fine,grain,bars,seed}) {
  const r=rng(seed), c=createCanvas(w,h), x=c.getContext('2d'), l=texture(w,h,fine)
  const d=new Uint8ClampedArray(w*h*4)
  for(let i=0;i<w*h;i++) { const v=120+amp*l[i]+(r()-.5)*grain; d.set([v+4,v,v-6,255],i*4) }
  x.putImageData(new ImageData(d,w,h),0,0)
  for(let i=0;i<bars;i++) {
    x.fillStyle=i%2?'#f4f4f4':'#101010'
    const e=r()<.5, q=r()*.12
    x.fillRect((e?q:1-q)*w,r()*h,6+r()*20,40+r()*120)
  }
  return c
}
const part=(own,other,seen,min)=>{
  let a=0,b=0,n=0
  for(let i=0;i<CELDAS;i++) { const d=other[i]-own[i]; if(Math.abs(d)>min){a+=(seen[i]-own[i])*d;b+=d*d;n++} }
  return [n,b?a/b:0]
}
// The images with the most faint cells per clear cell, ranked from the references alone.
const CASES={
 "horizontal/60": [
  "a50-f1-g20-b0-z1.37",
  "a50-f1-g20-b0-z1",
  "a30-f1-g20-b40-z1.37",
  "a50-f0.85-g0-b40-z1.37",
  "a50-f1-g20-b40-z1.37",
  "a50-f1-g20-b40-z1",
  "a30-f1-g20-b40-z1",
  "a50-f0.85-g0-b40-z1"
 ],
 "vertical/60": [
  "a30-f1-g20-b40-z1.37",
  "a50-f0.85-g0-b40-z1.37",
  "a15-f0.85-g0-b40-z1.37",
  "a30-f0.62-g8-b40-z1.37",
  "a30-f1-g20-b40-z1",
  "a4-f0.62-g8-b40-z1.37",
  "a50-f0.62-g8-b40-z1.37",
  "a15-f1-g20-b40-z1"
 ],
 "horizontal/30": [
  "a30-f0.85-g0-b0-z1.37",
  "a30-f0.85-g0-b0-z1",
  "a15-f1-g20-b0-z1.37",
  "a50-f0.62-g8-b0-z1",
  "a15-f0.85-g0-b0-z1",
  "a15-f0.85-g0-b0-z1.37",
  "a50-f0.62-g8-b0-z1.37",
  "a8-f1-g20-b0-z1"
 ],
 "vertical/30": [
  "a15-f1-g20-b0-z1.37",
  "a15-f1-g20-b0-z1",
  "a50-f0.62-g8-b0-z1",
  "a15-f0.85-g0-b0-z1",
  "a15-f0.85-g0-b0-z1.37",
  "a50-f0.62-g8-b0-z1.37",
  "a8-f1-g20-b0-z1",
  "a8-f1-g20-b0-z1.37"
 ]
}
const BUDGET=260000

async function measure(t,dir,name,key) {
  const [,amp,fine,grain,bars,size]=name.match(/a(.+)-f(.+)-g(.+)-b(.+)-z(.+)/).map(Number)
  const [format,fps]=[key.split('/')[0],+key.split('/')[1]], {ancho:w,alto:h}=FORMATOS[format]
  writeFileSync(dir+'/p.png',png(paint(Math.round(w*size),Math.round(h*size),{amp,fine,grain,bars,seed:amp+bars+grain})))
  const N=Math.round(fps*.8), end=Math.round(.3*fps), keep=end+1, near=vecinos(fps)
  const [l]=await chequear({version:1,fps,total:0,salidas:[{id:'s',formato:format,zonas:[{nombre:'z',arriba:0,derecha:0,abajo:0,izquierda:0}]}],
    escenas:[{id:'e',anim:'imagen',voz:[],ventana:N*48000/fps,parametros:{imagen:'p',modo:'llena',centro:{x:.5,y:.5},transicion:'golpe'}}]},
  {imagenes:{p:dir+'/p.png'},palabras:{}})
  const d=dibujante(l), refs=[], raw=[]
  for(let f=0;f<N;f++) {
    if(f>keep) { refs[f]=refs[keep]; continue }
    await d.preparar(l.escenas[0],f)
    raw[f]=Buffer.from(d.dibujar(f).data())
    refs[f]=firmar(raw[f],w)
    await new Promise(setImmediate)
  }
  await d.cerrar()
  const pairs=[]
  for(let f=0;f<N;f++) for(let j=Math.max(0,f-near);j<=Math.min(N-1,f+near);j++) {
    let worst=0
    for(let i=0;i<CELDAS;i++) worst=Math.max(worst,Math.abs(refs[f][i]-refs[j][i]))
    if(worst>DISTINTO) pairs.push({f,j,worst})
  }
  const last=Math.max(...pairs.filter(p=>p.f===p.j+1).map(p=>p.f))
  const good=Array.from({length:N},(_,f)=>f)
  const orders={good,repeat:good.with(last,last-1),delay:good.map(f=>f>=last ? f-1 : f),swap:good.with(last,last-1).with(last-1,last)}
  for(const [fault,order] of Object.entries(orders)) {
    const mp4=dir+'/v.mp4', seen=[]
    await proceso('CODIFICADOR',['-hide_banner','-y','-f','rawvideo','-pix_fmt','rgba','-s',w+'x'+h,'-r',''+fps,'-i','pipe:0',
      '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709',
      '-color_trc','bt709','-color_range','tv','-c:v','libx264','-preset','veryfast','-threads:v','4','-crf','16',
      '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709:no-deblock=1',mp4],
    {cuadros:{total:N,dibujar:f=>raw[Math.min(order[f],keep)]}})
    await vistas(mp4,format,b=>seen.push(Buffer.from(b)))
    let i=0, result='accepted'
    const control=comparar({siguiente:()=>refs[i++]},N,w/8,fps,[])
    try { seen.forEach(control.recibir); control.terminar() } catch(e) { result='rejected '+e.codigo+' '+(e.message.match(/cuadro.*/)?.[0] ?? '') }
    t.diagnostic(['#',name,key,fault,result].join(' | '))
    const value=(p,min)=>part(refs[p.f],refs[p.j],seen[p.f],min)
    const rows=pairs.map(p=>({...p,all:value(p,0),clear:value(p,2)})).filter(p=>fault==='good' || order[p.f]===p.j)
    // Frame>neighbor, largest change, cells over two levels / cells that change, value with
    // all cells, value with the clear ones, and the RMS between the two references in luma.
    for(const p of rows.sort((a,b)=>b.all[1]-a.all[1]).filter((p,n)=>!n || fault!=='good' || p.all[1]>=.4).slice(0,6)) t.diagnostic(['=',p.f+'>'+p.j,p.worst,p.clear[0]+'/'+p.all[0],
      'all '+p.all[1].toFixed(3),'clear '+p.clear[1].toFixed(3),'rms '+diferencias(refs[p.f],refs[p.j],w/8)[0].toFixed(2)].join(' | '))
  }
}

test('probe for issue 89',async t=>{
  const start=Date.now(), dir=carpeta(t,'probe-89'), half=process.platform==='win32' ? 1 : 0
  for(let rank=half;rank<8;rank+=2) for(const [key,names] of Object.entries(CASES)) {
    if(!names[rank]) continue
    if(Date.now()-start>BUDGET) { t.diagnostic('no time for '+names[rank]+' '+key); continue }
    try { await measure(t,dir,names[rank],key) } catch(e) { t.diagnostic('! '+names[rank]+' '+key+' '+e.message) }
  }
  t.diagnostic('seconds '+Math.round((Date.now()-start)/1000))
})
