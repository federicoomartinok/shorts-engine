// Temporary probe for issue 89, to be removed: it reports and never fails.
// Still images at the end of a zoom punch, correct and with real faults, then encoded.
import { statSync,writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { crc32,deflateSync } from 'node:zlib'
import { createCanvas,ImageData } from '@napi-rs/canvas'
import { chequear } from '../src/index.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { comparar,diferencias,firmar,lector,vecinos,CELDAS,DISTINTO } from '../src/firma.mjs'
import { componer } from '../src/componer.mjs'
import { FORMATOS } from '../src/formatos.mjs'
import { modoAAC,proceso } from '../src/proceso.mjs'
import { verificar,vistas } from '../src/verificar.mjs'
import { hash } from '../scripts/reglas.mjs'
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
const SKIP=',no-fast-pskip=1,no-dct-decimate=1'
// Only some frames change. last is the last step of the zoom that the order rule compares,
// and end the frame where the zoom is over. In x264, a zone sets the quantizer of P frames
// and of a key frame that follows another one, not of B frames or of a lone key frame, and it
// ignores the deadzones.
const SETTINGS={
  today:()=>({}),
  // A key frame on that step, or on the last three frames of the zoom.
  key1:({last})=>({keys:[last]}),
  key3:({end})=>({keys:[end-2,end-1,end]}),
  // A low quantizer and no skipped blocks around that step.
  zone:({last})=>({zone:(last-1)+','+(last+3)+',q=10'+SKIP}),
  // Two key frames in a row, so that the second one takes the quantizer of the zone.
  both:({last})=>({keys:[last-1,last],zone:(last-1)+','+(last+1)+',q=12'+SKIP}),
  // Whole video without B frames, only as a reference.
  nob:()=>({params:':bframes=0'}),
  // To see which options of a zone do something.
  zoneq:({last})=>({zone:(last-1)+','+(last+3)+',q=10'}),
  zonedead:({last})=>({zone:(last-1)+','+(last+3)+',q=10'+SKIP+',deadzone-inter=0,deadzone-intra=0'})
}
const video=(o)=>['-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709',
  '-color_trc','bt709','-color_range','tv','-c:v','libx264','-preset','veryfast','-threads:v','4','-crf','16',
  '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709:'+TODAY+(o.params ?? '')+(o.zone ? ':zones='+o.zone : ''),
  ...(o.keys ? ['-force_key_frames','expr:'+o.keys.map(n=>'eq(n,'+n+')').join('+')] : [])]
const input=(format,fps)=>['-hide_banner','-benchmark','-y','-f','rawvideo','-pix_fmt','rgba',
  '-s',FORMATOS[format].ancho+'x'+FORMATOS[format].alto,'-r',''+fps,'-i','pipe:0']
async function see(mp4,format) {
  const seen=[]
  await vistas(mp4,format,b=>seen.push(Buffer.from(b)))
  return seen
}
async function encode(dir,format,fps,setting,total,draw,at) {
  const mp4=dir+'/v.mp4'
  const {log}=await proceso('CODIFICADOR',[...input(format,fps),...video(SETTINGS[setting](at)),mp4],{cuadros:{total,dibujar:draw}})
  // CPU time, because the machine runs other tests at the same time.
  const cpu=[...log.matchAll(/[us]time=([\d.]+)s/g)].reduce((s,m)=>s+ +m[1],0)
  return {mp4,cpu,seen:await see(mp4,format),kb:Math.round(statSync(mp4).size/1024),said:log.split('\n').filter(l=>/zone|error|invalid|unknown/i.test(l))}
}
// The type and the bytes of each frame, in the order they are shown.
async function types(mp4) {
  const {datos}=await proceso('sondeo',['-v','error','-select_streams','v','-show_entries','frame=pict_type,key_frame,pkt_size','-of','json',mp4],{bin:'ffprobe'})
  return JSON.parse(datos).frames.map(f=>[f.pict_type+(f.key_frame ? '*' : ''),+f.pkt_size])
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

// The drawn frames of a still image from the start of the zoom to the frame after it.
async function draw(dir,id) {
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
  return {raw,fps,format,w,h,end,keep,near,own}
}
export async function still(t,dir,id,plan) {
  const {raw,fps,format,w,h,end,keep,near,own}=await draw(dir,id)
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
      const order=orders[fault], {seen,cpu,kb,said}=await encode(dir,format,fps,setting,N,f=>raw[frames[order[f]]],{last,end:lead+end})
      const list=[]
      for(const [f,j] of pairs) {
        const all=measures(refs[f],refs[j],seen,f,j,0)
        // The pairs that main rejects or almost, and the one the fault is about.
        if(all[1]<.45 && !(f===last && j===last-1)) continue
        list.push([f-lead,j-lead,worst(frames[f],frames[j]),order[f]-f,...all,...measures(refs[f],refs[j],seen,f,j,2)])
      }
      const rms=r3(Math.max(...refs.slice(lead).map((r,n)=>diferencias(r,seen[n+lead],columns)[0])))
      t.diagnostic('@'+JSON.stringify({id,setting,kind,fault,result:judge(refs,seen,format,fps,[]),last:last-lead,rms,cpu:r3(cpu),kb,...(said.length && {said}),pairs:list}))
    }
  }
}

