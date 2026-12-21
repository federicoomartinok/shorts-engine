import { createCanvas } from '@napi-rs/canvas'
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync,spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { cargar } from '../src/leer.mjs'
import { trabajo } from '../src/trabajo.mjs'
import { existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync } from 'node:fs'
import os from 'node:os'
import { tmpdir,setPriority,getPriority } from 'node:os'
import { join,dirname,isAbsolute } from 'node:path'
import { hash } from '../scripts/reglas.mjs'
import * as motor from '../src/index.mjs'
import { voz,wav } from './voces.mjs'

setPriority(10)
const salida={id:'uno',formato:'horizontal',zonas:[
  {nombre:'general',arriba:54,derecha:96,abajo:54,izquierda:96}
]}
const escenas={version:1,fps:30,total:0,salidas:[salida],escenas:[
  {id:'inicio',anim:'tarjeta',ventana:96000,parametros:{rotulo:'01',texto:'Una nube'},
    voz:[{toma:'cielo',frase:'Nube'}]}
]}
const palabras={cielo:[{palabra:'Nube',inicio:16000,fin:48000}]}
function iniciar(metodo,opciones) {
  const guion=structuredClone({...escenas,salidas:[salida,{...salida,id:'dos'}]})
  const tiempos=structuredClone(palabras)
  const huella=hash(JSON.stringify({...guion,palabras:tiempos}))
  const promesa=metodo(guion,{...opciones,palabras:tiempos})
  guion.escenas[0].parametros.texto='Cambio'
  tiempos.cielo[0].inicio=8000
  return {promesa,huella}
}

function comprobar(lineas,huella) {
  assert.deepEqual(lineas.map(l=>l.salida),['uno','dos'])
  for(const l of lineas) {
    assert.equal(l.escenas[0].parametros.texto,'Una nube')
    assert.equal(l.escenas[0].voz[0].palabras[0].muestra,16000)
    assert.equal(l.huella,huella)
  }
}

test('el chequeo copia los datos antes de devolver la promesa',async()=>{
  const {promesa,huella}=iniciar(motor.chequear)
  comprobar(await promesa,huella)
})

test('datos no copiables antes de validar',async()=>{
  for(const metodo of [motor.chequear,motor.renderizar]) {
    for(const campo of ['escenas','palabras']) {
      const datos={escenas,palabras,[campo]:{valor(){}}}
      await assert.rejects(metodo(datos.escenas,{trabajo:'build',palabras:datos.palabras}),{
        codigo:'ENTRADA_NO_COPIABLE',message:'No se pudo copiar '+campo,
        ingles:'Could not copy '+campo+'. Use plain JSON data without functions.'
      })
    }
  }
})

function temporal(t) {
  const dir=mkdtempSync(join(tmpdir(),'motor á '))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}

