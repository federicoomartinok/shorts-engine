// `shorts-engine init <folder>`: writes a small project that is ready to check and render. It only writes files:
// no FFmpeg, no process, no network. It writes in a new or empty folder, never over a file, and if it does not
// end well it removes what it created and nothing else.
import { lstatSync, mkdirSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { comprobar, error } from './errores.mjs'
import { COLORES } from './formatos.mjs'

// The picture is square and larger than both formats, which show its middle. The square is centered a little
// above the center, where the safe area of the vertical format is centered. With its dots and marks it stays
// inside the margins of both formats.
const PICTURE=1920, SIDE=750, CENTER={x:960,y:860}
const FOCUS='{"x": 0.5, "y": '+(CENTER.y/PICTURE).toFixed(4)+'}'
const BACKGROUND='"image": "square", "mode": "fill", "focus": '+FOCUS

const SCRIPT=`{
  "version": 1,
  "fps": 30,
  "language": "en",
  "style": {"position": 72},
  "total": 0,
  "outputs": [
    {"id": "wide", "format": "horizontal", "margins": [
      {"name": "all", "top": 54, "right": 96, "bottom": 54, "left": 96}
    ]},
    {"id": "tall", "format": "vertical", "margins": [
      {"name": "all", "top": 200, "right": 140, "bottom": 400, "left": 60}
    ]}
  ],
  "scenes": [
    {"id": "title", "anim": "card",
      "params": {"label": "Shapes", "text": "The square", "highlight": "square"},
      "voice": [{"take": "meet", "phrase": "Meet a familiar shape.", "pause": 19200}]},
    {"id": "picture", "anim": "image",
      "params": {${BACKGROUND}},
      "voice": [{"take": "draw", "phrase": "You can draw it with four lines.", "pause": 19200}]},
    {"id": "fact", "anim": "fact",
      "params": {${BACKGROUND},
        "label": "Sides", "value": 4, "detail": "all equal", "spoken": "It has four equal sides.",
        "position": "center"},
      "voice": [{"take": "sides", "phrase": "It has four equal sides.", "pause": 28800}]},
    {"id": "question", "anim": "card",
      "params": {"label": "Your turn", "text": "How many corners?", "highlight": "corners?"},
      "voice": [{"take": "corners", "phrase": "Count them all.", "pause": 72000}]}
  ]
}
`

// For each take, its words with the times when they start and end, in seconds.
const TIMES={
  meet:[['Meet',0.2,0.5],['a',0.55,0.65],['familiar',0.7,1.2],['shape.',1.25,1.7]],
  draw:[['You',0.2,0.4],['can',0.45,0.65],['draw',0.7,1],['it',1.05,1.15],['with',1.2,1.4],['four',1.45,1.75],['lines.',1.8,2.25]],
  sides:[['It',0.2,0.35],['has',0.4,0.65],['four',0.7,1.05],['equal',1.1,1.5],['sides.',1.55,2.05]],
  corners:[['Count',0.2,0.55],['them',0.6,0.8],['all.',0.85,1.25]]
}
// One word on each line, in samples at 48000 per second.
const words=()=>'{\n'+Object.entries(TIMES).map(([take,list])=>'  "'+take+'": [\n'+list.map(([word,start,end])=>
  '    '+JSON.stringify({word,start:Math.round(start*48000),end:Math.round(end*48000)})).join(',\n')+'\n  ]').join(',\n')+'\n}\n'

// A square with a mark on each side, the usual sign for sides of equal length, and a dot on each corner.
function picture() {
  const canvas=createCanvas(PICTURE,PICTURE), ctx=canvas.getContext('2d')
  ctx.fillStyle=COLORES.fondo
  ctx.fillRect(0,0,PICTURE,PICTURE)
  const half=SIDE/2, {x,y}=CENTER
  ctx.fillStyle='#1B222B'
  ctx.fillRect(x-half,y-half,SIDE,SIDE)
  ctx.strokeStyle=COLORES.resaltado
  ctx.lineWidth=16
  ctx.strokeRect(x-half,y-half,SIDE,SIDE)
  ctx.lineWidth=12
  ctx.lineCap='round'
  for (const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
    ctx.beginPath()
    ctx.moveTo(x+dx*(half-20),y+dy*(half-20))
    ctx.lineTo(x+dx*(half+16),y+dy*(half+16))
    ctx.stroke()
  }
  ctx.fillStyle=COLORES.texto
  for (const [dx,dy] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
    ctx.beginPath()
    ctx.arc(x+dx*half,y+dy*half,22,0,2*Math.PI)
    ctx.fill()
  }
  return canvas.encode('png')
}

const readme=({inside,commands})=>`A first video about the square, made by "shorts-engine init".

WHAT EACH FILE IS
  script.json        What the video shows and says.
  words.json         When each word is heard, so it works with no recording. The sound is test tones.
  images/square.png  The picture of the square.
  README.txt         This page.

THE TWO COMMANDS
${inside ? 'Open a terminal inside this folder and run:' : 'Run them in the folder where you ran init.'}
${listed(commands)}check looks for mistakes and makes no video. render makes a horizontal and a vertical video,
and says where they are. The render needs FFmpeg.

ADD YOUR OWN VOICE
1. Record these sentences in one file, with a pause of one second between them:
     Meet a familiar shape.
     You can draw it with four lines.
     It has four equal sides.
     Count them all.
2. Delete words.json.
3. Save your recording in this folder as voice.wav, voice.m4a or voice.mp3.
4. Check and render again.
`

// The commands to copy. The folder goes in them only if it is made of letters, numbers, spaces, . _ - and
// path separators: then one form, in double quotes if needed, works in PowerShell, cmd and sh. For any other
// name, for a doubled backslash, which sh reads as one, and for a root, which ends in the separator that stays,
// they are run from inside the folder.
export function commandsFor(written) {
  let name=written.replace(/(?<=[^\\/:])[\\/]+$/,'')
  if (name.startsWith('-')) name='./'+name
  const inside=!/^(?!.*\\\\)[\p{L}\p{M}\p{N} ._/\\:-]+$/u.test(name) || /[\\/]$/.test(name)
  if (inside) name='.'
  else if (/[ \\]/.test(name)) name='"'+name+'"'
  return {inside,commands:['check','render'].map(order=>'npx --no-install shorts-engine '+order+' '+name)}
}
const listed=commands=>commands.map(c=>'  '+c+'\n').join('')
export function nextSteps(written) {
  const {inside,commands}=commandsFor(written)
  return (inside ? 'Next, open a terminal inside the new folder and run:\n' : 'Next:\n')+listed(commands)
}

const BLOCKED=['EACCES','EPERM','EROFS']
// What making a folder answers when its name or its path cannot be used: Windows and Linux do not say the same.
const UNUSABLE=['EINVAL','ENAMETOOLONG','ENOENT','ENOTDIR','ELOOP']
const found=path=>{
  // Linux answers ENOTDIR inside a file; Windows, that it does not exist.
  try { return lstatSync(path,{throwIfNoEntry:false}) }
  catch(e) { if(e.code!=='ENOTDIR') throw e }
}

// The folders that are missing, from the first one to create to the last. Throws if the folder cannot be used.
function missingFolders(folder) {
  const own=found(folder)
  if (own?.isSymbolicLink()) throw error('FOLDER_IS_LINK',{ruta:folder})
  if (own && !own.isDirectory()) throw error('FOLDER_IS_FILE',{ruta:folder})
  if (own) {
    if (readdirSync(folder).length) throw error('FOLDER_NOT_EMPTY',{ruta:folder})
    return []
  }
  const missing=[folder]
  for (let path=dirname(folder);;path=dirname(path)) {
    const parent=found(path)
    // A link above the folder is followed, like any other path.
    if (parent && !parent.isDirectory() && !parent.isSymbolicLink()) throw error('FOLDER_IS_FILE',{ruta:path})
    if (parent || path===dirname(path)) return missing
    missing.unshift(path)
  }
}

// Removes what this run created, the last first. A file that is no longer the one created stays, and so
// does a folder with something in it.
function remove(created) {
  for (const {path,isFile,id} of created.reverse()) {
    try {
      if (!isFile) rmdirSync(path)
      else if (id===undefined || lstatSync(path,{bigint:true}).ino===id) unlinkSync(path)
    } catch {
      // The error that stopped the run is the one to show.
    }
  }
}

// written is the folder as the person wrote it. write is how the text reaches an open file; tests replace it
// and onStep, which is called before each file and folder, to fail or cancel there.
export async function init(written,{signal,onStep,write=(file,data)=>file.writeFile(data)}={}) {
  const folder=resolve(written), created=[]
  const step=async path=>{
    await onStep?.(path)
    // Lets a signal that has arrived be seen.
    await new Promise(setImmediate)
    comprobar(signal)
  }
  const makeFolder=async path=>{
    await step(path)
    mkdirSync(path)
    created.push({path})
  }
  const makeFile=async (name,data)=>{
    const path=join(folder,name)
    await step(path)
    // wx fails if the file is there: one that appears while this runs is never replaced.
    const file=await open(path,'wx')
    try {
      const own={path,isFile:true}
      created.push(own)
      own.id=(await file.stat({bigint:true})).ino
      await write(file,data)
    } finally { await file.close() }
  }
  try {
    const files=[['script.json',SCRIPT],['words.json',words()],['images/square.png',await picture()],
      ['README.txt',readme(commandsFor(written))]]
    try {
      for (const path of missingFolders(folder)) await makeFolder(path)
    } catch(e) {
      if (!UNUSABLE.includes(e.code)) throw e
      throw Object.assign(error('FOLDER_PATH_INVALID',{ruta:folder}),{cause:e})
    }
    // Something may have arrived since the folder was looked at.
    if (readdirSync(folder).length) throw error('FOLDER_NOT_EMPTY',{ruta:folder})
    await makeFolder(join(folder,'images'))
    for (const [name,data] of files) await makeFile(name,data)
    await step(folder)
  } catch(e) {
    remove(created)
    if (e.code==='EEXIST') throw Object.assign(error('FOLDER_NOT_EMPTY',{ruta:folder}),{cause:e})
    if (BLOCKED.includes(e.code)) throw Object.assign(error('FOLDER_NOT_WRITABLE',{ruta:folder}),{cause:e})
    throw e
  }
}
