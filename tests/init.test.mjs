// shorts-engine init: what it writes, which folders it takes and what is left when it does not end well.
// Nothing here renders; tests/init-render.test.mjs does.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync,spawnSync } from 'node:child_process'
import { chmodSync,existsSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,renameSync,rmSync,
  symlinkSync,writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname,join,relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { filesOf } from '../src/files.mjs'
import { commandsFor,init } from '../src/init.mjs'

const command=fileURLToPath(new URL('../src/comando.mjs',import.meta.url))
const FILES=['README.txt','images/','images/square.png','script.json','words.json']

function temporal(t) {
  const dir=mkdtempSync(join(tmpdir(),'init á '))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
// Every file and folder inside, with what each file has. Links are listed and not entered.
function tree(dir,base=dir) {
  return readdirSync(dir).sort().flatMap(name=>{
    const path=join(dir,name), rel=relative(base,path).replaceAll('\\','/'), stat=lstatSync(path)
    if (stat.isSymbolicLink()) return [[rel,'link']]
    if (stat.isDirectory()) return [[rel+'/'],...tree(path,base)]
    return [[rel,readFileSync(path).toString('base64')]]
  })
}
const names=dir=>tree(dir).map(e=>e[0])
const run=(cwd,args,node=[],env=process.env)=>spawnSync(process.execPath,[...node,command,...args],
  {cwd,env,encoding:'utf8',windowsHide:true})
const refused=(cwd,written,line)=>{
  const before=tree(cwd), r=run(cwd,['init',written])
  assert.deepEqual([r.status,r.stdout,r.stderr],[1,'',line+'\n'])
  assert.deepEqual(tree(cwd),before)
}

test('creates a missing folder, and the ones above it, and says what to run next',t=>{
  const cwd=temporal(t)
  const r=run(cwd,['init','videos/my-video'])
  assert.deepEqual([r.status,r.stderr],[0,''])
  assert.equal(r.stdout,'Created videos/my-video with script.json, words.json, images/ and README.txt.\n'+
    'Next:\n'+
    '  npx --no-install shorts-engine check videos/my-video\n'+
    '  npx --no-install shorts-engine render videos/my-video\n'+
    'The render needs FFmpeg. The sound is test tones until you add your voice: see README.txt.\n')
  assert.deepEqual(names(join(cwd,'videos/my-video')),FILES)
  assert.deepEqual(readdirSync(cwd),['videos'])
})

test('uses an empty folder, and the project passes check with no warning',t=>{
  const cwd=temporal(t)
  mkdirSync(join(cwd,'my video á'))
  writeFileSync(join(cwd,'beside.txt'),'mine')
  const r=run(cwd,['init','my video á'])
  assert.equal(r.status,0,r.stderr)
  assert.match(r.stdout,/^ {2}npx --no-install shorts-engine check "my video á"$/m)
  assert.deepEqual(names(cwd),['beside.txt','my video á/',...FILES.map(f=>'my video á/'+f)])
  assert.equal(readFileSync(join(cwd,'beside.txt'),'utf8'),'mine')
  const checked=run(cwd,['check','my video á'])
  assert.deepEqual([checked.status,checked.stdout,checked.stderr],[0,'Check passed.\n','wide: checking\ntall: checking\n'])
})

test('the video lasts from 8 to 12 seconds and README.txt names what exists',t=>{
  const cwd=temporal(t), folder=join(cwd,'my-video')
  assert.equal(run(cwd,['init','my-video']).status,0)
  const readme=readFileSync(join(folder,'README.txt'),'utf8')
  const script=JSON.parse(readFileSync(join(folder,'script.json'),'utf8'))
  const words=JSON.parse(readFileSync(join(folder,'words.json'),'utf8'))
  const samples=script.scenes.reduce((n,{voice})=>n+voice.reduce((s,v)=>s+words[v.take].at(-1).end+v.pause,0),0)
  assert.ok(samples>=8*48000 && samples<=12*48000,String(samples/48000))
  for (const name of ['script.json','words.json','images/square.png','README.txt']) {
    assert.ok(readme.includes(name),name)
    assert.ok(existsSync(join(folder,name)),name)
  }
  assert.deepEqual([...readme.matchAll(/^ {2}(npx .*)$/gm)].map(m=>m[1]),commandsFor('my-video').commands)
  // The sentences to record are the phrases of the script, in order.
  assert.deepEqual([...readme.matchAll(/^ {5}(.+)$/gm)].map(m=>m[1]),script.scenes.flatMap(s=>s.voice.map(v=>v.phrase)))
  // Each name given for the recording is one that the engine reads.
  rmSync(join(folder,'words.json'))
  for (const name of ['voice.wav','voice.m4a','voice.mp3']) {
    assert.ok(readme.includes(name),name)
    writeFileSync(join(folder,name),'')
    assert.equal(filesOf(folder).recording,name)
    rmSync(join(folder,name))
  }
})

test('a folder with anything inside is refused and nothing changes',t=>{
  for (const [inside,make] of [['a file',p=>writeFileSync(join(p,'notes.txt'),'mine')],
    ['a hidden file',p=>writeFileSync(join(p,'.hidden'),'')],['an empty folder',p=>mkdirSync(join(p,'images'))],
    ['a project',p=>writeFileSync(join(p,'script.json'),'{}')]]) {
    const cwd=temporal(t), folder=join(cwd,'my-video')
    mkdirSync(folder)
    make(folder)
    refused(cwd,'my-video','FOLDER_NOT_EMPTY: Folder '+folder+
      ' — This folder already has files. Nothing was changed. Choose a new folder or an empty one.')
    assert.ok(inside)
  }
})

test('a file, or a path through a file, is refused',t=>{
  const cwd=temporal(t), file=join(cwd,'notes')
  writeFileSync(file,'mine')
  const line='FOLDER_IS_FILE: Folder '+file+' — This is a file, not a folder. Nothing was changed. '+
    'Choose a new folder or an empty one.'
  refused(cwd,'notes',line)
  refused(cwd,'notes/my-video',line)
})

test('a link is refused, also a junction, to an empty folder or to none',t=>{
  const cwd=temporal(t)
  mkdirSync(join(cwd,'target'))
  // On Windows this makes a junction, which needs no permission; elsewhere the type is ignored.
  symlinkSync(join(cwd,'target'),join(cwd,'link'),'junction')
  symlinkSync(join(cwd,'gone'),join(cwd,'broken'),'junction')
  for (const name of ['link','broken']) for (const written of [name,name+'/'])
    refused(cwd,written,'FOLDER_IS_LINK: Folder '+join(cwd,name)+
      ' — This folder is a link. Nothing was changed. Choose a folder that is not a link.')
  assert.deepEqual(readdirSync(join(cwd,'target')),[])
  assert.equal(existsSync(join(cwd,'gone')),false)
})

test('a folder without permission to write is a clear error',t=>{
  const cwd=temporal(t), locked=join(cwd,'locked')
  mkdirSync(locked)
  const windows=process.platform==='win32'
  // Everyone, by its SID, may not create files or folders there.
  const lock=()=>windows ? execFileSync('icacls',[locked,'/deny','*S-1-1-0:(WD,AD)'],{windowsHide:true}) : chmodSync(locked,0o555)
  const unlock=()=>windows ? execFileSync('icacls',[locked,'/remove:d','*S-1-1-0'],{windowsHide:true}) : chmodSync(locked,0o755)
  lock()
  try {
    for (const written of ['locked','locked/my-video'])
      refused(cwd,written,'FOLDER_NOT_WRITABLE: Folder '+join(cwd,written)+
        ' — Cannot write here: permission was denied. Choose a folder where you can create files.')
  } finally { unlock() }
})

// A run that starts with no folder, or with an empty one, and the steps that it takes.
async function starts(t,use) {
  for (const existing of [false,true]) {
    const fresh=()=>{
      const cwd=temporal(t)
      writeFileSync(join(cwd,'beside.txt'),'mine')
      if (existing) mkdirSync(join(cwd,'a'))
      return {cwd,folder:existing ? join(cwd,'a') : join(cwd,'a/b/c'),before:tree(cwd)}
    }
    const steps=[], {folder}=fresh()
    await init(folder,{onStep:path=>steps.push(path)})
    // The folders that are missing, images/, the four files and the last look.
    assert.equal(steps.length,existing ? 6 : 9)
    await use(fresh,steps.length)
  }
}

test('a failure at any step removes what this run created and nothing else',async t=>{
  await starts(t,async (fresh,count)=>{
    for (let at=0;at<count;at++) {
      const {cwd,folder,before}=fresh(), broken=Error('broken')
      let n=0
      await assert.rejects(init(folder,{onStep:()=>{ if (n++===at) throw broken }}),e=>e===broken)
      assert.deepEqual(tree(cwd),before,'step '+at)
    }
  })
})

test('a file that is left half written is removed',async t=>{
  await starts(t,async fresh=>{
    for (let at=0;at<4;at++) {
      const {cwd,folder,before}=fresh()
      let n=0
      const write=async(file,data)=>{
        if (n++!==at) return file.writeFile(data)
        await file.writeFile(data.slice(0,5))
        throw Object.assign(Error('no space left'),{code:'ENOSPC'})
      }
      await assert.rejects(init(folder,{write}),{code:'ENOSPC'})
      assert.deepEqual(tree(cwd),before,'file '+at)
    }
  })
})

test('a cancellation at any step removes what this run created',async t=>{
  await starts(t,async (fresh,count)=>{
    for (let at=0;at<count;at++) {
      const {cwd,folder,before}=fresh(), control=new AbortController()
      let n=0
      await assert.rejects(init(folder,{signal:control.signal,onStep:()=>{ if (n++===at) control.abort('cancelado') }}),
        {codigo:'CANCELADO'})
      assert.deepEqual(tree(cwd),before,'step '+at)
    }
  })
})

test('the command cancels with the exit code of a cancellation and leaves nothing',t=>{
  const cwd=temporal(t)
  // Sends the signal as soon as the command listens for it.
  const signal="process.on('newListener',n=>{ if(n==='SIGINT') setImmediate(()=>process.emit('SIGINT')) })"
  const r=run(cwd,['init','my-video'],['--import','data:text/javascript,'+encodeURIComponent(signal)])
  assert.deepEqual([r.status,r.stdout,r.stderr],[130,'','CANCELED: The operation was canceled. Start again when ready.\n'])
  assert.deepEqual(readdirSync(cwd),[])
})

test('a file that appears while it works is never replaced or removed',async t=>{
  for (const [when,appears] of [['script.json','script.json'],['script.json','README.txt'],['words.json','images/square.png']]) {
    const cwd=temporal(t), folder=join(cwd,'my-video')
    await assert.rejects(init(folder,{onStep:path=>{
      if (path===join(folder,when)) writeFileSync(join(folder,appears),'mine')
    }}),{codigo:'FOLDER_NOT_EMPTY'})
    // The folders that now have it stay.
    const kept=appears.includes('/') ? ['my-video/','my-video/images/','my-video/'+appears] : ['my-video/','my-video/'+appears]
    assert.deepEqual(names(cwd),kept,appears)
    assert.equal(readFileSync(join(folder,appears),'utf8'),'mine')
  }
})

test('a folder or a file that takes the place of a created one stays',async t=>{
  const cwd=temporal(t), folder=join(cwd,'my-video')
  await assert.rejects(init(folder,{onStep:path=>{
    // The last look, when everything is written.
    if (path!==folder || !existsSync(join(folder,'README.txt'))) return
    // Made beside the old one, so that it is another file and not the same one again.
    writeFileSync(join(cwd,'other'),'mine')
    renameSync(join(cwd,'other'),join(folder,'script.json'))
    throw Error('broken')
  }}),/broken/)
  assert.deepEqual(names(cwd),['my-video/','my-video/script.json'])
  assert.equal(readFileSync(join(folder,'script.json'),'utf8'),'mine')
})

test('a folder that gets a file before the first one is written is refused',async t=>{
  const cwd=temporal(t), folder=join(cwd,'my-video')
  mkdirSync(folder)
  await assert.rejects(init(folder,{onStep:path=>{
    if (path===join(folder,'images')) mkdirSync(path)
  }}),{codigo:'FOLDER_NOT_EMPTY'})
  assert.deepEqual(names(cwd),['my-video/','my-video/images/'])
})

test('starts no process and opens no connection',t=>{
  const cwd=temporal(t)
  const block=`import cp from 'node:child_process'; import net from 'node:net'; import { syncBuiltinESMExports } from 'node:module'
    const no=()=>{ process.stderr.write('BLOCKED'); process.exit(9) }
    for (const k of ['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork']) cp[k]=no
    net.Socket.prototype.connect=no; globalThis.fetch=no; syncBuiltinESMExports()`
  const r=run(cwd,['init','my-video'],['--import','data:text/javascript,'+encodeURIComponent(block)],
    {...process.env,PATH:'',MOTOR_FFMPEG:'missing',MOTOR_FFPROBE:'missing'})
  assert.deepEqual([r.status,r.stderr],[0,''])
})

test('a name or a path that cannot be a folder asks for another one, and nothing is left',t=>{
  const cwd=temporal(t)
  symlinkSync(join(cwd,'gone'),join(cwd,'broken'),'junction')
  // Windows also refuses some characters that are fine elsewhere.
  for (const written of ['x'.repeat(300),'new/'+'x'.repeat(300),'broken/my-video','broken/a/b',
    ...process.platform==='win32' ? ['que?','a<b','new/a|b'] : []])
    refused(cwd,written,'FOLDER_PATH_INVALID: Folder '+join(cwd,written)+
      ' — Cannot create a folder with this name or path. Nothing was changed. Choose another name or path.')
})

test('the commands name the folder when one form works everywhere, and else are for inside it',()=>{
  const lines=(name,inside=false)=>({inside,commands:['check','render'].map(o=>'npx --no-install shorts-engine '+o+' '+name)})
  for (const [written,name] of [['my-video','my-video'],['./a/b','./a/b'],['vídeo','vídeo'],['my video','"my video"'],
    ['my video/','"my video"'],['my video\\','"my video"'],['sub\\dir','"sub\\dir"'],['C:\\videos\\one','"C:\\videos\\one"'],
    ['-x','./-x'],['.','.'],['v1.2_final','v1.2_final']])
    assert.deepEqual(commandsFor(written),lines(name),written)
  for (const written of ['a&b','a^b','a$b','a`b','a!b','a"b',"it's",'100%','%TEMP%','one (2)','a;b','a=b','\\\\server\\videos',
    'D:\\','D:/','/'])
    assert.deepEqual(commandsFor(written),lines('.',true),written)
})

test('for such a name, the screen and README.txt say to open a terminal inside the folder',t=>{
  const cwd=temporal(t), r=run(cwd,['init','a&b'])
  assert.equal(r.status,0,r.stderr)
  const commands=['check','render'].map(o=>'  npx --no-install shorts-engine '+o+' .\n').join('')
  assert.equal(r.stdout,'Created a&b with script.json, words.json, images/ and README.txt.\n'+
    'Next, open a terminal inside the new folder and run:\n'+commands+
    'The render needs FFmpeg. The sound is test tones until you add your voice: see README.txt.\n')
  assert.ok(readFileSync(join(cwd,'a&b/README.txt'),'utf8').includes('Open a terminal inside this folder and run:\n'+commands))
})

// With the installed package and the real npx, which on Windows goes through cmd again.
test('the printed check command works in each shell of this system',t=>{
  const cwd=temporal(t), windows=process.platform==='win32'
  const npm=process.env.npm_execpath??join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js')
  const node=(args,dir)=>execFileSync(process.execPath,args,{cwd:dir,windowsHide:true,encoding:'utf8'})
  const [pack]=JSON.parse(node([npm,'pack','--ignore-scripts','--json','--pack-destination',cwd],'.'))
  node([npm,'install','--ignore-scripts','--no-audit','--no-fund','--prefer-offline','./'+pack.filename],cwd)
  // The variables that npm test leaves would make npx look at the repository.
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^npm_/i.test(k)))
  const start=(file,args,options)=>spawnSync(file,args,{env,encoding:'utf8',windowsHide:true,...options})
  // The command is encoded, so that nothing but PowerShell reads the line.
  const powershell=(line,dir)=>start('powershell',['-NoProfile','-EncodedCommand',
    Buffer.from('$ProgressPreference="SilentlyContinue"; '+line,'utf16le').toString('base64')],{cwd:dir})
  // The bash that comes with Git, not the one of WSL.
  const bash=windows && join(execFileSync('git',['--exec-path'],{encoding:'utf8'}).trim(),'../../../bin/bash.exe')
  const shells=windows ? {
    PowerShell:powershell,
    'PowerShell with npx.cmd':(line,dir)=>powershell(line.replace(/^npx/,'npx.cmd'),dir),
    cmd:(line,dir)=>start(line,[],{cwd:dir,shell:true}),
    'Git Bash':(line,dir)=>start(bash,['-c',line],{cwd:dir})
  } : {sh:(line,dir)=>start('sh',['-c',line],{cwd:dir})}
  for (const name of ['my video','vídeo',windows ? 'sub\\dir' : 'sub/dir','a&b','a^b','a$b `c`','%TEMP%',"it's!"]) {
    assert.equal(run(cwd,['init',name]).status,0,name)
    const {inside,commands:[check]}=commandsFor(name)
    for (const [shell,start] of Object.entries(shells)) {
      const r=start(check,inside ? join(cwd,name) : cwd)
      assert.equal(r.stdout.trim(),'Check passed.',shell+': '+check+' for '+name+'\n'+r.stderr)
    }
  }
})

test('init takes one folder and no option',t=>{
  const cwd=temporal(t)
  for (const args of [['init'],['init',''],['init','a','b'],['init','a','--out','b']]) {
    const r=run(cwd,args)
    assert.equal(r.status,1,args.join(' '))
    assert.match(r.stderr,/^Usage:/)
  }
  assert.deepEqual(readdirSync(cwd),[])
})
