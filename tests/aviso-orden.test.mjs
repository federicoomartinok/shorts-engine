// The order warning leaves out the shifts that the detail limits already reject.
import test from 'node:test'
import assert from 'node:assert/strict'
import { setPriority } from 'node:os'
import { createCanvas } from '@napi-rs/canvas'
import { comparar,diferencias,firmar,CELDAS,DISTINTO,TAM,TOLERANCIA } from '../src/firma.mjs'
import { FORMATOS } from '../src/formatos.mjs'
import { proceso } from '../src/proceso.mjs'
import { vistas } from '../src/verificar.mjs'
import { carpeta } from './carpetas.mjs'

setPriority(10)

const scene=n=>[{id:'e',inicio:0,fin:n,movimiento:true}]
function control(references,columns=240) {
  let i=0
  return comparar({siguiente:()=>references[i++]},references.length,columns,30,scene(references.length))
}
function report(references,columns) {
  const c=control(references,columns)
  references.forEach(c.recibir)
  c.terminar()
  return c.orden()[0]
}
// Which views pass at each frame, or the code that rejects them. A frame does not depend
// on the earlier ones, so one pass over the scene judges them all.
function judge(references,views,columns) {
  const c=control(references,columns)
  return views.map((view,f)=>{
    if(view) try { c.recibir(view); return 'passes' } catch(e) { c.recibir(references[f]); return e.codigo }
    c.recibir(references[f])
  })
}
// The frame k places away, leaning in color toward the right one as much as the limit allows.
const lean=(references,k)=>references.map((own,f)=>{
  const view=references[f+k] && Buffer.from(references[f+k])
  for(let i=CELDAS;view && i<2*CELDAS;i++) view[i]+=Math.max(-3,Math.min(3,own[i]-view[i]))
  return view
})
// A 128×128 pixel block changes in color; the first cell can change in luma.
function frames(color,columns=240,luma=[]) {
  return color.map((n,f)=>{
    const b=Buffer.alloc(TAM,50)
    b[0]+=luma[f] ?? 0
    for(let y=64;y<80;y++) b.fill(50+n,CELDAS+y*columns+64,CELDAS+y*columns+80)
    return b
  })
}
const ramp=(n,step)=>Array.from({length:n},(_,f)=>Math.floor(f*step))
const spans=l=>l.map(t=>[t.inicio,t.fin,t.escapan,t.mas])

for(const columns of [240,135]) test(columns+' columns: a color change that the detail limits see is not blind',()=>{
  // Luma never changes, so the order rule sees nothing. Three frames differ by 8 levels
  // of Cb in one block, over twice the limit of 3.6; with 7 they stay under it.
  const over=frames(ramp(40,8/3),columns), under=frames(ramp(40,7/3),columns)
  const seen=report(over,columns), blind=report(under,columns)
  assert.deepEqual([seen.verificado,seen.ciegos,seen.dudosos,seen.escapan],['todo',[],[],2])
  assert.deepEqual([blind.verificado,spans(blind.ciegos),blind.dudosos],['nada',[[0,40,undefined,undefined]],[]])
  // Why the limit is doubled: a view halfway passes in both places.
  const half=Buffer.from(under[20])
  let n=0
  for(let i=CELDAS;i<2*CELDAS;i++) if(under[23][i]!==half[i]) half[i]+=n++%2 ? 3 : 4
  for(const f of [20,23]) assert.ok(diferencias(under[f],half,columns)[1]<=TOLERANCIA[1])
  assert.equal(judge(under,under.map((_,f)=>f===20 ? half : undefined),columns)[20],'passes')
  // Over it, even the view that leans as much as it can toward the right frame fails.
  for(const k of [-30,-4,-3,3,4,30]) for(const r of judge(over,lean(over,k),columns)) assert.ok(!r || r==='IMAGEN_DETALLE',k+' '+r)
})

test('a doubtful part is verified when the color of those frames is far enough',()=>{
  // Frozen at 16, frame 4 would be three frames late and the order rule misses it.
  const luma=[0,16,20,24,28,1]
  assert.deepEqual(spans(report(frames(ramp(6,7/3),240,luma)).dudosos),[[4,5,3,undefined]])
  const far=report(frames(ramp(6,8/3),240,luma))
  assert.deepEqual([far.verificado,far.dudosos],['todo',[]])
  // The luma repeats every two frames, so only the color can tell. Up to 7 levels pass:
  // that is 30 frames or more with a slow change, 26 with a faster one, and 2 with the last.
  const back=Array.from({length:62},(_,f)=>f%2*14)
  const repeat=step=>report(frames(ramp(62,step),240,back))
  assert.deepEqual(spans(repeat(.2).dudosos),[[0,62,30,true]])
  const faster=repeat(.3)
  assert.deepEqual([faster.dudosos.some(t=>t.mas),Math.max(...faster.dudosos.map(t=>t.escapan))],[false,26])
  assert.deepEqual([repeat(3).verificado,repeat(3).escapan],['todo',2])
})

