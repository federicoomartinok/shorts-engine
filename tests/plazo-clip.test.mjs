// FFmpeg stops while it reads a clip: the error is a normal one and nothing is left running.
import test from 'node:test'
import assert from 'node:assert/strict'
import cp,{ spawnSync } from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { mkdtempSync,readFileSync,rmSync } from 'node:fs'
import { setPriority,tmpdir } from 'node:os'
import { join } from 'node:path'
import { chequear } from '../src/index.mjs'
import { error } from '../src/errores.mjs'

setPriority(10)
const PLAZO=4000

test('a clip decoder that stops ends in PLAZO_VENCIDO, without crashing or leaving FFmpeg running',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'plazo-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const ruta=join(dir,'clip.mp4')
  const r=spawnSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=gray:s=960x540:r=25:d=1','-c:v','libx264',
    '-pix_fmt','yuv420p',ruta],{windowsHide:true,encoding:'utf8'})
  assert.equal(r.status,0,r.stderr)

  // The real FFmpeg, reading from a pipe where nothing ever arrives.
  const {spawn}=cp, trabados=[]
  cp.spawn=(bin,args,opciones)=>{
    if(!args.includes('rawvideo')) return spawn(bin,args,opciones)
    const hijo=spawn(bin,args.map(a=>a===ruta?'pipe:0':a),{...opciones,stdio:['pipe','pipe','pipe']})
    trabados.push(hijo)
    return hijo
  }
  syncBuiltinESMExports()
  t.after(()=>{
    cp.spawn=spawn
    syncBuiltinESMExports()
    for(const h of trabados) h.kill('SIGKILL')
  })

  const {salidas}=JSON.parse(readFileSync('ejemplos/demo/escenas.json'))
  const guion={version:1,fps:25,total:0,salidas:salidas.slice(0,1),
    escenas:[{id:'uno',anim:'imagen',voz:[],ventana:24000,parametros:{clip:'c',modo:'llena'}}]}
  const inicio=performance.now()
  await assert.rejects(chequear(guion,{clips:{c:ruta},palabras:{},plazo:PLAZO}),e=>{
    assert.equal(e.codigo,'PLAZO_VENCIDO',e.stack)
    assert.match(e.message,/PLAZO_VENCIDO/)
    assert.match(e.ingles,/ffmpeg made no progress for 4000 ms during clip decoding\. Close other applications or increase the timeout/)
    return true
  })
  assert.ok(performance.now()-inicio>=PLAZO-50)
  assert.equal(trabados.length,1)
  const [hijo]=trabados
  if(hijo.exitCode===null && hijo.signalCode===null)
    await new Promise((listo,mal)=>{
      hijo.once('close',listo)
      setTimeout(()=>mal(Error('FFmpeg is still running')),5000).unref()
    })
  assert.throws(()=>process.kill(hijo.pid,0),{code:'ESRCH'})
})

test('PLAZO_VENCIDO names the scene and the clip when it knows them',()=>{
  const datos={programa:'ffmpeg',paso:'clip decoding',ms:30000,etapa:'clip'}
  const solo=error('PLAZO_VENCIDO',datos), donde=error('PLAZO_VENCIDO',{...datos,escena:'uno',clip:'mar'})
  assert.match(solo.message,/^PLAZO_VENCIDO: ffmpeg .*30000 ms/)
  assert.match(solo.ingles,/^ffmpeg made no progress for 30000 ms during clip decoding/)
  assert.match(donde.message,/^uno PLAZO_VENCIDO mar: ffmpeg .*30000 ms/)
  assert.match(donde.ingles,/^Scene uno, Clip mar — ffmpeg made no progress/)
  for(const {message,ingles} of [solo,donde]) assert.doesNotMatch(message+ingles,/undefined|\{\w+\}/)
})