test('paquete instalado desde otra carpeta',t=>{
  const cwd=temporal(t)
  const npm=process.env.npm_execpath??join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js')
  const run=(args,dir=cwd)=>execFileSync(process.execPath,args,{cwd:dir,windowsHide:true,encoding:'utf8'})
  const [pack]=JSON.parse(run([npm,'pack','--ignore-scripts','--json','--pack-destination',cwd],'.'))
  const archivos=['package.json','ERRORS.md','README.md','LICENSE','NOTICE','THIRD_PARTY_NOTICES.md','assets.json',
    'assets/archivo/ArchivoSemiCondensed-Bold.ttf','assets/archivo/OFL.txt','scripts/reglas.mjs',
    ...readdirSync('src').filter(n=>n.endsWith('.mjs') && n!=='demo.mjs').map(n=>'src/'+n)]
  assert.deepEqual(pack.files.map(f=>f.path).sort(),archivos.sort())
  run([npm,'install','--ignore-scripts','--no-audit','--no-fund','--prefer-offline','./'+pack.filename])
  writeFileSync(join(cwd,'uso.mjs'),`
    import * as motor from 'shorts-engine'
    if(Object.keys(motor).join()!=='VERSION,chequear,entorno,renderizar') throw Error('exports')
    await import('shorts-engine/src/leer.mjs').then(()=>{throw Error('interno')},e=>{
      if(e.code!=='ERR_PACKAGE_PATH_NOT_EXPORTED') throw e
    })
    const resultado=await motor.renderizar(${JSON.stringify(escenas)},
      {trabajo:'vídeo final',palabras:${JSON.stringify(palabras)}})
    const [s]=resultado.salidas
    if(resultado.version!==motor.VERSION || s.id!=='uno' || s.informe.cuadros!==60 ||
      s.mp4!==s.informe.mp4 || !s.mp4.endsWith('/salida.mp4')) throw Error('resultado')
    if(!/^[a-f0-9]{64}$/.test(s.sha256)) throw Error('sha256')
  `)
  const {status,stdout,stderr}=spawnSync(process.execPath,['uso.mjs'],{cwd,windowsHide:true,
    encoding:'utf8',env:{...process.env,MOTOR_FFMPEG:'inexistente',MOTOR_PLAZO_MS:'0'}})
  assert.equal(status,0,stderr)
  assert.equal(stdout,'')
  assert.equal(stderr,'')
  const dir=join(cwd,'vídeo final')
  const [item]=JSON.parse(readFileSync(join(dir,'aprobado.json'))).salidas
  const ruta=join(dir,item.id,'corridas',item.corrida)
  assert.equal(hash(readFileSync(join(ruta,'salida.mp4'))),item.sha256['salida.mp4'])
  const linea=JSON.parse(readFileSync(join(ruta,'linea.json')))
  assert.equal(linea.versionMotor,motor.VERSION)
  assert.equal(linea.fuente.ruta,'assets/archivo/ArchivoSemiCondensed-Bold.ttf')
  assert.ok(!JSON.stringify(linea).includes(JSON.stringify(cwd).slice(1,-1)))

  // El ejemplo (docs/your-own-project.md) y los comandos (README), con el paquete instalado.
  const readme=readFileSync('README.md','utf8')
  const proyecto=readFileSync('docs/your-own-project.md','utf8')
  const ejemplos=[...proyecto.matchAll(/`my-video\/(\w+\.json)`:\n\n```json\n([\s\S]*?)```/g)]
  assert.deepEqual(ejemplos.map(e=>e[1]),['escenas.json','palabras.json'])
  const propio=join(cwd,'otra carpeta á')
  mkdirSync(propio)
  mkdirSync(join(cwd,'my-video'))
  for(const [,nombre,texto] of ejemplos) writeFileSync(join(cwd,'my-video',nombre),texto)
  const ordenes=[...readme.matchAll(/^npx --no-install shorts-engine (.+) my-video$/gm)].map(m=>m[1])
  assert.deepEqual(ordenes,['check','render'])
  // Las variables que deja npm test harían que npx mire el repositorio.
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^npm_/i.test(k)))
  const bin=join(cwd,'node_modules/.bin/shorts-engine')
  // Como dice el README, y el comando instalado desde otra carpeta.
  // En Windows se ejecuta el .cmd que crea npm.
  for(const [carpeta,proyecto,correr] of [
    [cwd,'my-video',orden=>spawnSync('npx --no-install shorts-engine '+orden+' my-video',
      {cwd,env,shell:true,windowsHide:true,encoding:'utf8'})],
    [propio,'../my-video',orden=>process.platform==='win32'
      ? spawnSync('"'+bin+'.cmd" '+orden+' ../my-video',{cwd:propio,shell:true,windowsHide:true,encoding:'utf8'})
      : spawnSync(bin,[orden,'../my-video'],{cwd:propio,encoding:'utf8'})]
  ]) {
    const [revision,render]=ordenes.map(correr)
    assert.equal(revision.status,0,revision.stderr)
    assert.equal(revision.stdout,'Check passed.\n')
    assert.equal(revision.stderr,'horizontal: checking\nvertical: checking\n')
    assert.equal(render.status,0,render.stderr)
    const videos=render.stdout.trimEnd().split('\n').map(l=>/^(\S+) (.+)$/.exec(l).slice(1))
    assert.deepEqual(videos.map(v=>v[0]),['horizontal','vertical'])
    for(const [id,mp4] of videos) {
      assert.ok(isAbsolute(mp4) && mp4.startsWith(join(carpeta,proyecto,'build',id)),mp4)
      assert.ok(mp4.endsWith('salida.mp4') && existsSync(mp4),mp4)
    }
    assert.equal(render.stderr,
      'Note: the sound is still test tones made from the word timings. Your voice is not used yet.\n'+
      'horizontal: checking\nvertical: checking\nchecking FFmpeg\n'+
      ['horizontal','vertical'].map(id=>['preparing audio','encoding video','verifying video']
        .map(etapa=>id+': '+etapa+'\n').join('')).join(''))
  }

  // Una foto llena cada formato, la otra deja espacio para el fondo.
  const fotos=join(cwd,'fotos')
  mkdirSync(join(fotos,'imagenes'),{recursive:true})
  const {salidas}=JSON.parse(readFileSync('ejemplos/demo/escenas.json'))
  const imagenes={}, tiempos={}
  const tomas=salidas.map(({id},i)=>{
    const c=i?createCanvas(1080,1920):createCanvas(1920,1080)
    const ctx=c.getContext('2d')
    ctx.fillStyle=i?'#773333':'#334477'
    ctx.fillRect(0,0,c.width,c.height)
    ctx.fillStyle='#779988'
    ctx.fillRect(0,0,c.width/2,c.height)
    imagenes[id]='fotos/imagenes/'+id+'.PNG'
    writeFileSync(join(cwd,imagenes[id]),c.encodeSync('png'))
    tiempos[id]=palabras.cielo
    return {id,anim:'imagen',ventana:96000,parametros:{imagen:id,titulo:id},voz:[{toma:id,frase:'Nube'}]}
  })
  const guion={version:1,fps:30,total:0,salidas,escenas:tomas}
  writeFileSync(join(fotos,'escenas.json'),JSON.stringify(guion))
  writeFileSync(join(fotos,'palabras.json'),JSON.stringify(tiempos))
  writeFileSync(join(cwd,'fotos.mjs'),`
    import { renderizar } from 'shorts-engine'
    await renderizar(${JSON.stringify(guion)},{trabajo:'api',imagenes:${JSON.stringify(imagenes)},
      palabras:${JSON.stringify(tiempos)}})
  `)
  run(['fotos.mjs'])
  const cli=spawnSync('npx --no-install shorts-engine render fotos',{cwd,env,shell:true,windowsHide:true,encoding:'utf8'})
  assert.equal(cli.status,0,cli.stderr)
  for (const destino of [join(cwd,'api'),join(fotos,'build')]) {
    const lote=JSON.parse(readFileSync(join(destino,'aprobado.json')))
    assert.deepEqual(lote.salidas.map(s=>s.id),['horizontal','vertical'])
    for (const {id,corrida} of lote.salidas) {
      const ruta=join(destino,id,'corridas',corrida)
      assert.ok(existsSync(join(ruta,'salida.mp4')))
      assert.equal(JSON.parse(readFileSync(join(ruta,'linea.json'))).escenas.length,2)
    }
  }

  // Como dice el README: con la grabación en voz/ y sin palabras.json.
  rmSync(join(cwd,'my-video/palabras.json'))
  mkdirSync(join(cwd,'my-video/voz'))
  wav(join(cwd,'my-video/voz/shape.wav'),voz('A square').audio)
  const [revision,render]=ordenes.map(orden=>spawnSync('npx --no-install shorts-engine '+orden+' my-video',
    {cwd,env,shell:true,windowsHide:true,encoding:'utf8'}))
  assert.equal(revision.status,0,revision.stderr)
  assert.equal(render.status,0,render.stderr)
  assert.equal(render.stdout.trimEnd().split('\n').length,2)
  assert.doesNotMatch(render.stderr,/test tones|Warning/)
})