test('a freeze that changes only the color keeps its warning',()=>{
  // The luma jumps once at frame 3. A small patch changes one level of Cb per frame: the
  // detail limits reject the frame 30 places away, but not the nearer ones.
  const references=Array.from({length:50},(_,f)=>{
    const b=Buffer.alloc(TAM,50)
    if(f>=3) b.fill(90,0,40)
    for(let y=64;y<68;y++) b.fill(50+f,CELDAS+y*240+64,CELDAS+y*240+68)
    return b
  })
  const frozen=references.map((_,f)=>f>=7 && f<=14 ? references[6] : undefined)
  assert.ok(judge(references,frozen,240).slice(7,15).every(r=>r==='passes'))
  const o=report(references,240), at=f=>o.dudosos.find(t=>t.inicio<=f && f<t.fin)
  for(let f=7;f<=14;f++) assert.ok(at(f)?.escapan>=8,f+' '+JSON.stringify(o))
})

test('no wrong frame passes beyond what the report says, with errors within the limits',()=>{
  let s=5,passed=0,caught=0
  const random=n=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/2**32*n|0
  for(let round=0;round<4;round++) {
    const N=34, columns=round%2 ? 240 : 135, flat=round<2
    let c=100
    const color=Array.from({length:N},()=>c=Math.min(190,Math.max(0,c+random(9)-4)))
    const references=frames(color,columns,Array.from({length:N},()=>flat ? 0 : random(3)*14))
    const o=report(references,columns), at=(l,f)=>l.find(t=>t.inicio<=f && f<t.fin)
    const claims=f=>at(o.ciegos,f) || at(o.dudosos,f)?.mas ? Infinity : at(o.dudosos,f)?.escapan ?? o.escapan
    for(const k of [-30,-12,-6,-4,-3,3,4,6,12,30]) judge(references,lean(references,k),columns).forEach((r,f)=>{
      if(!r) return
      if(r!=='passes') return caught++
      passed++
      // With a frame to compare with, the report does not count a change in color alone.
      if(flat || Math.abs(references[f][0]-references[f+k][0])>DISTINTO) assert.ok(claims(f)>=Math.abs(k),[round,f,k]+'')
    })
  }
  assert.ok(passed>50 && caught>50,passed+' '+caught)
})

// Encodes the frames as the engine does and returns them as the check sees them.
async function encode(t,format,total,draw) {
  const dir=carpeta(t,'aviso-orden'), {ancho,alto}=FORMATOS[format], mp4=dir+'/v.mp4'
  await proceso('CODIFICADOR',['-hide_banner','-y','-f','rawvideo','-pix_fmt','rgba','-s',ancho+'x'+alto,'-r','30','-i','pipe:0',
    '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709',
    '-color_trc','bt709','-color_range','tv','-c:v','libx264','-preset','veryfast','-threads:v','4','-crf','16',
    '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709:no-deblock=1',mp4],
  {cuadros:{total,dibujar:draw}})
  const views=[]
  await vistas(mp4,format,v=>views.push(Buffer.from(v)))
  return views
}

for(const format of Object.keys(FORMATOS)) test(format+': encoded faults are rejected where the warning is gone and pass where it stays',async t=>{
  // The color moves while the luma stays: fast for 40 frames, then nine times slower.
  const {ancho:w,alto:h}=FORMATOS[format], N=80, x=createCanvas(w,h).getContext('2d')
  const draw=f=>{
    const u=Math.min(f,40)*4.5+Math.max(0,f-40)*.5, g=x.createLinearGradient(0,0,w,h)
    const color=d=>'rgb('+[Math.round(40+u+d),Math.round(150-u*.2126/.7152),100]+')'
    g.addColorStop(0,color(0))
    g.addColorStop(1,color(12))
    x.fillStyle=g
    x.fillRect(0,0,w,h)
    return Buffer.from(x.canvas.data())
  }
  const order=Array.from({length:N},(_,f)=>f), references=order.map(f=>firmar(draw(f),w)), columns=w/8
  const good=await encode(t,format,N,draw)
  assert.ok(judge(references,good,columns).every(r=>r==='passes'))
  const o=report(references,columns)
  t.diagnostic(JSON.stringify(o))
  const warned=f=>[...o.ciegos,...o.dudosos].some(s=>s.inicio<=f && f<s.fin)
  // Without the fix the whole scene is blind.
  assert.ok(!warned(10) && !warned(25) && warned(60) && warned(70))

  // A freeze, a delay and a swap in each half. Each reaches five frames.
  for(const base of [0,40]) {
    for(let i=0;i<5;i++) order[base+5+i]=base+4
    for(let i=0;i<8;i++) order[base+14+i]=base+9+i
    ;[order[base+25],order[base+30]]=[base+30,base+25]
  }
  const result=judge(references,await encode(t,format,N,f=>draw(order[f])),columns)
  let silent=0,passed=0
  order.forEach((g,f)=>{
    if(Math.abs(g-f)<3) return
    if(warned(f)) return passed+=result[f]==='passes'
    silent++
    assert.equal(result[f],'IMAGEN_DETALLE',f+' shows '+g)
  })
  t.diagnostic(silent+' wrong frames rejected without a warning, '+passed+' passed with it')
  assert.ok(silent>=10 && passed>0)
})
