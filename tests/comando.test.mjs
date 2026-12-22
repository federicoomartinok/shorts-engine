// El comando, sin FFmpeg: lo que necesita un proceso hijo lo reemplaza por Node.
// El render de verdad se prueba con el paquete instalado, en paquete.test.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync,existsSync,mkdirSync,mkdtempSync,readdirSync,rmSync,writeFileSync } from 'node:fs'
import { tmpdir,setPriority } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

setPriority(10)
const comando=new URL('../src/comando.mjs',import.meta.url).href
const USO=`Usage:
  shorts-engine check <folder>                  Check the script, recordings and word timings
  shorts-engine render <folder> [--out <dir>]   Check and render into <folder>/build or <dir>
  shorts-engine --help | --version
Put scene images in <folder>/imagenes/ and video clips in <folder>/clips/. Clips need FFmpeg.
Save voz.wav, voz.m4a or voz.mp3 next to escenas.json. Pause one second between phrases,
never in the middle. Or use one file per take in voz/ instead. Recordings need FFmpeg.
For background music, add musica.wav, musica.m4a or musica.mp3. It gets quieter under speech.
`
const TONOS='Note: the sound is still test tones made from the word timings. Your voice is not used yet.\n'
const escena={id:'inicio',anim:'tarjeta',ventana:96000,parametros:{rotulo:'01',texto:'Una nube'},
  voz:[{toma:'cielo',frase:'Nube'}]}
const guion={version:1,fps:30,total:0,salidas:[{id:'uno',formato:'horizontal',zonas:[
  {nombre:'general',arriba:54,derecha:96,abajo:54,izquierda:96}
]}],escenas:[escena]}
const palabras={cielo:[{palabra:'Nube',inicio:16000,fin:48000}]}

// Una carpeta de trabajo con el proyecto en «mi vídeo».
function proyecto(t,escenas=guion,tiempos=palabras) {
  const cwd=mkdtempSync(join(tmpdir(),'comando á '))
  t.after(()=>rmSync(cwd,{recursive:true,force:true}))
  const dir=join(cwd,'mi vídeo')
  mkdirSync(dir)
  for(const [nombre,valor] of [['escenas.json',escenas],['palabras.json',tiempos]]) {
    if(valor!==null) writeFileSync(join(dir,nombre),typeof valor==='string'?valor:JSON.stringify(valor))
  }
  return {cwd,dir}
}

// antes es código que corre en el mismo proceso, antes del comando.
function correr(args,{cwd,antes='',env}={}) {
  const programa=`
    import cp from 'node:child_process'
    import { syncBuiltinESMExports } from 'node:module'
    ${antes}
    process.argv=[process.execPath,'comando',...${JSON.stringify(args)}]
    await import('${comando}')
  `
  const r=spawnSync(process.execPath,['--input-type=module','-e',programa],
    {cwd,windowsHide:true,encoding:'utf8',timeout:60000,env:{...process.env,...env}})
  assert.ifError(r.error)
  return {status:r.status,stdout:r.stdout,stderr:r.stderr}
}

// Cada proceso que se intente arrancar queda anotado en stdout.
const SIN_PROCESOS=`
  for(const n of ['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork'])
    cp[n]=()=>{ console.log('PROCESS',n); throw Object.assign(Error('no'),{code:'EPERM'}) }
  syncBuiltinESMExports()
`
const hijo=(programa,despues='')=>`
  const spawn=cp.spawn
  cp.spawn=()=>{
    const h=spawn(process.execPath,['-e',${JSON.stringify(programa)}],{windowsHide:true})
    ${despues}
    return h
  }
  syncBuiltinESMExports()
`

test('ayuda, versión y uso equivocado',t=>{
  const {cwd}=proyecto(t)
  assert.deepEqual(correr(['--help'],{cwd}),{status:0,stdout:USO,stderr:''})
  assert.deepEqual(correr(['--version'],{cwd}),{status:0,stdout:'0.1.0\n',stderr:''})
  for(const args of [[],['check'],['nada','mi vídeo'],['check','mi vídeo','otra'],['check',''],
    ['check','mi vídeo','--nada'],['check','mi vídeo','--out','x'],['render','mi vídeo','--out'],
    ['render','mi vídeo','--out',''],['--help','check'],['--version','--help']])
    assert.deepEqual(correr(args,{cwd}),{status:1,stdout:'',stderr:USO},args.join(' '))
  assert.deepEqual(readdirSync(cwd),['mi vídeo'])
})