test('chequeo en memoria, cancelación y limpieza',async t=>{
  const trabajo=temporal(t), config={trabajo,palabras}
  // El proceso ya tiene prioridad baja. Detectar incluso otro ajuste al mismo valor.
  const prioridad=t.mock.method(os,'setPriority')
  syncBuiltinESMExports()
  t.after(()=>{
    prioridad.mock.restore()
    syncBuiltinESMExports()
  })
  const estado=()=>[getPriority(),process.exitCode,...['SIGINT','SIGTERM'].map(s=>process.listenerCount(s))]
  const antes=estado()
  t.after(()=>{
    for(const llamada of prioridad.mock.calls) {
      assert.equal(llamada.arguments.length,2,'setPriority sin PID')
      assert.ok(llamada.arguments[0]>0 && llamada.arguments[0]!==process.pid)
    }
  })
  await assert.rejects(motor.renderizar(escenas,{palabras}),/trabajo/)
  const c=new AbortController()
  setImmediate(()=>c.abort())
  await assert.rejects(motor.chequear(escenas,{...config,signal:c.signal}),{name:'AbortError'})
  const [l]=await motor.chequear(escenas,{...config,ffmpeg:'inexistente'})
  assert.equal(l.cuadros,60)
  assert.deepEqual(readdirSync(trabajo),[])
  const indicador=join(trabajo,'aprobado.json'), lock=join(trabajo,'render.lock')
  writeFileSync(indicador,'anterior')
  mkdirSync(lock)
  const aviso=Error('aviso')
  const rechazo=motor.renderizar(escenas,{...config,alAvisar(...args){
    assert.equal(args.length,1)
    assert.equal(args[0].codigo,'CANDADO_RECUPERADO')
    throw aviso
  }})
  await assert.rejects(rechazo,/aviso/)
  await assert.rejects(rechazo,e=>e===aviso)
  assert.ok(!existsSync(lock))
  for(const modo of ['cancelar','fallar','segunda']) {
    const control=new AbortController()
    let hijo
    const guion=modo==='segunda'?{...escenas,salidas:[salida,{...salida,id:'dos'}]}:escenas
    await assert.rejects(motor.renderizar(guion,{...config,signal:control.signal,
      async alAvanzar({etapa,pid,id}) {
        assert.deepEqual(estado(),antes)
        if(modo==='segunda') {
          if(etapa==='salida' && id==='dos') control.abort()
        } else if(etapa==='CODIFICADOR') {
          hijo=pid
          if(modo==='fallar') throw Error('avance')
          control.abort()
        }
      }
    }),modo==='fallar'?/avance/:modo==='segunda'?{name:'AbortError'}:/cancelado/)
    if(modo!=='segunda') {
      assert.ok(hijo)
      assert.throws(()=>process.kill(hijo,0),{code:'ESRCH'})
    }
    assert.ok(!existsSync(lock))
    assert.equal(readFileSync(indicador,'utf8'),'anterior')
  }
})