const raw=async(mp4,filter,pix)=>(await proceso('look',['-v','error','-i',mp4,'-vf',filter,'-fps_mode','passthrough','-f','rawvideo','-pix_fmt',pix,'-'])).datos
const LOOK=['today','key1','key3','zone','both']
// How the picture looks around that step, with a correct video: the error of each frame
// against its drawing, how much it changes from the frame before, and a crop to look at.
export async function look(t,dir,id) {
  const {raw:frames,fps,format,w,h,end,keep}=await draw(dir,id), N=Math.round(fps*.8), signs=frames.map(b=>firmar(b,w))
  const last=[end,end-1,end-2].find(f=>signs[f].subarray(0,CELDAS).some((v,i)=>Math.abs(v-signs[f-1][i])>DISTINTO))
  const luma=b=>{ const y=new Uint8Array(w*h); for(let i=0,k=0;i<y.length;i++,k+=4) y[i]=Math.round(16+219*(.2126*b[k]+.7152*b[k+1]+.0722*b[k+2])/255); return y }
  const from=last-3, count=8, drawn=Array.from({length:count},(_,n)=>luma(frames[Math.min(from+n,keep)]))
  const cw=300, ch=200, sheet=createCanvas(cw*5,ch*LOOK.length*2), x=sheet.getContext('2d')
  let first
  for(const [row,setting] of [...LOOK,'zoneq','zonedead'].entries()) {
    const {mp4,seen,kb}=await encode(dir,format,fps,setting,N,f=>frames[Math.min(f,keep)],{last,end})
    const list=await types(mp4), between='select=between(n\\,'+from+'\\,'+(from+count-1)+')'
    const y=await raw(mp4,between+',extractplanes=y','gray'), error=[], change=[]
    for(let n=0;n<count;n++) {
      let e=0,c=0,d=0
      for(let i=0,o=n*w*h;i<w*h;i++) {
        e+=(y[o+i]-drawn[n][i])**2
        if(n) { c+=Math.abs(y[o+i]-y[o+i-w*h]); d+=Math.abs(drawn[n][i]-drawn[n-1][i]) }
      }
      error.push(r3(10*Math.log10(255*255/(e/(w*h)))))
      if(n) change.push([r3(c/(w*h)),r3(d/(w*h))])
    }
    t.diagnostic('%'+JSON.stringify({id,setting,last,kb,from,psnr:error,change,types:list.slice(from,from+count),keys:list.flatMap((l,n)=>l[0].includes('*') ? [n] : []),
      sameAsToday:first ? seen.every((v,n)=>v.equals(first[n])) : undefined,hash:hash(Buffer.concat(seen)).slice(0,12)}))
    first??=seen
    if(row>=LOOK.length) continue
    // Two rows: the picture in a corner, and its change from the frame before, eight times larger.
    const crop=await raw(mp4,between+',crop='+cw+':'+ch+':0:0','rgba'), size=cw*ch*4
    for(let n=1;n<=5;n++) {
      const now=crop.subarray(n*size,(n+1)*size), before=crop.subarray((n-1)*size,n*size)
      x.putImageData(new ImageData(new Uint8ClampedArray(now),cw,ch),(n-1)*cw,row*2*ch)
      x.putImageData(new ImageData(Uint8ClampedArray.from(now,(v,i)=>i%4===3 ? 255 : 128+8*(v-before[i])),cw,ch),(n-1)*cw,(row*2+1)*ch)
    }
  }
  const text=sheet.encodeSync('jpeg',70).toString('base64')
  for(let i=0;i*6000<text.length;i++) t.diagnostic('&'+id+' '+i+' '+text.slice(i*6000,(i+1)*6000))
}