test('el comando conserva la medida y el límite de AUDIO_BANDA',t=>{
  const {cwd}=proyecto(t)
  const antes=`
    import fs from 'node:fs'
    import { error } from '${new URL('../src/errores.mjs',import.meta.url).href}'
    const leer=fs.readFileSync
    fs.readFileSync=(ruta,...args)=>{
      if(String(ruta).endsWith('escenas.json'))
        throw error('AUDIO_BANDA',{i:1,rms:0.013104,max:0.01},'QA AUDIO')
      return leer(ruta,...args)
    }
    syncBuiltinESMExports()
  `
  const r=correr(['check','mi vídeo'],{cwd,antes})
  assert.equal(r.status,1)
  assert.match(r.stderr,/AUDIO_BANDA: Video compression changed the sound\. Your recording is fine\. Use FFmpeg 9\.1\. If you already do, report this error \(audio band 1, 0\.013104 RMS, limit 0\.01\)\./)
})

test('check no escribe ni arranca procesos',t=>{
  const {cwd,dir}=proyecto(t)
  assert.deepEqual(correr(['check','mi vídeo'],{cwd,antes:SIN_PROCESOS}),
    {status:0,stdout:'Check passed.\n',stderr:'uno: checking\n'})
  assert.deepEqual(readdirSync(cwd),['mi vídeo'])
  assert.deepEqual(readdirSync(dir).sort(),['escenas.json','palabras.json'])
  // El mismo detector sí ve el proceso que arranca render.
  assert.match(correr(['render','mi vídeo'],{cwd,antes:SIN_PROCESOS}).stdout,/^PROCESS spawn$/m)
})

test('varios errores juntos, uno por línea',t=>{
  const {cwd}=proyecto(t,{...guion,escenas:[
    {id:'inicio',anim:'tarjeta',parametros:{rotulo:'01',texto:'Una nube'},voz:[],subtitulos:{palabras:1}},
    {...escena,id:'final',voz:[{toma:'mar',frase:'Ola'}]}
  ]})
  assert.deepEqual(correr(['check','mi vídeo'],{cwd}),{status:1,stdout:'',stderr:
    'VENTANA_FALTA: Scene inicio — A silent scene needs a duration. Set ventana in samples.\n'+
    'SUBTITULOS_SIN_VOZ: Scene inicio — Captions need speech. Add a voice take or remove subtitulos.\n'+
    'TOMA_DESCONOCIDA: Scene final, Take mar — This take is missing. Add it to palabras or correct the take ID.\n'})
})

test('fallas de carpeta y de archivo',t=>{
  const {cwd,dir}=proyecto(t,null,null)
  const falla=(args,stderr)=>assert.deepEqual(correr(args,{cwd}),{status:1,stdout:'',stderr})
  const sinCarpeta=ruta=>'CARPETA_FALTA: Folder '+ruta+' — This folder does not exist. Check the path.\n'
  const falta=a=>'ARCHIVO_FALTA: Folder '+dir+' — The file '+a+' is missing. Add it to this folder.\n'
  const mal=(a,donde='')=>'JSON_INVALIDO: Folder '+dir+' — The file '+a+' is not valid JSON'+donde+
    '. Check commas, quotes and brackets.\n'
  falla(['check','no está'],sinCarpeta(join(cwd,'no está')))
  falla(['check','mi vídeo'],falta('escenas.json')+falta('palabras.json'))
  writeFileSync(join(dir,'escenas.json'),JSON.stringify(guion))
  falla(['check','mi vídeo'],falta('palabras.json'))
  falla(['check','mi vídeo/escenas.json'],sinCarpeta(join(dir,'escenas.json')))
  writeFileSync(join(dir,'palabras.json'),'{\n  "cielo": [],\n}\n')
  falla(['check','mi vídeo'],mal('palabras.json',' at line 3, column 1'))
  writeFileSync(join(dir,'palabras.json'),'{"cielo": [')
  falla(['check','mi vídeo'],mal('palabras.json',' at line 1, column 12'))
  // Node no dice dónde está este.
  writeFileSync(join(dir,'palabras.json'),'[1,]')
  falla(['check','mi vídeo'],mal('palabras.json'))
})

test('acepta los archivos con BOM',t=>{
  const {cwd}=proyecto(t,'\uFEFF'+JSON.stringify(guion),'\uFEFF'+JSON.stringify(palabras))
  assert.equal(correr(['check','mi vídeo'],{cwd}).stdout,'Check passed.\n')
})

test('una falla inesperada muestra el mensaje original y no la traza',t=>{
  const {cwd,dir}=proyecto(t,null)
  mkdirSync(join(dir,'escenas.json'))
  const r=correr(['check','mi vídeo'],{cwd})
  assert.equal(r.status,1)
  assert.match(r.stderr,/^INESPERADO: The engine stopped unexpectedly\. [^\n]+\nOriginal message: EISDIR[^\n]+\n$/)
})

