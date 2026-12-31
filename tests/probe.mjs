// Temporary probe, removed before the final version of the pull request. It prints what the sort
// order of ubicar changes over a matrix of scripts, against the previous one, and passes.
import { cpSync,mkdirSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { join,resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createCanvas } from '@napi-rs/canvas'
import { proceso } from '../src/proceso.mjs'

const SIZES={r4x1:[2400,600],r21x9:[2520,1080],r2x1:[2160,1080],r16x9:[1920,1080],r4x3:[1600,1200],sq:[1200,1200]}
const PICTURES=[['r4x1'],['r21x9'],['r2x1'],['r16x9'],['clip'],['r4x3'],['sq'],['r16x9','sq'],['sq','r16x9']]
const CAPTIONS=['default','arriba',40,'centro',57,'abajo']
const Z={vertical:{nombre:'z',arriba:250,derecha:180,abajo:440,izquierda:60},horizontal:{nombre:'z',arriba:54,derecha:96,abajo:54,izquierda:96}}
const VARIANTS={
  imagen:{none:{},one:{titulo:'Blue'},two:{titulo:'Blue stone glows'},three:{titulo:'Three hidden rooms under northern bridge'}},
  dato:{plain:{etiqueta:'Height',valor:930},full:{etiqueta:'Height of the tower',valor:'930 m',detalle:'measured twice',fuente:'Photo: archive'}}
}
const PHRASE='one two three four five six'
const words=()=>{let t=4800;return PHRASE.split(' ').map(palabra=>({palabra,inicio:t,fin:(t+=14400)}))}

function instrumented(name) {
  const dir=resolve('build/probe-'+name)
  mkdirSync(dir,{recursive:true})
  for (const n of ['src','scripts','assets','assets.json','package.json']) cpSync(n,join(dir,n),{recursive:true})
  const file=join(dir,'src/banda.mjs'), source=readFileSync(file,'utf8')
  const sort='    .sort((p,q)=>', winner='  if (lugares.length) { const [{y,bloque:c}]=lugares;'
  const key=source.slice(source.indexOf(sort)+sort.length,source.indexOf('p.textos-q.textos'))
  if (!key || !source.includes(winner)) throw Error('probe out of date')
  writeFileSync(file,source.replace(sort+key,sort+'(globalThis.previous ? 0 : ('+key.replace(/ \|\| $/,'')+')) || ')
    .replace(winner,`  if (!globalThis.previous && lugares.length) {
    const [v]=[...lugares].sort((p,q)=>p.textos-q.textos || p.orden-q.orden || p.lejos-q.lejos || p.y-q.y)
    if (v.y!==lugares[0].y || v.bloque!==lugares[0].bloque) globalThis.calls.push({past:v.y+h-fin,h})
  }
`+winner))
  return dir
}

export async function probe(formato,modulo) {
  const dir=instrumented(formato+'-'+modulo)
  const {chequear}=await import(pathToFileURL(join(dir,'src/index.mjs')))
  const imagenes={}
  for (const [n,[w,h]] of Object.entries(SIZES)) {
    const c=createCanvas(w,h), g=c.getContext('2d')
    g.fillStyle='#777'
    g.fillRect(0,0,w,h)
    writeFileSync(imagenes[n]=join(dir,n+'.png'),c.encodeSync('png'))
  }
  const video=join(dir,'wide.mp4')
  await proceso('copia',['-y','-f','lavfi','-i','color=c=gray:s=1920x1080:r=30:d=4','-c:v','libx264','-preset','ultrafast','-threads:v','2',
    '-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',video])
  const plane=n=>n==='clip' ? {clip:'wide'} : {imagen:n}
  async function run(planos,variant,lugar,captions) {
    const parametros={...(planos.length>1 ? {planos:planos.map(plane)} : plane(planos[0])),...VARIANTS[modulo][variant],...(lugar!=='auto' && {lugar})}
    const script={version:1,fps:30,idioma:'en',total:0,salidas:[{id:formato,formato,zonas:[Z[formato]]}],
      escenas:[{id:'e0',anim:modulo,parametros,voz:[{toma:'t',frase:PHRASE}]}],
      ...(captions!=='default' && {estilo:{lugar:captions}})}
    try {
      const [l]=await chequear(script,{palabras:{t:words()},imagenes,...(planos.includes('clip') && {clips:{wide:video}})})
      const s=l.composicion.escenas[0], box=t=>[t.caja.y,t.caja.y+t.caja.alto]
      const cs=s.textos.filter(t=>t.clase==='subtitulo').map(box), own=s.textos.filter(t=>t.bloque==='principal')
      return {pics:s.imagenes.map(box),texts:own.length ? [Math.min(...own.map(t=>box(t)[0])),Math.max(...own.map(t=>box(t)[1]))] : null,
        lines:own.filter(t=>t.clase==='titulo').map(t=>t.renglones)[0],
        caps:cs.length ? [Math.min(...cs.map(c=>c[0])),Math.max(...cs.map(c=>c[1]))] : null}
    } catch(e) {
      if (!e.codigo) throw e
      return {error:e.codigo}
    }
  }
  const count={runs:0,changed:0,textMoved:0,changedWithoutTitle:0,changedOneLine:0,changedDefault:0,rejected:0,newRejections:0}
  const lines=[]
  for (const planos of PICTURES)
    for (const variant of Object.keys(VARIANTS[modulo]))
      for (const lugar of variant==='none' ? ['auto'] : ['auto','arriba','centro','abajo'])
        for (const captions of CAPTIONS) {
          globalThis.previous=false
          globalThis.calls=[]
          const after=await run(planos,variant,lugar,captions), calls=globalThis.calls
          let before=after
          if (calls.length) {
            globalThis.previous=true
            before=await run(planos,variant,lugar,captions)
          }
          count.runs++
          count.rejected+=!!after.error
          if (JSON.stringify(before)!==JSON.stringify(after)) {
            count.changed++
            count.newRejections+=!!after.error && !before.error
            count.textMoved+=String(before.texts)!==String(after.texts)
            count.changedWithoutTitle+=variant==='none'
            count.changedOneLine+=before.lines===1
            count.changedDefault+=captions==='default'
            const worst=calls.reduce((a,b)=>b.past>a.past ? b : a)
            lines.push('CHANGED '+JSON.stringify({key:[formato,modulo,planos.join('+'),variant,lugar,captions].join(' '),
              past:worst.past,share:+(worst.past/worst.h).toFixed(3),h:worst.h,calls:calls.map(c=>[c.past,c.h]),before,after}))
          }
          await new Promise(r=>setImmediate(r))
        }
  console.log('PROBE '+formato+' '+modulo+' '+JSON.stringify(count)+'\n'+lines.join('\n'))
  rmSync(dir,{recursive:true,force:true})
}
