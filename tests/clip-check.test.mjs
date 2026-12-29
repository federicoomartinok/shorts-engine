// How the check of a video with clips uses FFmpeg and FFprobe: how many times it
// starts them, never how long they take. And which failure it reports.
import test from 'node:test'
import assert from 'node:assert/strict'
import cp, { spawnSync } from 'node:child_process'
import { copyFileSync,mkdtempSync,rmSync,writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir,setPriority } from 'node:os'
import { basename,join } from 'node:path'
import { chequear } from '../src/index.mjs'
import { MODULOS } from '../src/modulos.mjs'

setPriority(10)

const dir=mkdtempSync(join(tmpdir(),'clip-check-'))
test.after(()=>rmSync(dir,{recursive:true,force:true}))
const CLIP=join(dir,'moving.mp4')
const made=spawnSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=s=540x960:r=25:d=6',
  '-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p',CLIP],{windowsHide:true,encoding:'utf8'})
assert.equal(made.status,0,made.stderr)

// Runs fn with every process the engine starts going through watch first.
async function watching(watch,fn) {
  const spawn=cp.spawn
  cp.spawn=(bin,args,options)=>{
    const call={bin,args}
    watch(call)
    const child=spawn(call.bin,args,options)
    call.started?.(child)
    return child
  }
  syncBuiltinESMExports()
  try { return await fn() }
  finally {
    cp.spawn=spawn
    syncBuiltinESMExports()
  }
}
const isProbe=({args})=>args.includes('-show_entries')
const isDecoder=({args})=>args.includes('-ss') && args.includes('rawvideo')

const salidas=[{id:'vertical',formato:'vertical',zonas:[{nombre:'z',arriba:220,derecha:180,abajo:400,izquierda:60}]}]
const spoken=['these','words','are','spoken','over','it']
const words={t:spoken.map((palabra,i)=>({palabra,inicio:i*24000,fin:i*24000+20000}))}
const shot={clip:'moving',modo:'llena'}
// The first scene has a title and three captions, so many frames are sampled close
// together. The second one only has a title for six seconds: its samples are more
// than a second apart.
const video={version:1,fps:25,idioma:'en',total:0,salidas,escenas:[
  {id:'one',anim:'imagen',ventana:288000,voz:[{toma:'t',frase:spoken.join(' ')}],subtitulos:{palabras:2},
    parametros:{...shot,titulo:'Synthetic clip'}},
  {id:'two',anim:'imagen',ventana:288000,voz:[],parametros:{...shot,titulo:'Another one'}}]}
const options={clips:{moving:CLIP},palabras:words}

test('the check starts one decoder per scene and pass, however many frames it samples',async()=>{
  const decoders=[]
  await watching(call=>{ if(isDecoder(call)) decoders.push(call) },()=>chequear(video,options))
  // Two scenes, and two passes over each: the painted text and the visible text.
  assert.equal(decoders.length,4)
})

// Covers one text of one scene on the frames given, so that it cannot be seen there.
function covering(hidden) {
  const {imagen}=MODULOS
  return {...MODULOS,imagen:{...imagen,dibujar(ctx,f,texts,rest) {
    imagen.dibujar(ctx,f,texts,rest)
    for (const [scene,id,frame] of hidden) {
      if (scene!==rest.escena.id || frame!==f) continue
      ctx.fillStyle='#000'
      for (const t of texts.filter(t=>t.id===id))
        for (const line of t.renglones) ctx.fillRect(line.x-450,line.y-t.size,900,t.size*1.5)
    }
  }}}
}
async function reported(hidden) {
  const e=await chequear(video,{...options,modulos:covering(hidden)}).then(()=>assert.fail('passed'),e=>e)
  assert.equal(e.codigo,'TEXTO_NO_SE_VE')
  const [{escena,id,cuadro}]=e.errores
  return [escena,id,cuadro]
}

// The frames are sampled in this order: the middle one of every text, then the rest,
// text by text. That order decides which failure is reported, although the frames
// are now looked at from first to last. In scene one the title and caption 0 start
// at frame 0, caption 1 at 25; their middle frames are 24, 12 and 37.
test('a middle frame is reported before an earlier frame that also fails',async()=>{
  assert.deepEqual(await reported([['one','titulo',1],['one','subtitulo-1',37]]),['one','subtitulo-1',37])
})
test('between two middle frames, the one of the first text is reported',async()=>{
  assert.deepEqual(await reported([['one','subtitulo-0',12],['one','titulo',24]]),['one','titulo',24])
})
test('between two other frames, the one of the first text is reported',async()=>{
  assert.deepEqual(await reported([['one','subtitulo-0',6],['one','titulo',49]]),['one','titulo',49])
})
test('between two texts of one frame, the first one is reported',async()=>{
  assert.deepEqual(await reported([['one','subtitulo-0',24],['one','titulo',24]]),['one','titulo',24])
})
test('a failure of an earlier scene is reported first',async()=>{
  assert.deepEqual(await reported([['two','titulo',1],['one','subtitulo-1',26]]),['one','subtitulo-1',26])
})

// Six clips with their own names, one scene each.
const six=['a','b','c','d','e','f']
const several={...video,escenas:six.map(name=>({id:name,anim:'imagen',ventana:48000,voz:[],
  parametros:{clip:name,modo:'llena'}}))}
const copies=Object.fromEntries(six.map(name=>{
  const path=join(dir,name+'.mp4')
  copyFileSync(CLIP,path)
  return [name,path]
}))
const running=child=>child.exitCode===null && child.signalCode===null

test('clips are probed together, four at most',async()=>{
  const probes=[]
  let most=0
  await watching(call=>{
    if (!isProbe(call)) return
    call.started=child=>{
      probes.push(child)
      most=Math.max(most,probes.filter(running).length)
    }
  },()=>chequear(several,{clips:copies,palabras:{}}))
  assert.deepEqual([probes.length,most],[6,4])
})

test('with several bad clips, all are reported in the order of the scenes',async()=>{
  const broken=join(dir,'broken.mp4')
  writeFileSync(broken,'this is not a video')
  const clips={...copies,b:join(dir,'missing.mp4'),c:broken,f:join(dir,'also-missing.mp4')}
  const e=await chequear(several,{clips,palabras:{}}).then(()=>assert.fail('passed'),e=>e)
  assert.deepEqual(e.errores.map(d=>[d.escena,d.codigo]),
    [['b','CLIP_FALTA'],['c','CLIP_ILEGIBLE'],['f','CLIP_FALTA']])
})

test('when a probe cannot start, no other starts and none is left running',async()=>{
  const probes=[]
  await assert.rejects(watching(call=>{
    if (!isProbe(call)) return
    if (basename(call.args.at(-1))==='b.mp4') call.bin=join(dir,'no-such-ffprobe')
    call.started=child=>probes.push(child)
  },()=>chequear(several,{clips:copies,palabras:{}})),{codigo:'PROGRAMA_AUSENTE'})
  assert.ok(probes.length<=4,probes.length+' probes started')
  assert.deepEqual(probes.filter(child=>child.pid && running(child)),[])
})

test('cancelling while clips are probed leaves no probe running',async()=>{
  const control=new AbortController(), probes=[]
  await assert.rejects(watching(call=>{
    if (!isProbe(call)) return
    call.started=child=>{
      probes.push(child)
      if (probes.length===1) setImmediate(()=>control.abort('cancelled'))
    }
  },()=>chequear(several,{clips:copies,palabras:{},signal:control.signal})),{name:'AbortError'})
  assert.ok(probes.length<=4,probes.length+' probes started')
  assert.deepEqual(probes.filter(running),[])
})
