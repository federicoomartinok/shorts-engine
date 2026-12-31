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
// The luma of each cell before rounding it, or rounded to a quarter of a level.
function exact(a,w,steps) {
  const out=new Float64Array(CELDAS)
  let c=0
  for(let y=0;y<CELDAS*64/w;y+=8) for(let x=0;x<w;x+=8) {
    let sum=0
    for(let j=y;j<y+8;j++) for(let i=(j*w+x)*4,to=i+32;i<to;i+=4) sum+=.2126*a[i]+.7152*a[i+1]+.0722*a[i+2]
    const v=16+219*sum/(255*64)
    out[c++]=steps ? Math.round(v*steps)/steps : v
  }
  return out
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
// Ranked from the references alone: the last step of the zoom changes a few cells by four
// levels and thousands by one.
const CASES=[
 "L10-t80-s3-e60-z1.37/horizontal/30",
 "L10-t120-s3-e60-z1/horizontal/30",
 "L10-t120-s3-e60-z1/vertical/30",
 "L40-t40-s3-e60-z1.37/vertical/30",
 "L40-t80-s3-e60-z1/horizontal/30",
 "L10-t80-s8-e60-z1/vertical/30",
 "L10-t40-s8-e60-z1/vertical/30",
 "L40-t40-s3-e60-z1.37/horizontal/30",
 "L10-t80-s3-e60-z1/horizontal/30",
 "L10-t80-s8-e60-z1/horizontal/30",
 "L40-t80-s8-e60-z1/horizontal/30",
 "L10-t40-s3-e60-z1/horizontal/30",
 "L40-t40-s3-e60-z1/vertical/30",
 "L10-t120-s8-e60-z1/vertical/30"
]
// At 60 fps, images from the first run: main accepted a real repeat in the first six.
const SOFT=[["a50-f1-g20-b0-z1.37","horizontal/60"],["a50-f1-g20-b0-z1","horizontal/60"],["a30-f1-g20-b40-z1.37","vertical/60"],
  ["a50-f0.85-g0-b40-z1.37","vertical/60"],["a30-f1-g20-b40-z1","vertical/60"],["a15-f1-g20-b40-z1","vertical/60"],
  ["a50-f0.62-g8-b40-z1.37","vertical/60"],["a15-f0.85-g0-b40-z1.37","vertical/60"],["a15-f1-g20-b0-z1.37","vertical/30"],["a15-f1-g20-b0-z1","vertical/30"]].map(c=>c.join('/'))
const BUDGET=260000

async function measure(t,dir,id) {
  const [name,format,rate]=id.split('/'), fps=+rate, {ancho:w,alto:h}=FORMATOS[format]
  const leafy=name.startsWith('L')
  const o=leafy ? name.match(/L(.+)-t(.+)-s(.+)-e(.+)-z(.+)/).slice(1).map(Number) : name.match(/a(.+)-f(.+)-g(.+)-b(.+)-z(.+)/).slice(1).map(Number)
  const [amp,second,third,fourth,size]=o, W=Math.round(w*size), H=Math.round(h*size), seed=amp+second+third+fourth
  writeFileSync(dir+'/p.png',png(leafy ? leaves(W,H,{amp,fine:.62,n:third===3 ? 20000 : 5000,tone:second,small:third,edge:fourth,seed}) :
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
  const FLAT=raw.push(Buffer.alloc(w*h*4,90))-1, signs=raw.map(b=>firmar(b,w)), fine=raw.map(b=>exact(b,w)), quarter=raw.map(b=>exact(b,w,4))
  // What comes before the shot changes how the encoder spends its bits on it.
  for(const [lead,shown] of leafy ? [[0,keep],[12,FLAT]] : [[0,keep]]) {
    const N=lead+own, frames=Array.from({length:N},(_,f)=>f<lead ? shown : Math.min(f-lead,keep)), refs=frames.map(n=>signs[n])
    const pairs=[]
    for(let f=lead;f<N;f++) for(let j=Math.max(lead,f-near);j<=Math.min(N-1,f+near);j++) {
      let worst=0
      for(let i=0;i<CELDAS;i++) worst=Math.max(worst,Math.abs(refs[f][i]-refs[j][i]))
      if(worst>DISTINTO) pairs.push({f,j,worst})
    }
    const last=Math.max(...pairs.filter(p=>p.f===p.j+1).map(p=>p.f)), good=frames.map((_,f)=>f)
    const orders={good,repeat:good.with(last,last-1),delay:good.map(f=>f>=last ? f-1 : f),swap:good.with(last,last-1).with(last-1,last)}
    for(const [fault,order] of Object.entries(orders)) {
      const mp4=dir+'/v.mp4', seen=[]
      await proceso('CODIFICADOR',['-hide_banner','-y','-f','rawvideo','-pix_fmt','rgba','-s',w+'x'+h,'-r',''+fps,'-i','pipe:0',
        '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709',
        '-color_trc','bt709','-color_range','tv','-c:v','libx264','-preset','veryfast','-threads:v','4','-crf','16',
        '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709:no-deblock=1',mp4],
      {cuadros:{total:N,dibujar:f=>raw[frames[order[f]]]}})
      await vistas(mp4,format,b=>seen.push(Buffer.from(b)))
      let i=0, result='accepted'
      const control=comparar({siguiente:()=>refs[i++]},N,w/8,fps,[])
      try { seen.forEach(control.recibir); control.terminar() } catch(e) { result='rejected '+e.codigo+' '+(e.message.match(/cuadro.*/)?.[0] ?? '') }
      t.diagnostic(['#',id,'lead '+lead+(shown===FLAT ? ' flat' : ''),fault,result].join(' | '))
      const value=(p,min)=>part(refs[p.f],refs[p.j],seen[p.f],min)
      const list=pairs.map(p=>({...p,all:value(p,0),clear:value(p,2),
        fine:part(fine[frames[p.f]],fine[frames[p.j]],seen[p.f],0)[1],quarter:part(quarter[frames[p.f]],quarter[frames[p.j]],seen[p.f],0)[1]})).filter(p=>fault==='good' || order[p.f]===p.j)
      // Frame>neighbor in the shot, largest change, cells over two levels / cells that change,
      // value with all cells, value with the clear ones, and the luma RMS between references.
      for(const p of list.sort((a,b)=>Math.max(b.all[1],b.fine)-Math.max(a.all[1],a.fine)).filter((p,n)=>n<2 || fault!=='good' || p.all[1]>=.4).slice(0,5))
        t.diagnostic(['=',(p.f-lead)+'>'+(p.j-lead),p.worst,p.clear[0]+'/'+p.all[0],'all '+p.all[1].toFixed(3),
          'clear '+p.clear[1].toFixed(3),'exact '+p.fine.toFixed(3),'quarter '+p.quarter.toFixed(3),'rms '+diferencias(refs[p.f],refs[p.j],w/8)[0].toFixed(2)].join(' | '))
    }
  }
}

test('probe for issue 89',async t=>{
  const start=Date.now(), dir=carpeta(t,'probe-89'), half=process.platform==='win32' ? 1 : 0
  for(const id of [...CASES,...SOFT].filter((_,n)=>n%2===half)) {
    if(Date.now()-start>BUDGET) { t.diagnostic('no time for '+id); continue }
    try { await measure(t,dir,id) } catch(e) { t.diagnostic('! '+id+' '+e.message) }
  }
  t.diagnostic('seconds '+Math.round((Date.now()-start)/1000))
})