test('el primer render fallido de una carpeta nueva no avisa del indicador',async t=>{
  const dir=temporal(t), candado=join(dir,'render.lock')
  const error=Error('render fallido')
  const alAvisar=t.mock.fn()
  await assert.rejects(trabajo(dir,cargar(escenas,palabras),()=>{ throw error },
    {candado,alAvisar}),e=>e===error)
  assert.equal(alAvisar.mock.callCount(),0)
  assert.ok(!existsSync(candado))
})

test('un aviso de limpieza no oculta el error del render',async t=>{
  const dir=temporal(t), candado=join(dir,'render.lock')
  writeFileSync(join(dir,'aprobado.json'),'{')
  const error=Error('render fallido')
  const alAvisar=t.mock.fn(()=>{ throw Error('aviso fallido') })
  await assert.rejects(trabajo(dir,cargar(escenas,palabras),()=>{ throw error },
    {candado,alAvisar}),e=>e===error)
  assert.equal(alAvisar.mock.callCount(),1)
  assert.equal(alAvisar.mock.calls[0].arguments[0].codigo,'INDICADOR_ILEGIBLE')
  assert.ok(!existsSync(candado))
  assert.equal(readFileSync(join(dir,'aprobado.json'),'utf8'),'{')
})

test('la limpieza termina antes del aviso y conserva el resultado publicado',async t=>{
  const dir=temporal(t)
  const vieja=id=>dir+'/'+id+'/corridas/anterior'
  for(const id of ['uno','dos']) mkdirSync(vieja(id),{recursive:true})
  const real=fs.rmSync
  const espia=t.mock.method(fs,'rmSync',(ruta,opciones)=>{
    if(ruta===vieja('uno')) throw Object.assign(Error('ocupada'),{code:'EBUSY'})
    return real(ruta,opciones)
  })
  syncBuiltinESMExports()
  const avisos=[]
  try {
    const {promesa,huella}=iniciar(motor.renderizar,{trabajo:dir,async alAvisar({codigo,mensaje}) {
      avisos.push([codigo,mensaje.split(' ').at(-1),existsSync(vieja('dos'))])
      throw Error('aviso fallido')
    }})
    const {salidas}=await promesa
    assert.deepEqual(avisos,[['LIMPIEZA_FALLIDA','EBUSY',false]])
    const aprobadas=JSON.parse(readFileSync(join(dir,'aprobado.json'))).salidas
    assert.deepEqual(salidas.map(s=>s.sha256),aprobadas.map(s=>s.sha256['salida.mp4']))
    assert.equal(salidas.length,2)
    comprobar(aprobadas.map(({id,corrida})=>
      JSON.parse(readFileSync(join(dir,id,'corridas',corrida,'linea.json')))),huella)
    assert.ok(!existsSync(join(dir,'render.lock')))
  } finally {
    espia.mock.restore()
    syncBuiltinESMExports()
  }
})

