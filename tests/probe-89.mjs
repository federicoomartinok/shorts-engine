// Temporary probe for issue 89, to be removed: it reports and never fails.
// Still images at the end of a zoom punch, correct and with real faults, then encoded.
import { statSync,writeFileSync } from 'node:fs'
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
// Leaves: many small high contrast shapes over a softer texture, drawn at full size.
function leaves(w,h,{amp,fine,n,tone,small,edge,seed}) {
  const c=paint(w,h,{amp,fine,grain:0,bars:0,seed}), x=c.getContext('2d'), r=rng(seed)
  const dot=(px,py,v,a,b)=>{ x.fillStyle='rgb('+[v,v,v]+')'; x.beginPath(); x.ellipse(px,py,a,b,r()*3,0,7); x.fill() }
  for(let i=0;i<n;i++) dot(r()*w,r()*h,120+(r()*2-1)*tone|0,small+r()*small*2,small/2+r()*small)
  // Hard shapes in the corners, where the zoom moves the most.
  for(let i=0;i<edge;i++) { const u=r()*.12,v=r()*.12; dot((r()<.5?u:1-u)*w,(r()<.5?v:1-v)*h,r()<.5?0:255,6+r()*14,6+r()*14) }
  return c
}
// The images of the second run, and others that were never looked at: limits are chosen
// with the first and tried on the second.
export const TRAIN=[
 "L40-t120-s3-e60-z1.37/horizontal/30",
 "L10-t80-s3-e60-z1.37/horizontal/30",
 "L10-t120-s3-e60-z1/horizontal/30",
 "L10-t120-s3-e60-z1/vertical/30",
 "L40-t40-s3-e60-z1.37/vertical/30",
 "L40-t80-s3-e60-z1/horizontal/30",
 "L40-t120-s3-e60-z1/vertical/30",
 "L10-t80-s8-e60-z1/vertical/30",
 "L10-t40-s8-e60-z1/vertical/30",
 "L40-t40-s3-e60-z1.37/horizontal/30",
 "L10-t80-s3-e60-z1/horizontal/30",
 "L10-t80-s8-e60-z1/horizontal/30",
 "L40-t80-s8-e60-z1/horizontal/30",
 "L10-t40-s3-e60-z1/horizontal/30",
 "L40-t120-s8-e60-z1/horizontal/30",
 "L40-t40-s3-e60-z1/vertical/30",
 "L40-t120-s8-e60-z1/vertical/30",
 "L10-t120-s8-e60-z1/vertical/30"
]
export const TEST=[
 "L5-t100-s5-e50-z1/horizontal/30",
 "L30-t70-s10-e50-z1/horizontal/30",
 "L20-t100-s4-e90-z1.2/horizontal/30",
 "L5-t60-s3-e90-z1.2/horizontal/30",
 "L20-t100-s4-e50-z1/vertical/30",
 "L5-t100-s5-e50-z1/vertical/30",
 "L20-t100-s4-e50-z1.2/vertical/30",
 "L30-t70-s10-e50-z1/vertical/30",
 "L5-t60-s3-e90-z1/vertical/60",
 "L25-t60-s6-e90-z1/horizontal/60",
 "L25-t100-s6-e90-z1/horizontal/60",
 "L15-t140-s6-e90-z1/horizontal/60",
 "L15-t140-s6-e90-z1/vertical/60",
 "L40-t120-s3-e60-z1/vertical/60"
]
// At 60 fps, images from the first run: main accepted a real repeat in the first six.
export const SOFT=[["a50-f1-g20-b0-z1.37","horizontal/60"],["a50-f1-g20-b0-z1","horizontal/60"],["a30-f1-g20-b40-z1.37","vertical/60"],
  ["a50-f0.85-g0-b40-z1.37","vertical/60"],["a30-f1-g20-b40-z1","vertical/60"],["a15-f1-g20-b40-z1","vertical/60"],
  ["a50-f0.62-g8-b40-z1.37","vertical/60"],["a15-f0.85-g0-b40-z1.37","vertical/60"],["a15-f1-g20-b0-z1.37","vertical/30"],["a15-f1-g20-b0-z1","vertical/30"]].map(c=>c.join('/'))

const TODAY='no-deblock=1'
// Against skipped blocks, against small residuals rounded to nothing, without the cheaper
// B-frames, and simply more bits.
const SKIP=TODAY+':no-fast-pskip=1:no-dct-decimate=1', DEAD=SKIP+':deadzone-inter=2:deadzone-intra=2'
export const SETTINGS={today:[TODAY,16],skip:[SKIP,16],dead:[DEAD,16],deadnob:[DEAD+':bframes=0',16],crf12:[TODAY,12]}

