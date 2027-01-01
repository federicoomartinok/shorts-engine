// The installed package: init, check and render in an empty folder, with the commands that init prints, and
// the recording that README.txt asks for. In its own file because it renders.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync,spawnSync } from 'node:child_process'
import { mkdirSync,readFileSync,rmSync } from 'node:fs'
import { setPriority } from 'node:os'
import { dirname,join } from 'node:path'
import { hash } from '../scripts/reglas.mjs'
import { temporal } from './paquete.mjs'
import { voz,wav } from './voces.mjs'

setPriority(10)

test('the installed package makes a project that checks and renders',t=>{
  const cwd=temporal(t)
  const npm=process.env.npm_execpath??join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js')
  const node=(args,dir=cwd)=>execFileSync(process.execPath,args,{cwd:dir,windowsHide:true,encoding:'utf8'})
  const [pack]=JSON.parse(node([npm,'pack','--ignore-scripts','--json','--pack-destination',cwd],'.'))
  node([npm,'install','--ignore-scripts','--no-audit','--no-fund','--prefer-offline','./'+pack.filename])
  // The variables that npm test leaves would make npx look at the repository.
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^npm_/i.test(k)))
  const shell=command=>spawnSync(command,{cwd,env,shell:true,windowsHide:true,encoding:'utf8'})

  const folder=join(cwd,'my video á')
  mkdirSync(folder)
  const made=shell('npx --no-install shorts-engine init "my video á"')
  assert.equal(made.status,0,made.stderr)
  const commands=[...made.stdout.matchAll(/^ {2}(npx .+)$/gm)].map(m=>m[1])
  assert.equal(commands.length,2,made.stdout)
  const [checked,rendered]=commands.map(shell)
  assert.deepEqual([checked.status,checked.stdout,checked.stderr],[0,'Check passed.\n','wide: checking\ntall: checking\n'])
  assert.equal(rendered.status,0,rendered.stderr)
  assert.doesNotMatch(rendered.stderr,/Warning/)

  const videos=rendered.stdout.trimEnd().split('\n').map(line=>/^(\S+) (.+)$/.exec(line).slice(1))
  assert.deepEqual(videos.map(v=>v[0]),['wide','tall'])
  const approved=JSON.parse(readFileSync(join(folder,'build/approved.json'),'utf8')).outputs
  assert.deepEqual(approved.map(o=>o.id),['wide','tall'])
  const sizes={wide:[1920,1080],tall:[1080,1920]}
  for (const [i,[id,mp4]] of videos.entries()) {
    assert.equal(hash(readFileSync(mp4)),approved[i].sha256['video.mp4'])
    const {streams,format}=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',mp4],
      {windowsHide:true,encoding:'utf8'}))
    assert.deepEqual(streams.map(s=>s.codec_type).sort(),['audio','video'])
    const video=streams.find(s=>s.codec_type==='video')
    assert.deepEqual([video.width,video.height],sizes[id])
    assert.ok(format.duration>=8 && format.duration<=12,format.duration)
  }

  // As README.txt says: the sentences in one recording with a pause between them, and no words.json.
  const sentences=[...readFileSync(join(folder,'README.txt'),'utf8').matchAll(/^ {5}(.+)$/gm)].map(m=>m[1])
  assert.equal(sentences.length,4)
  // Each one has 0.2 s of silence before it and 0.3 s after it; half a second more makes one second.
  const parts=sentences.flatMap((s,i)=>[voz(s,i+1).audio,new Float32Array(24000)])
  const audio=new Float32Array(parts.reduce((n,p)=>n+p.length,0))
  parts.reduce((at,p)=>{ audio.set(p,at); return at+p.length },0)
  rmSync(join(folder,'words.json'))
  wav(join(folder,'voice.wav'),audio)
  const recorded=shell(commands[0])
  assert.equal(recorded.status,0,recorded.stderr)
  assert.equal(recorded.stdout,'Check passed.\n')
})
