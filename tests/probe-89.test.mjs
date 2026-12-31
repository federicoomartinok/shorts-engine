// Temporary probe for issue 89, to be removed: it reports and never fails.
import test from 'node:test'
import { statSync,writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { claves } from '../src/claves.mjs'
import { comparable,CELDAS } from '../src/firma.mjs'
import { FORMATOS } from '../src/formatos.mjs'
import { carpeta } from './carpetas.mjs'
import { salidaDe } from './comun.mjs'
import { draw,encode,faults,leaves,script,STILL,texture } from './quieta.mjs'

setPriority(10)
const A=(w,h)=>leaves(w,h,{amp:5,tone:100,small:5,edge:50}), B=(w,h)=>leaves(w,h,{amp:10,tone:80,small:8,edge:60})
const PHOTO=(w,h)=>texture(w,h,{amp:60,fine:.62,grain:14,seed:3}), SKY=(w,h)=>texture(w,h,{amp:25,fine:.45,grain:4,seed:4})
const cases=[]
for(const format of Object.keys(FORMATOS)) {
  for(const fps of [24,25,50]) for(const [name,paint] of [['a',A],['b',B]]) cases.push([name,format,fps,paint])
  for(const fps of [30,60]) {
    cases.push(['photo-like',format,fps,PHOTO],['sky-like',format,fps,SKY])
    // The second word starts with the last frame of the zoom, or in the middle of it.
    for(const at of [.3,.2]) cases.push(['caption '+at,format,fps,B,{voz:[{toma:'a',frase:'uno dos'}]},
      {a:[{palabra:'uno',inicio:0,fin:at*48000},{palabra:'dos',inicio:at*48000,fin:38400}]}])
    cases.push(['title',format,fps,B,{parameters:{...STILL,titulo:'Two words'}},{}])
  }
}
test('probe for issue 89',async t=>{
  const start=Date.now(), dir=carpeta(t,'probe-89')
  for(const [name,format,fps,paint,scene,words] of cases.filter((_,n)=>n%2===(process.platform==='win32' ? 1 : 0))) {
    if(Date.now()-start>300000) { t.diagnostic('no time for '+[name,format,fps]); continue }
    try {
      const {ancho:w,alto:h}=FORMATOS[format]
      writeFileSync(dir+'/p.png',paint(w,h).encodeSync('png'))
      const l=await script(dir+'/p.png',format,fps,scene,words,words && salidaDe(format).zonas), raw=await draw(l), keys=await claves(l), k=keys[0]
      if(k===undefined) { t.diagnostic('@'+JSON.stringify({name,format,fps,keys})); continue }
      const good=raw.map((_,f)=>f), out={}
      for(const [fault,order] of Object.entries({good,...faults(raw.length,k)})) for(const used of [[],keys]) {
        const {code,seen,references}=await encode(l,raw,dir+'/v.mp4',order,used)
        // The highest value of the video: 0 is the expected frame and 1 the neighbor.
        let most=0
        for(let f=1;f<raw.length;f++) for(const [own,other] of [[f,f-1],[f-1,f]]) {
          const a=references[own], b=references[other]
          if(a===b || !comparable(a,b)) continue
          let up=0,all=0
          for(let i=0;i<CELDAS;i++) { const d=b[i]-a[i]; up+=(seen[own][i]-a[i])*d; all+=d*d }
          most=Math.max(most,up/all)
        }
        out[fault+(used.length ? ' key' : '')]=[code ?? 'ok',+most.toFixed(3),Math.round(statSync(dir+'/v.mp4').size/1024)]
      }
      t.diagnostic('@'+JSON.stringify({name,format,fps,keys,out}))
    } catch(e) { t.diagnostic('! '+[name,format,fps]+' '+e.message) }
  }
  t.diagnostic('seconds '+Math.round((Date.now()-start)/1000))
})
