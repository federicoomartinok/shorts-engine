// The names of what the command and the demo read from outside: the files of a project and the environment
// variables. script.json or escenas.json says which names a project uses.
import { existsSync,readFileSync,readdirSync,statSync } from 'node:fs'
import { join } from 'node:path'
import { aviso,conjunto,diagnostico } from './errores.mjs'
import { namesOfEntry } from './english.mjs'

// Each one with its name in the texts of errors, then the English one.
export const SCRIPT=['escenas.json','script.json'], WORDS=['palabras.json','words.json']
export const VOICE=['voz','voice'], MUSIC=['musica','music'], IMAGES=['imagenes','images']
const CLIPS='clips'
const AUDIO='\\.(wav|m4a|mp3)$'

export const isFolder=path=>statSync(path,{throwIfNoEntry:false})?.isDirectory()===true
const isFile=path=>statSync(path,{throwIfNoEntry:false})?.isFile()===true
const parse=text=>JSON.parse(text.replace(/^\uFEFF/,''))

// A script.json beside escenas.json can belong to another program. One of the engine has version and scenes,
// also when it cannot be read because of a comma.
function isScript(path) {
  let text
  try { text=readFileSync(path,'utf8') }
  catch { return false }
  try {
    const value=parse(text)
    return value!==null && typeof value==='object' && Object.hasOwn(value,'version') &&
      (Object.hasOwn(value,'scenes') || Object.hasOwn(value,'escenas'))
  } catch { return /"version"\s*:/.test(text) && /"(?:scenes|escenas)"\s*:/.test(text) }
}

const conflict=(ruta,names)=>diagnostico('NAME_CONFLICT',{ruta,archivos:names.join(', ')})

// The files of a project by what they are for. An escenas.json project only reads the old names, and warning
// lists the English ones beside it. A script.json project reads both, but never two for the same thing.
// A folder with the name of a file, or a file with the name of a folder, is not the one that is looked for. The
// old names of an escenas.json project are taken as they are: reading them says what is wrong.
export function filesOf(folder) {
  const has=name=>isFile(join(folder,name)), all=readdirSync(folder).sort()
  const named=names=>all.filter(n=>new RegExp('^(?:'+names.join('|')+')'+AUDIO,'i').test(n))
  const audio=names=>named(names).filter(has)
  const folders=names=>names.filter(n=>isFolder(join(folder,n)))
  const english=has(SCRIPT[1]) && !has(SCRIPT[0])
  if (!english && has(SCRIPT[1]) && isScript(join(folder,SCRIPT[1]))) throw conjunto([conflict(folder,SCRIPT)])

  const given=names=>english ? names : names.slice(0,1), sounds=names=>english ? audio(names) : named(names.slice(0,1))
  const recordings=sounds(VOICE), voices=folders(given(VOICE)), music=sounds(MUSIC)
  const words=WORDS.filter(has), images=folders(IMAGES)
  const result={english,script:SCRIPT[+english],recording:recordings[0],voices:voices[0],music,
    sources:[...recordings,...voices.map(v=>v+'/')],words:WORDS[0],images:IMAGES[0],clips:CLIPS}
  if (english) {
    const twice=[[words,''],[images,'/']].filter(([found])=>found.length>1)
    if (twice.length) throw conjunto(twice.map(([found,end])=>conflict(folder,found.map(n=>n+end))))
    result.words=words[0]??WORDS[1]
    result.images=images[0]
    result.clips=folders([CLIPS])[0]
    result.names=namesOfProject(result)
  } else if (existsSync(join(folder,SCRIPT[0]))) {
    const unused=[...words.filter(n=>n===WORDS[1]),...audio([VOICE[1]]),...audio([MUSIC[1]]),
      ...folders([VOICE[1],IMAGES[1]]).map(n=>n+'/')]
    // The name script.json can be taken by another program.
    if (unused.length) result.warning=aviso('FILES_NOT_USED',{archivos:unused.join(', '),
      ...(existsSync(join(folder,SCRIPT[1])) && {otro:SCRIPT[1]})})
  }
  return result
}

// For toInternal: messages name the files that the project has, and the English ones if they are missing.
function namesOfProject({words,voices}) {
  const entry=namesOfEntry()
  entry.written.set('palabras',words.replace('.json',''))
  const files={'escenas.json':SCRIPT[1],'palabras.json':words,'voz/':(voices??VOICE[1])+'/'}
  for (const end of ['.wav','.m4a','.mp3']) files[MUSIC[0]+end]=MUSIC[1]+end
  return {...entry,file:name=>files[name],setting:name=>name==='palabras' ? words : entry.option(name)}
}

export const VARIABLES={ffmpeg:['MOTOR_FFMPEG','SHORTS_ENGINE_FFMPEG'],ffprobe:['MOTOR_FFPROBE','SHORTS_ENGINE_FFPROBE'],
  plazo:['MOTOR_PLAZO_MS','SHORTS_ENGINE_TIMEOUT_MS']}
// The options that come from the environment. Empty is the same as not set, except in MOTOR_PLAZO_MS, where it
// has always been an error.
export function settings(env=process.env) {
  const values={}, conflicts=[]
  for (const [option,[nombre,otro]] of Object.entries(VARIABLES)) {
    const old=env[nombre]==='' && option!=='plazo' ? undefined : env[nombre], now=env[otro] || undefined
    if (old!==undefined && now!==undefined && old!==now) conflicts.push({nombre,otro})
    values[option]=old??now
  }
  if (conflicts.length) throw conjunto(conflicts.map(c=>diagnostico('NAME_CONFLICT',c)))
  const {ffmpeg='ffmpeg',ffprobe='ffprobe',plazo=30000}=values
  return {ffmpeg,ffprobe,plazo:Number(plazo)}
}