async function encode(dir,format,fps,setting,total,draw) {
  const [params,crf]=SETTINGS[setting], {ancho:w,alto:h}=FORMATOS[format], mp4=dir+'/v.mp4', seen=[]
  const {log}=await proceso('CODIFICADOR',['-hide_banner','-benchmark','-y','-f','rawvideo','-pix_fmt','rgba','-s',w+'x'+h,'-r',''+fps,'-i','pipe:0',
    '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709',
    '-color_trc','bt709','-color_range','tv','-c:v','libx264','-preset','veryfast','-threads:v','4','-crf',''+crf,
    '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709:'+params,mp4],{cuadros:{total,dibujar:draw}})
  await vistas(mp4,format,b=>seen.push(Buffer.from(b)))
  // CPU time, because the machine runs other tests at the same time.
  const cpu=[...log.matchAll(/[us]time=([\d.]+)s/g)].reduce((s,m)=>s+ +m[1],0)
  return {seen,cpu,kb:Math.round(statSync(mp4).size/1024)}
}
function judge(refs,seen,format,fps,scenes) {
  let i=0
  const control=comparar({siguiente:()=>refs[i++]},refs.length,FORMATOS[format].ancho/8,fps,scenes)
  try { seen.forEach(control.recibir); control.terminar(); return 'ok' } catch(e) { return e.codigo+' '+(e.datos?.cuadro ?? e.message.match(/cuadro (\d+)/)?.[1]) }
}
const r3=v=>+v.toFixed(3)
// For a pair, over the cells that change between its references by more than min:
// all: how far the frame is from its own reference toward the neighbor's, as main measures it.
// move: how much the decoded picture changed from the neighbor to the frame, 1 being the
// expected change and 0 a repeat. after: the same change, but found on the other side.
// power: the size of that change in any direction, against the expected one.
function measures(own,other,seen,f,j,min) {
  const v=seen[f], n=seen[j], next=seen[f+Math.sign(f-j)] ?? v
  let size=0,all=0,move=0,after=0,power=0,cells=0
  for(let i=0;i<CELDAS;i++) {
    const d=other[i]-own[i]
    if(d<=min && d>=-min) continue
    cells++
    size+=d*d
    all+=(v[i]-own[i])*d
    move+=(n[i]-v[i])*d
    after+=(v[i]-next[i])*d
    power+=(n[i]-v[i])**2
  }
  return [cells,...[all,move,after,power].map(x=>r3(x/size))]
}

export async function still(t,dir,id,plan) {
  const [name,format,rate]=id.split('/'), fps=+rate, {ancho:w,alto:h}=FORMATOS[format], leafy=name.startsWith('L')
  const o=(leafy ? name.match(/L(.+)-t(.+)-s(.+)-e(.+)-z(.+)/) : name.match(/a(.+)-f(.+)-g(.+)-b(.+)-z(.+)/)).slice(1).map(Number)
  const [amp,second,third,fourth,size]=o, W=Math.round(w*size), H=Math.round(h*size)
  writeFileSync(dir+'/p.png',png(leafy ? leaves(W,H,{amp,fine:.62,n:third<5 ? 20000 : 5000,tone:second,small:third,edge:fourth,seed:amp+second+third+fourth}) :
    paint(W,H,{amp,fine:second,grain:third,bars:fourth,seed:amp+fourth+third})))
  const end=Math.round(.3*fps), keep=end+1, near=vecinos(fps), own=Math.round(fps*.8)
  const [l]=await chequear({version:1,fps,total:0,salidas:[{id:'s',formato:format,zonas:[{nombre:'z',arriba:0,derecha:0,abajo:0,izquierda:0}]}],
    escenas:[{id:'e',anim:'imagen',voz:[],ventana:own*48000/fps,parametros:{imagen:'p',modo:'llena',centro:{x:.5,y:.5},transicion:'golpe'}}]},
  {imagenes:{p:dir+'/p.png'},palabras:{}})
  const d=dibujante(l), raw=[]
  for(let f=0;f<=keep;f++) {
    await d.preparar(l.escenas[0],f)
    raw[f]=Buffer.from(d.dibujar(f).data())
    await new Promise(setImmediate)
  }
  await d.cerrar()
  const FLAT=raw.push(Buffer.alloc(w*h*4,90))-1, signs=raw.map(b=>firmar(b,w)), columns=w/8
  const far=new Map()
  const worst=(a,b)=>{
    const key=a<b ? a+' '+b : b+' '+a
    if(!far.has(key)) { let m=0; for(let i=0;i<CELDAS;i++) m=Math.max(m,Math.abs(signs[a][i]-signs[b][i])); far.set(key,m) }
    return far.get(key)
  }
  for(const [setting,kind,faults] of plan) {
    const [lead,shown]={none:[0,keep],flat:[12,FLAT],same:[12,keep],odd:[13,keep]}[kind], N=lead+own
    const frames=Array.from({length:N},(_,f)=>f<lead ? shown : Math.min(f-lead,keep)), refs=frames.map(n=>signs[n]), pairs=[]
    for(let f=lead;f<N;f++) for(let j=Math.max(lead,f-near);j<=Math.min(N-1,f+near);j++) if(worst(frames[f],frames[j])>DISTINTO) pairs.push([f,j])
    const last=Math.max(...pairs.filter(([f,j])=>f===j+1).map(([f])=>f)), good=frames.map((_,f)=>f)
    const orders={good,repeat:good.with(last,last-1),delay:good.map(f=>f>=last ? f-1 : f),swap:good.with(last,last-1).with(last-1,last),
      // The same delay, but it starts earlier: at the second frame, or in the slow part.
      early:good.map(f=>f>lead ? f-1 : f),late:good.map(f=>f>=last-3 ? f-1 : f)}
    for(const fault of faults) {
      const order=orders[fault], {seen,cpu,kb}=await encode(dir,format,fps,setting,N,f=>raw[frames[order[f]]])
      const list=[]
      for(const [f,j] of pairs) {
        const all=measures(refs[f],refs[j],seen,f,j,0)
        // The pairs that main rejects or almost, and the one the fault is about.
        if(all[1]<.45 && !(f===last && j===last-1)) continue
        list.push([f-lead,j-lead,worst(frames[f],frames[j]),order[f]-f,...all,...measures(refs[f],refs[j],seen,f,j,2)])
      }
      const rms=r3(Math.max(...refs.slice(lead).map((r,n)=>diferencias(r,seen[n+lead],columns)[0])))
      t.diagnostic('@'+JSON.stringify({id,setting,kind,fault,result:judge(refs,seen,format,fps,[]),last:last-lead,rms,cpu:r3(cpu),kb,pairs:list}))
    }
  }
}

