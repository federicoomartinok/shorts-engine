import { createCanvas } from '@napi-rs/canvas'
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync,spawnSync } from 'node:child_process'
import { copyFileSync,existsSync,mkdirSync,readFileSync,readdirSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { join,dirname,isAbsolute } from 'node:path'
import { hash } from '../scripts/reglas.mjs'
import * as motor from '../src/index.mjs'
import { voz,wav } from './voces.mjs'
import { escenas,palabras,temporal } from './paquete.mjs'

setPriority(10)

test('paquete instalado desde otra carpeta',t=>{
  const cwd=temporal(t)
  const npm=process.env.npm_execpath??join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js')
  const run=(args,dir=cwd)=>execFileSync(process.execPath,args,{cwd:dir,windowsHide:true,encoding:'utf8'})
  const [pack]=JSON.parse(run([npm,'pack','--ignore-scripts','--json','--pack-destination',cwd],'.'))
  const archivos=['package.json','ERRORS.md','README.md','LICENSE','NOTICE','THIRD_PARTY_NOTICES.md','assets.json',
    'assets/archivo/ArchivoSemiCondensed-Black.ttf','assets/archivo/OFL.txt','scripts/reglas.mjs',
    ...readdirSync('src').filter(n=>n.endsWith('.mjs') && n!=='demo.mjs').map(n=>'src/'+n)]
  assert.deepEqual(pack.files.map(f=>f.path).sort(),archivos.sort())
  run([npm,'install','--ignore-scripts','--no-audit','--no-fund','--prefer-offline','./'+pack.filename])

  // Every link and picture of the installed README: in the package, or a full address.
  const REPO=/^https:\/\/(?:github\.com\/federicoomartinok\/shorts-engine\/blob|raw\.githubusercontent\.com\/federicoomartinok\/shorts-engine)\/main\//
  const instalado=join(cwd,'node_modules/shorts-engine')
  const enlaces=[...readFileSync(join(instalado,'README.md'),'utf8').matchAll(/\]\(([^)\s]+)\)|(?:src|href)="([^"]+)"/g)]
    .map(m=>(m[1]??m[2]).split('#')[0]).filter(Boolean)
  assert.ok(enlaces.length>20,String(enlaces.length))
  assert.deepEqual(enlaces.filter(e=>REPO.test(e) ? !existsSync(e.replace(REPO,'')) :
    !/^https?:/.test(e) && !existsSync(join(instalado,e))),[],'These README links lead nowhere from the package')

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
    const {composicion}=s.informe
    if(composicion?.version!==1 || !composicion.escenas.length || composicion.etapas.map(e=>e.nombre).join()!=='chequeo,render,verificacion' ||
      !composicion.etapas.every(e=>e.ms>=0)) throw Error('composicion')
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
  assert.equal(linea.fuente.ruta,'assets/archivo/ArchivoSemiCondensed-Black.ttf')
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

// The guide sends people to a published file, not to the code of this branch. A copy
// of that file is kept here, so this needs no download. assets.json has its hash.
test('the package that the guide tells people to install runs the example of the guide',t=>{
  const guia=readFileSync('docs/your-own-project.md','utf8')
  const direcciones=[...guia.matchAll(/^npm install (\S+)$/gm)].map(m=>m[1])
  assert.equal(direcciones.length,1)
  const copias=JSON.parse(readFileSync('assets.json')).filter(a=>a.ruta.startsWith('tests/publicado/'))
  assert.deepEqual(copias.map(a=>a.origen),direcciones,
    'Publish the release first, then download its file into tests/publicado/ in place of the previous one, and then update assets.json')
  assert.deepEqual(readdirSync('tests/publicado').map(n=>'tests/publicado/'+n),[copias[0].ruta])
  assert.equal(hash(readFileSync(copias[0].ruta)),copias[0].sha256)
  const [,version]=/\/v([^/]+)\/shorts-engine-\1\.tgz$/.exec(direcciones[0])

  const cwd=temporal(t)
  const npm=process.env.npm_execpath??join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js')
  copyFileSync(copias[0].ruta,join(cwd,'motor.tgz'))
  execFileSync(process.execPath,[npm,'install','--ignore-scripts','--no-audit','--no-fund','--prefer-offline','./motor.tgz'],
    {cwd,windowsHide:true,encoding:'utf8'})
  assert.equal(JSON.parse(readFileSync(join(cwd,'node_modules/shorts-engine/package.json'))).version,version)

  const ejemplos=[...guia.matchAll(/`my-video\/(\w+\.json)`:\n\n```json\n([\s\S]*?)```/g)]
  assert.deepEqual(ejemplos.map(e=>e[1]),['escenas.json','palabras.json'])
  mkdirSync(join(cwd,'my-video'))
  for(const [,nombre,texto] of ejemplos) writeFileSync(join(cwd,'my-video',nombre),texto)
  const ordenes=[...guia.matchAll(/^(npx --no-install shorts-engine (?:check|render) my-video)$/gm)].map(m=>m[1])
  assert.equal(ordenes.length,2)
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^npm_/i.test(k)))
  const [revision,render]=ordenes.map(orden=>spawnSync(orden,{cwd,env,shell:true,windowsHide:true,encoding:'utf8'}))
  assert.equal(revision.status,0,revision.stderr)
  assert.equal(revision.stdout,'Check passed.\n')
  assert.equal(render.status,0,render.stderr)
  const videos=render.stdout.trimEnd().split('\n').map(l=>/^(\S+) (.+)$/.exec(l).slice(1))
  assert.deepEqual(videos.map(v=>v[0]),['horizontal','vertical'])
  for(const [,mp4] of videos) {
    assert.ok(existsSync(mp4),mp4)
    const linea=JSON.parse(readFileSync(join(dirname(mp4),'linea.json')))
    assert.equal(linea.versionMotor,version)
    assert.deepEqual([linea.fps,linea.escenas.length,linea.escenas[0].parametros.texto],[30,1,'A square'])
    // Start and length of each word, from inicio and fin in the example.
    assert.deepEqual(linea.escenas[0].voz[0].palabras.map(p=>[p.muestra,p.largo]),[[24000,12000],[43200,28800]])
  }
})