// The engine renders two shots with the zoom punch. The same video is encoded again with
// the frames of each setting and goes through the whole verification of the MP4.
export async function whole(t,dir,id) {
  const {format,fps,w,h,end}=await draw(dir,id)
  const plane=imagen=>({imagen,modo:'llena',centro:{x:.5,y:.5},transicion:'golpe'})
  const [l]=await chequear({version:1,fps,total:0,salidas:[{id:'s',formato:format,zonas:[{nombre:'z',arriba:0,derecha:0,abajo:0,izquierda:0}]}],
    escenas:[{id:'e',anim:'imagen',voz:[],ventana:96000,parametros:{planos:[plane('p'),plane('p')]}}]},{imagenes:{p:dir+'/p.png'},palabras:{}})
  await componer(l,dir,{})
  const aac=await modoAAC(), engine=dir+'/salida.part.mp4', signs=[], reader=lector(dir+'/firmas.bin')
  for(let f=0;f<l.cuadros;f++) signs.push(Buffer.from(reader.siguiente()))
  reader.cerrar()
  // The second shot starts at half of the scene.
  const ends=[end,l.cuadros/2+end], lasts=ends.map(e=>[e,e-1,e-2].find(f=>signs[f].subarray(0,CELDAS).some((v,i)=>Math.abs(v-signs[f-1][i])>DISTINTO)))
  const check=async(name,mp4,keys)=>{
    let result='approved'
    try { await verificar(mp4,dir) } catch(e) { result=(e.codigo ?? '')+' '+e.message.slice(0,120) }
    // Seeking to a forced frame has to show the same picture as playing up to it.
    const seen=await see(mp4,format), jumps=[]
    for(const f of keys) {
      const one=[]
      await proceso('firmas',['-hide_banner','-ss',''+(f/fps),'-i',mp4,'-an','-frames:v','1','-vf','scale='+w/8+':'+h/8+':flags=area:in_h_chr_pos=128:in_v_chr_pos=128,format=yuv444p',
        '-f','rawvideo','-'],{bloque:3*CELDAS,recibir:b=>one.push(Buffer.from(b))})
      jumps.push([f,!!one[0]?.equals(seen[f])])
    }
    t.diagnostic('$'+JSON.stringify({id,name,result,kb:Math.round(statSync(mp4).size/1024),lasts,keys:(await types(mp4)).flatMap((x,n)=>x[0].includes('*') ? [n] : []),jumps}))
  }
  await check('engine',engine,[])
  const render=dibujante(l)
  for(const setting of LOOK.slice(1)) {
    const parts=lasts.map((last,n)=>SETTINGS[setting]({last,end:ends[n]})), keys=parts.flatMap(p=>p.keys ?? [])
    const o={...(keys.length && {keys}),...(parts[0].zone && {zone:parts.map(p=>p.zone).join('/')})}, mp4=dir+'/w.mp4'
    const [,,,...rest]=input(format,fps)
    await proceso('CODIFICADOR',['-hide_banner','-y',...rest,'-i',dir+'/mezcla.wav',...video(o),'-c:a','aac',...aac,'-b:a','192k','-ar','48000',
      '-metadata','comment='+l.corrida,'-movie_timescale','48000',mp4],
    {cuadros:{total:l.cuadros,preparar:f=>render.preparar(l.escenas[0],f),dibujar:f=>render.dibujar(f).data()}})
    await check(setting,mp4,keys)
  }
  await render.cerrar()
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