for(const etapa of ['chequeo','ENTORNO ffmpeg','ENTORNO ffprobe','salida','medición',
  'normalización','loudnorm','CODIFICADOR','sondeo','volumen','mezcla','firmas'])
test('cancelación en '+etapa,async t=>{
  const c=new AbortController(), motivo=Error('stop')
  await assert.rejects(motor.renderizar(escenas,{palabras,trabajo:temporal(t),signal:c.signal,
    alAvanzar(p) { if(p.etapa===etapa) c.abort(motivo) }
  }),e=>{
    assert.equal(e.name,'AbortError')
    assert.equal(e.codigo,'CANCELADO')
    assert.equal(e.errores[0].codigo,'CANCELADO')
    assert.equal(e.cause,motivo)
    assert.match(e.ingles,/The operation was canceled. Start again when ready./)
    return true
  })
})

test('la API distingue errores ajenos de fallas internas',async()=>{
  const causa=Object.freeze(Error('test'))
  for(const fn of [motor.chequear,motor.renderizar,motor.entorno]) {
    const signal=AbortSignal.abort(causa)
    await assert.rejects(fn===motor.entorno?fn({signal}):fn(escenas,{signal}),
      e=>e.codigo==='CANCELADO' && e.name==='AbortError' && e.cause===causa)
  }
  await assert.rejects(motor.entorno({async alAvanzar(){throw causa}}),e=>e===causa)
  await assert.rejects(motor.chequear({get version(){throw causa}}),e=>{
    assert.equal(e.codigo,'INESPERADO')
    assert.equal(e.cause,causa)
    assert.equal(e.message,'test')
    assert.equal(e.ingles,'The engine stopped unexpectedly. Check free disk space and folder permissions, then retry. If it happens again, report the error.')
    return true
  })
})

for(const code of ['ENOSPC','EACCES']) test('fallo de carpeta '+code,async t=>{
  const causa=Object.assign(Error('disk'),{code,codigo:'CANDADO_OCUPADO'})
  const espia=t.mock.method(fs,'mkdirSync',()=>{throw causa})
  syncBuiltinESMExports()
  try {
    await assert.rejects(motor.renderizar(escenas,{trabajo:'build',palabras}),e=>{
      assert.equal(e.codigo,'INESPERADO')
      assert.equal(e.errores[0].codigo,'INESPERADO')
      assert.equal(e.cause,causa)
      assert.equal(e.message,'disk')
      return true
    })
  } finally {
    espia.mock.restore()
    syncBuiltinESMExports()
  }
})