test('FFmpeg ausente sale con 2',t=>{
  const {cwd,dir}=proyecto(t)
  assert.deepEqual(correr(['render','mi vídeo'],{cwd,env:{MOTOR_FFMPEG:'inexistente'}}),{status:2,stdout:'',
    stderr:TONOS+'uno: checking\n'+
    'PROGRAMA_AUSENTE: Could not find inexistente. Install version 9.1 or check its path.\n'})
  assert.ok(!existsSync(join(dir,'build/render.lock')))
  // El plazo sale de la misma variable que en la demo.
  const r=correr(['render','mi vídeo'],{cwd,env:{MOTOR_PLAZO_MS:'0'}})
  assert.equal(r.status,2)
  assert.match(r.stderr,/^PLAZO_INVALIDO: The timeout is 0 ms\./m)
})

test('una falla de FFmpeg muestra aparte sus últimas líneas',t=>{
  const {cwd}=proyecto(t)
  const antes=hijo('for(let i=1;i<=8;i++) console.error("line "+i); process.exitCode=1')
  assert.deepEqual(correr(['render','mi vídeo'],{cwd,antes}),{status:2,stdout:'',
    stderr:TONOS+'uno: checking\nchecking FFmpeg\n'+
    'PROCESO_FALLIDO: ffmpeg failed during FFmpeg setup. Check the installation and available disk space, then retry.\n'+
    'Technical details:\n  line 4\n  line 5\n  line 6\n  line 7\n  line 8\n'})
})

test('si FFmpeg deja de avanzar al codificar, PLAZO_VENCIDO y sale con 2',t=>{
  const {cwd}=proyecto(t)
  // Un FFmpeg de Node que responde cada paso y se queda quieto al codificar.
  const falso=`
    const args=process.argv.slice(1)
    if(args[0]==='-encoders') console.log('libx264'), console.error('ffmpeg version 9.1')
    else if(args[0]==='-version') console.log('ffprobe version 9.1')
    else if(args.includes('ebur128=peak=true')) console.error('Summary: I: -14.0 LUFS Peak: -3.0 dBTP')
    else if(args.includes('rawvideo')) {
      console.error('quieto')
      process.stdin.resume()
      setTimeout(()=>{},60000)
    } else console.error(JSON.stringify({input_i:'-14',input_tp:'-3',input_lra:'1',input_thresh:'-24',
      target_offset:'0',normalization_type:'linear',output_tp:'-3'}))
  `
  const antes=`
    const spawn=cp.spawn
    cp.spawn=(bin,args)=>spawn(process.execPath,['-e',${JSON.stringify(falso)},'--',...args],{windowsHide:true})
    syncBuiltinESMExports()
  `
  const r=correr(['render','mi vídeo'],{cwd,antes,env:{MOTOR_PLAZO_MS:'5000'}})
  assert.equal(r.status,2,r.stderr)
  assert.equal(r.stdout,'')
  // Antes del error puede haber avisos; el final es lo que ve el lector.
  const final='uno: encoding video\n'
  assert.ok(r.stderr.includes(final),r.stderr)
  assert.ok(r.stderr.endsWith(
    'PLAZO_VENCIDO: Output uno — ffmpeg made no progress for 5000 ms during video encoding. '+
    'Close other applications or increase the timeout.\nTechnical details:\n  quieto\n'),r.stderr)
  assert.ok(!existsSync(join(cwd,'mi vídeo/build/render.lock')))
})

test('si la salida es un archivo, lo dice y sale con 1',t=>{
  const {cwd,dir}=proyecto(t)
  writeFileSync(join(cwd,'salida'),'x')
  writeFileSync(join(dir,'build'),'x')
  const falla=destino=>({status:1,stdout:'',stderr:TONOS+'DESTINO_ES_ARCHIVO: The output path '+destino+
    ' is a file, not a folder. Choose a folder with --out.\n'})
  assert.deepEqual(correr(['render','mi vídeo','--out','salida'],{cwd,antes:SIN_PROCESOS}),falla(join(cwd,'salida')))
  assert.deepEqual(correr(['render','mi vídeo'],{cwd,antes:SIN_PROCESOS}),falla(join(dir,'build')))
})

