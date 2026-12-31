// Temporary probe, removed before the final version of the pull request. It prints what the new
// sort order of ubicar changes over a matrix of scripts, against the previous one, and passes.
import { cpSync,mkdirSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { join,resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createCanvas } from '@napi-rs/canvas'
import { proceso } from '../src/proceso.mjs'

const SIZES={r4x1:[2400,600],r21x9:[2520,1080],r2x1:[2160,1080],r16x9:[1920,1080],r4x3:[1600,1200],sq:[1200,1200],r4x5:[1200,1500],r2x3:[1200,1800]}
const Z={vertical:{nombre:'z',arriba:250,derecha:180,abajo:440,izquierda:60},horizontal:{nombre:'z',arriba:54,derecha:96,abajo:54,izquierda:96}}
const TITLES={short:'Blue stone',three:'Three hidden rooms under northern bridge',tall:'Red fox sat on an old log',
  long:'A very long headline about the blue stone under the old northern bridge'}
const PHRASES={on:'one two three four five six',two:'extraordinary lighthouse keepers discovered remarkable underground passages'}
// A name ending in ! carries a protected region.
const PICTURES=[...Object.keys(SIZES).map(n=>[n]),['clip'],['r16x9','sq'],['sq','r16x9'],['r16x9','r4x5','r21x9'],
  ['r16x9!'],['r2x1!'],['sq!'],['clip!'],['r16x9!','sq'],['sq','r16x9!']]
const words=f=>{let t=4800;return f.split(' ').map(palabra=>({palabra,inicio:t,fin:(t+=14400)}))}

function instrumented(formato) {
  const dir=resolve('build/probe-'+formato)
  mkdirSync(dir,{recursive:true})
  for (const n of ['src','scripts','assets','assets.json','package.json']) cpSync(n,join(dir,n),{recursive:true})
  const file=join(dir,'src/banda.mjs'), before=readFileSync(file,'utf8')
  const key='caida(p.y)-caida(q.y)', winner='  if (lugares.length) { const [{y,bloque:c}]=lugares;'
  if (!before.includes(key) || !before.includes(winner)) throw Error('probe out of date')
  writeFileSync(file,before.replace(key,'(globalThis.previous ? 0 : '+key+')').replace(winner,
    `  if (!globalThis.previous && lugares.length) {
    const [v]=[...lugares].sort((p,q)=>p.textos-q.textos || p.orden-q.orden || p.lejos-q.lejos || p.y-q.y)
    if (v.y!==lugares[0].y || v.bloque!==lugares[0].bloque) globalThis.differs=true
  }
`+winner))
  return dir
}

export async function probe(formato) {
  const dir=instrumented(formato)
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
  const region={x:0.35,y:0.35,ancho:0.3,alto:0.3}
  const plane=n=>({...(n.startsWith('clip') ? {clip:'wide'} : {imagen:n.replace('!','')}),...(n.endsWith('!') && {proteger:region})})
  async function run(planos,title,lugar,caps) {
    const clip=planos.some(n=>n.startsWith('clip')), name=title.replace('-big','')
    const parametros={...(planos.length>1 ? {planos:planos.map(plane)} : plane(planos[0])),
      ...(title!=='none' && {titulo:TITLES[name]}),...(lugar!=='auto' && {lugar})}
    const script={version:1,fps:30,idioma:'en',total:0,salidas:[{id:formato,formato,zonas:[Z[formato]]}],
      escenas:[{id:'e0',anim:'imagen',parametros,...(caps==='off' ? {voz:[],ventana:192000} : {voz:[{toma:'t',frase:PHRASES[caps]}]})}],
      ...(title.endsWith('-big') && {estilo:{tamano:'grande'}})}
    try {
      const [l]=await chequear(script,{palabras:caps==='off' ? {} : {t:words(PHRASES[caps])},imagenes,...(clip && {clips:{wide:video}})})
      const s=l.composicion.escenas[0], box=t=>[t.caja.y,t.caja.y+t.caja.alto], t=s.textos.find(t=>t.clase==='titulo')
      const cs=s.textos.filter(t=>t.clase==='subtitulo').map(box)
      return {pics:s.imagenes.map(i=>[...box(i),i.relleno]),title:t && box(t),
        caps:cs.length ? [Math.min(...cs.map(c=>c[0])),Math.max(...cs.map(c=>c[1]))] : null}
    } catch(e) {
      if (!e.codigo) throw e
      return {error:e.codigo}
    }
  }
  const bottom=formato==='vertical' ? 1480 : 1026, height=formato==='vertical' ? 1920 : 1080
  const fallen=r=>!!r.caps && !!r.pics?.some(([a,b])=>b-a<height && a>=r.caps[1] && b>bottom)
  const count={runs:0,changed:0,protected:0,protectedPassing:0,protectedChanged:0,rejected:0,newRejections:0,fallenBefore:0,fallenAfter:0,titleMoved:0}
  const lines=[]
  for (const planos of PICTURES)
    for (const title of ['none','short','three','tall','long','three-big','tall-big','long-big'])
      for (const lugar of title==='none' ? ['auto'] : ['auto','arriba','centro','abajo'])
        for (const caps of formato==='vertical' ? ['on','two','off'] : ['on','off']) {
          globalThis.previous=globalThis.differs=false
          const after=await run(planos,title,lugar,caps)
          let before=after
          if (globalThis.differs) {
            globalThis.previous=true
            before=await run(planos,title,lugar,caps)
          }
          const key=[planos.join('+'),title,lugar,'caps='+caps].join(' '), guarded=planos.some(n=>n.endsWith('!'))
          count.runs++
          count.protected+=guarded
          count.protectedPassing+=guarded && !after.error
          count.rejected+=!!after.error
          count.fallenBefore+=fallen(before)
          count.fallenAfter+=fallen(after)
          if (fallen(after)) lines.push('STILL BELOW '+key+' '+JSON.stringify(after))
          if (JSON.stringify(before)!==JSON.stringify(after)) {
            count.changed++
            count.protectedChanged+=guarded
            count.newRejections+=!!after.error && !before.error
            count.titleMoved+=String(before.title)!==String(after.title)
            lines.push('CHANGED '+key+' before '+JSON.stringify(before)+' after '+JSON.stringify(after))
          }
          await new Promise(r=>setImmediate(r))
        }
  console.log('PROBE '+formato+' '+JSON.stringify(count)+'\n'+lines.join('\n'))
  rmSync(dir,{recursive:true,force:true})
}