// Ordinary videos, only for the cost of each setting: a slow zoom, a hand-held pan with
// grain, and a flat drawing that moves.
export async function ordinary(t,dir,format) {
  const {ancho:w,alto:h}=FORMATOS[format], N=45, fps=30, c=createCanvas(w,h), x=c.getContext('2d')
  const W=Math.round(w*1.2), H=Math.round(h*1.2), photo=leaves(W,H,{amp:40,fine:.7,n:3000,tone:90,small:12,edge:0,seed:5})
  const grain=paint(512,512,{amp:1,fine:.5,grain:60,bars:0,seed:9})
  const VIDEOS={
    zoom(f) { const k=1+f*.0007; x.drawImage(photo,(w-W*k)/2,(h-H*k)/2,W*k,H*k) },
    clip(f) {
      x.drawImage(photo,-60-f*1.7+6*Math.sin(f*.9),-50+5*Math.sin(f*.7))
      x.globalAlpha=.12
      for(let a=-(f*197%512);a<w;a+=512) for(let b=-(f*131%512);b<h;b+=512) x.drawImage(grain,a,b)
      x.globalAlpha=1
    },
    flat(f) {
      x.fillStyle='#103050'; x.fillRect(0,0,w,h)
      x.fillStyle='#f0c040'; x.fillRect(w*.1+f*9,h*.3,w*.2,h*.1)
      x.fillStyle='#e8f0f8'; x.beginPath(); x.arc(w*.6,h*.7-f*6,w*.1,0,7); x.fill()
    }
  }
  for(const [name,paintFrame] of Object.entries(VIDEOS)) for(const setting of Object.keys(SETTINGS)) {
    const refs=[]
    const {seen,cpu,kb}=await encode(dir,format,fps,setting,N,f=>{ paintFrame(f); const b=Buffer.from(c.data()); refs[f]=firmar(b,w); return b })
    const rms=r3(Math.max(...refs.map((r,n)=>diferencias(r,seen[n],w/8)[0])))
    t.diagnostic('@'+JSON.stringify({id:name+'/'+format,setting,fault:'ordinary',result:judge(refs,seen,format,fps,[{id:'e',inicio:0,fin:N,movimiento:true}]),rms,cpu:r3(cpu),kb,pairs:[]}))
  }
}

export async function probe(t,jobs) {
  const start=Date.now(), dir=carpeta(t,'probe-89')
  for(const [name,run] of jobs) {
    if(Date.now()-start>270000) { t.diagnostic('no time for '+name); continue }
    try { await run(dir) } catch(e) { t.diagnostic('! '+name+' '+e.message) }
  }
  t.diagnostic('seconds '+Math.round((Date.now()-start)/1000))
}
// Linux and Windows take half of the cases each.
export const half=list=>list.filter((_,n)=>n%2===(process.platform==='win32' ? 1 : 0))