test('si la salida queda por adentro de un archivo, nombra el archivo y sale con 1',t=>{
  const {cwd}=proyecto(t)
  writeFileSync(join(cwd,'salida'),'x')
  const falla={status:1,stdout:'',stderr:TONOS+'DESTINO_ES_ARCHIVO: The output path '+join(cwd,'salida')+
    ' is a file, not a folder. Choose a folder with --out.\n'}
  for(const out of ['salida/sub','salida/sub/más'])
    assert.deepEqual(correr(['render','mi vídeo','--out',out],{cwd,antes:SIN_PROCESOS}),falla)
  // Control: una carpeta que todavía no existe pasa este control y sigue hasta FFmpeg.
  assert.equal(correr(['render','mi vídeo','--out','nueva/sub'],{cwd,env:{MOTOR_FFMPEG:'inexistente'}}).status,2)
})

// Como en Linux cuando el proceso ya corre con un nice mayor que 10.
const prioridad=codigo=>`
  const os=process.getBuiltinModule('node:os')
  os.setPriority=()=>{ throw Object.assign(Error('no se pudo'),{code:'ERR_SYSTEM_ERROR',info:{code:'${codigo}'}}) }
  syncBuiltinESMExports()
`

test('sin permiso para bajar la prioridad, el comando sigue',t=>{
  const {cwd,dir}=proyecto(t)
  const bien={status:0,stdout:'Check passed.\n',stderr:'uno: checking\n'}
  // En Linux, primero de verdad.
  if(process.platform==='linux') {
    const r=spawnSync('nice',['-n','15',process.execPath,fileURLToPath(comando),'check',dir],{encoding:'utf8',timeout:60000})
    assert.deepEqual([r.status,r.stdout],[0,'Check passed.\n'],r.stderr)
  }
  for(const codigo of ['EACCES','EPERM'])
    assert.deepEqual(correr(['check','mi vídeo'],{cwd,antes:prioridad(codigo)}),bien)
  assert.equal(correr(['render','mi vídeo'],{cwd,antes:prioridad('EACCES'),env:{MOTOR_FFMPEG:'inexistente'}}).status,2)
  // Otra falla del sistema no se ignora.
  assert.match(correr(['check','mi vídeo'],{cwd,antes:prioridad('EINVAL')}).stderr,/^INESPERADO: /)
})

test('sin permiso para bajar la prioridad, la demo sigue',t=>{
  const {cwd}=proyecto(t)
  mkdirSync(join(cwd,'ejemplos/demo'),{recursive:true})
  for(const archivo of ['escenas.json','palabras.json'])
    copyFileSync('ejemplos/demo/'+archivo,join(cwd,'ejemplos/demo',archivo))
  const demo=new URL('../src/demo.mjs',import.meta.url).href
  const correrDemo=(comandoDeNode)=>spawnSync(comandoDeNode[0],comandoDeNode.slice(1),
    {cwd,windowsHide:true,encoding:'utf8',timeout:60000,env:{...process.env,MOTOR_FFMPEG:'inexistente'}})
  if(process.platform==='linux') {
    const real=correrDemo(['nice','-n','15',process.execPath,fileURLToPath(demo)])
    assert.equal(real.status,2,real.stderr)
  }
  const r=correrDemo([process.execPath,'--input-type=module','-e',
    "import { syncBuiltinESMExports } from 'node:module'"+prioridad('EACCES')+"await import('"+demo+"')"])
  // Llega hasta buscar FFmpeg.
  assert.equal(r.status,2,r.stderr)
})

test('candado ocupado sale con 3, sin mostrar el proceso dueño',t=>{
  const {cwd}=proyecto(t)
  mkdirSync(join(cwd,'salida/render.lock'),{recursive:true})
  writeFileSync(join(cwd,'salida/render.lock/ajeno.pid'),String(process.pid))
  assert.deepEqual(correr(['render','mi vídeo','--out','salida'],{cwd}),{status:3,stdout:'',
    stderr:TONOS+'uno: checking\n'+
    'CANDADO_OCUPADO: Another render is using this output folder. Wait for it to finish before retrying.\n'})
})

test('Ctrl+C cancela, libera el candado y sale con 130',t=>{
  const {cwd}=proyecto(t)
  // En Windows no se puede mandar la señal de consola: se emite en el proceso.
  const antes=hijo('setTimeout(()=>{},30000)',`h.once('spawn',()=>{
    console.log('lock',(process.getBuiltinModule('node:fs')).existsSync('salida/render.lock'))
    if(process.platform==='win32') process.emit('SIGINT')
    else process.kill(process.pid,'SIGINT')
  })`)
  assert.deepEqual(correr(['render','mi vídeo','--out','salida'],{cwd,antes}),{status:130,stdout:'lock true\n',
    stderr:TONOS+'uno: checking\nchecking FFmpeg\nCANCELADO: The operation was canceled. Start again when ready.\n'})
  assert.deepEqual(readdirSync(join(cwd,'salida')),[])
})
