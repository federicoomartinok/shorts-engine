// Temporary probe for issue 89, to be removed: it reports and never fails.
import test from 'node:test'
import { statSync,writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { claves } from '../src/claves.mjs'
import { comparable,CELDAS,vecinos } from '../src/firma.mjs'
import { FORMATOS } from '../src/formatos.mjs'
import { carpeta } from './carpetas.mjs'
import { salidaDe } from './comun.mjs'
import { draw,encode,faults,leaves,script,STILL } from './quieta.mjs'

setPriority(10)
const A=(w,h)=>leaves(w,h,{amp:5,tone:100,small:5,edge:50}), B=(w,h)=>leaves(w,h,{amp:10,tone:80,small:8,edge:60})
const cases=[], words=at=>({a:[{palabra:'uno',inicio:0,fin:at*48000},{palabra:'dos',inicio:at*48000,fin:38400}]})
for(const at of [.2,.3,.25,.15,.1,.35]) for(const fps of [60,30,50,25,24]) for(const [name,paint] of [['a',A],['b',B]]) for(const format of Object.keys(FORMATOS)) {
  if(at===.2) cases.push(['title '+name,format,fps,paint,{parameters:{...STILL,titulo:'Two words'}},{}])
  if(fps===60 || fps===30 || at===.2) cases.push(['caption '+at+' '+name,format,fps,paint,{voz:[{toma:'a',frase:'uno dos'}]},words(at)])
}
test('probe for issue 89',async t=>{
  const start=Date.now(), dir=carpeta(t,'probe-89'); let left=0
  for(const [name,format,fps,paint,scene,said] of cases.filter((_,n)=>(n+(n>>1)+(n>>2))%2===(process.platform==='win32' ? 1 : 0))) {
    if(Date.now()-start>330000) { left++; continue }
    try {
      const {ancho:w,alto:h}=FORMATOS[format]
      writeFileSync(dir+'/p.png',paint(w,h).encodeSync('png'))
      const l=await script(dir+'/p.png',format,fps,scene,said,salidaDe(format).zonas), raw=await draw(l), keys=await claves(l), k=keys[0], out={}
      const good=raw.map((_,f)=>f)
      let d=1
      const run=async(label,order,used)=>{
        const {code,seen,references:r}=await encode(l,raw,dir+'/v.mp4',order,used)
        if(d===1) while(d<vecinos(fps) && !comparable(r[k-d],r[k])) d++
        // The worst value over every pair that the check compares, and its frame.
        let most=-9,at
        for(let f=0;f<r.length;f++) for(let j=Math.max(0,f-vecinos(fps));j<=Math.min(r.length-1,f+vecinos(fps));j++) {
          if(r[f]===r[j] || !comparable(r[f],r[j])) continue
          let up=0,all=0
          for(let i=0;i<CELDAS;i++) { const c=r[j][i]-r[f][i]; up+=(seen[f][i]-r[f][i])*c; all+=c*c }
          if(up/all>most) [most,at]=[up/all,f+'>'+j]
        }
        out[label]=[code ?? 'ok',+most.toFixed(3),at,Math.round(statSync(dir+'/v.mp4').size/1024)]
      }
      await run('good',good,[]); await run('good key',good,keys)
      const {repeat,delay}=faults(l.cuadros,k,d)
      await run('repeat',repeat,[]); await run('repeat key',repeat,keys); await run('delay key',delay,keys)
      t.diagnostic('@'+JSON.stringify({name,format,fps,keys,d,out}))
    } catch(e) { t.diagnostic('! '+[name,format,fps]+' '+e.message) }
  }
  t.diagnostic('seconds '+Math.round((Date.now()-start)/1000)+' cases left '+left)
})
