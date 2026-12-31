// Still images made by code whose zoom punch ends in a step that is hard to order: a few
// cells change by four levels and thousands by one.
import { createCanvas,ImageData } from '@napi-rs/canvas'
import { chequear } from '../src/index.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { FORMATOS } from '../src/formatos.mjs'
import { comparar,firmar } from '../src/firma.mjs'
import { proceso } from '../src/proceso.mjs'
import { vistas } from '../src/verificar.mjs'

const random=s=>()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/2**32
const smooth=v=>v*v*(3-2*v)

// Detail of every size, some grain and, with bars, hard shapes near the sides.
export function texture(w,h,{amp,fine,grain=0,bars=0,seed}) {
  const light=new Float32Array(w*h), r=random(7+fine*100|0), g=random(seed)
  for(let step=256,k=amp;step>=4;step/=2,k*=fine) {
    const a=Math.ceil(w/step)+2, b=Math.ceil(h/step)+2, net=Float32Array.from({length:a*b},()=>r()*2-1), row=new Float32Array(a)
    for(let y=0;y<h;y++) {
      const j=y/step|0, v=smooth(y/step-j)
      for(let p=0;p<a;p++) row[p]=k*(net[j*a+p]*(1-v)+net[j*a+a+p]*v)
      for(let x=0;x<w;x++) {
        const p=x/step|0, u=smooth(x/step-p)
        light[y*w+x]+=row[p]*(1-u)+row[p+1]*u
      }
    }
  }
  const data=new Uint8ClampedArray(w*h*4), canvas=createCanvas(w,h), ctx=canvas.getContext('2d')
  for(let i=0;i<w*h;i++) {
    const v=120+light[i]+(g()-.5)*grain
    data.set([v+4,v,v-6,255],i*4)
  }
  ctx.putImageData(new ImageData(data,w,h),0,0)
  for(let i=0;i<bars;i++) {
    ctx.fillStyle=i%2 ? '#f4f4f4' : '#101010'
    const left=g()<.5, x=g()*.12
    ctx.fillRect((left ? x : 1-x)*w,g()*h,6+g()*20,40+g()*120)
  }
  return canvas
}
// Many small shapes over a soft texture, and black and white ones in the corners, where
// the zoom moves the most.
export function leaves(w,h,{amp,tone,small,edge}) {
  const seed=amp+tone+small+edge, canvas=texture(w,h,{amp,fine:.62,seed}), ctx=canvas.getContext('2d'), r=random(seed)
  const shape=(x,y,v,a,b)=>{ ctx.fillStyle='rgb('+[v,v,v]+')'; ctx.beginPath(); ctx.ellipse(x,y,a,b,r()*3,0,7); ctx.fill() }
  for(let i=0;i<(small<5 ? 20000 : 5000);i++) shape(r()*w,r()*h,120+(r()*2-1)*tone|0,small+r()*small*2,small/2+r()*small)
  for(let i=0;i<edge;i++) {
    const x=r()*.12, y=r()*.12
    shape((r()<.5 ? x : 1-x)*w,(r()<.5 ? y : 1-y)*h,r()<.5 ? 0 : 255,6+r()*14,6+r()*14)
  }
  return canvas
}

const ZONE=[{nombre:'z',arriba:0,derecha:0,abajo:0,izquierda:0}]
// A script with one still image that enters with the zoom punch.
export const STILL={imagen:'p',modo:'llena',centro:{x:.5,y:.5},transicion:'golpe'}
export const script=async(photo,format,fps,{parameters=STILL,seconds=.8,...scene}={},words={},zones=ZONE)=>
  (await chequear({version:1,fps,total:0,salidas:[{id:'s',formato:format,zonas:zones}],
    escenas:[{id:'e',anim:'imagen',voz:[],ventana:seconds*48000,...scene,parametros:parameters}]},{imagenes:{p:photo},palabras:words}))[0]

export async function draw(l) {
  const d=dibujante(l), raw=[]
  for(let f=0;f<l.cuadros;f++) {
    await d.preparar(l.escenas.find(e=>e.inicio<=f && f<e.fin),f)
    const b=Buffer.from(d.dibujar(f).data())
    raw.push(raw.at(-1)?.equals(b) ? raw.at(-1) : b)
    await new Promise(setImmediate)
  }
  await d.cerrar()
  return raw
}
// Encodes the drawn frames in that order as the engine does, with key frames where it says,
// and returns the code that rejects the video, if any, and the decoded frames.
export async function encode(l,raw,mp4,order,keys) {
  const {ancho:w,alto:h}=FORMATOS[l.formato], seen=[], references=raw.map((b,f)=>b===raw[f-1] ? undefined : firmar(b,w))
  references.forEach((r,f)=>{ references[f]??=references[f-1] })
  await proceso('CODIFICADOR',['-hide_banner','-y','-f','rawvideo','-pix_fmt','rgba','-s',w+'x'+h,'-r',''+l.fps,'-i','pipe:0',
    '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709',
    '-color_trc','bt709','-color_range','tv','-c:v','libx264','-preset','veryfast','-threads:v','4','-crf','16',
    '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709:no-deblock=1',
    ...(keys.length ? ['-force_key_frames','expr:'+keys.map(f=>'eq(n,'+f+')').join('+')] : []),mp4],
  {cuadros:{total:raw.length,dibujar:f=>raw[order[f]]}})
  await vistas(mp4,l.formato,b=>seen.push(Buffer.from(b)))
  let i=0, code
  const control=comparar({siguiente:()=>references[i++]},raw.length,w/8,l.fps,l.escenas.filter(e=>e.movimiento))
  try { seen.forEach(control.recibir); control.terminar() } catch(e) { code=e.codigo }
  return {code,seen,references}
}
// The frame k shown as the one d before it, everything from it d frames late, or both swapped.
export function faults(n,k,d=1) {
  const good=Array.from({length:n},(_,f)=>f)
  return {repeat:good.with(k,k-d),delay:good.map(f=>f>=k ? f-d : f),swap:good.with(k,k-d).with(k-d,k)}
}
