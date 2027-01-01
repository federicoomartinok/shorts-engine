// The files of an output folder, which has two forms: the names of always and the English ones, for
// script.json projects and the English entry. A folder can have both, from renders of each one.
// What is deleted for having two forms is deleted here. The old form still cleans its own runs in trabajo.mjs.
import { existsSync,lstatSync,readFileSync,readdirSync,renameSync,rmSync,rmdirSync,unlinkSync,writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { aviso,error } from './errores.mjs'
import { ANIMATIONS } from './names.mjs'
import { results,timelinesInEnglish } from './english.mjs'
import { hash } from '../scripts/reglas.mjs'
import { huella } from './huella.mjs'
import { MODULOS } from './modulos.mjs'

const OLD={approval:'aprobado.json',runs:'corridas',outputs:'salidas',run:'corrida',
  files:['salida.mp4','linea.json','firmas.bin','mezcla.wav']}
const ENGLISH={approval:'approved.json',runs:'runs',outputs:'outputs',run:'run',
  files:['video.mp4','timeline.json','signatures.bin','mix.wav']}
OLD.other=ENGLISH
ENGLISH.other=OLD
// How the command asks for the English form.
export const englishOutputs=Symbol('outputs')
export const formOf=english=>english ? ENGLISH : OLD

// Besides those, what a run that failed or was cut can have.
export const CANDIDATE=['salida.part.mp4','video.part.mp4']
const ENGINE=new Set([...OLD.files,...ENGLISH.files,...CANDIDATE,'senal.f32','mezcla.wav.part.wav','linea.part.json','timeline.part.json'])
const RUN=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export const approvalText=(form,batch)=>JSON.stringify({[form.outputs]:batch.map(({id,corrida,sha256})=>
  ({id,[form.run]:corrida,sha256}))},null,2)

// What an approval file names, if it is exactly as the engine writes it: undefined if there is none, and null
// if it is anything else. Then nobody knows whose it is, or what it approved.
function approved(dir,form) {
  const path=dir+'/'+form.approval, keys=(o,...names)=>o!==null && typeof o==='object' && !Array.isArray(o) &&
    Object.keys(o).sort().join()===names.sort().join()
  try {
    const stat=lstatSync(path,{throwIfNoEntry:false})
    if (!stat) return
    const value=stat.isFile() && JSON.parse(readFileSync(path,'utf8'))
    const list=keys(value,form.outputs) && value[form.outputs]
    const exact=Array.isArray(list) && list.length>0 && list.every(o=>keys(o,'id',form.run,'sha256') && typeof o.id==='string' &&
      RUN.test(o[form.run]) && keys(o.sha256,...form.files) && Object.values(o.sha256).every(h=>/^[0-9a-f]{64}$/.test(h)))
    return exact ? list.map(o=>({id:o.id,run:o[form.run]})) : null
  } catch { return null }
}

// The approvals that were set aside, of this render or of any other, also of one that was cut there. runs has
// every id of a run that is in the file, wherever it is, and it is missing if the file cannot be read.
const KEPT=ENGLISH.approval+'.kept-'
const setAside=dir=>readdirSync(dir).filter(n=>n.startsWith(KEPT) && RUN.test(n.slice(KEPT.length))).map(name=>{
  try {
    const text=JSON.stringify(JSON.parse(readFileSync(dir+'/'+name,'utf8')))
    return {name,runs:text.toLowerCase().match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g)??[]}
  } catch { return {name} }
})

// Puts the new approval in place, in one step. In the English form, a file with that name that the engine did not
// write is not lost: it stays beside it, and its new name is given back.
export function approve(dir,form,temporal) {
  const path=dir+'/'+form.approval
  let kept
  if (form===ENGLISH && approved(dir,form)===null) {
    kept=KEPT+randomUUID()
    renameSync(path,dir+'/'+kept)
  }
  try { renameSync(temporal,path) }
  catch(e) {
    if (kept) try { renameSync(dir+'/'+kept,path) } catch {}
    throw e
  }
  return kept
}

const isRealFolder=path=>lstatSync(path,{throwIfNoEntry:false})?.isDirectory()===true

// Deletes the runs of a form that are not in keep. Only folders with the id of a run as their name and nothing
// inside but files of the engine, one by one, so that what someone puts there is never deleted. No links.
function sweep(folder,form,keep) {
  const root=folder+'/'+form.runs
  if (!isRealFolder(folder) || !isRealFolder(root)) return
  for (const entry of readdirSync(root,{withFileTypes:true})) {
    if (!entry.isDirectory() || !RUN.test(entry.name) || keep.includes(entry.name)) continue
    const run=root+'/'+entry.name, files=readdirSync(run,{withFileTypes:true})
    if (!files.every(f=>f.isFile() && ENGINE.has(f.name))) continue
    for (const {name} of files) unlinkSync(run+'/'+name)
    rmdirSync(run)
  }
}
const exists=(folder,form,run)=>existsSync(folder+'/'+form.runs+'/'+run+'/'+form.files[0])

// After a render, good or bad. batch has its outputs, published says if its approval is in place, and kept is
// what approve gave back. A run that an approval file names is never deleted, nor those of this render. If one of
// the files is not as the engine writes it, the runs of its form stay. So do those of the other form, and its
// approval, if a run that it names is missing. What was set aside keeps the runs it names, or all of them if it
// cannot be read. The approval of the other form goes last, and only if this render has put its own: its runs
// wait for the next render.
export function* clean(dir,form,batch,published,kept) {
  const {other}=form, named=new Map([form,other].map(f=>[f,approved(dir,f)]))
  const missing=new Set([form,other].flatMap(f=>(named.get(f)??[]).filter(o=>!exists(dir+'/'+o.id,f,o.run)).map(o=>o.id)))
  const broken=!named.get(other) || named.get(other).some(o=>!exists(dir+'/'+o.id,other,o.run))
  const aside=setAside(dir), stay=new Set([form,other].filter(f=>named.get(f)===null))
  if (named.get(other) && broken) stay.add(other)
  if (kept || aside.some(a=>!a.runs)) stay.add(ENGLISH)
  if (form===ENGLISH) {
    for (const f of [form,other]) if (named.get(f)===null) yield aviso('INDICADOR_ILEGIBLE',{ruta:dir,archivo:f.approval,motivo:'form'})
    for (const {name,runs} of aside)
      if (name===kept || !runs || batch.some(({id})=>runs.some(run=>existsSync(dir+'/'+id+'/'+form.runs+'/'+run))))
        yield aviso('INDICADOR_ILEGIBLE',{ruta:dir,archivo:name,motivo:'form',apartado:true})
    for (const id of missing) if (!batch.some(o=>o.id===id)) yield aviso('CORRIDA_AUSENTE',{ruta:dir+'/'+id})
  }
  // A folder where nothing was approved yet, or with nothing of the other form.
  if (!named.get(form) && !named.get(other) && !published) return
  for (const {id,corrida} of batch) {
    const folder=dir+'/'+id, runs=f=>(named.get(f)??[]).filter(o=>o.id===id).map(o=>o.run)
    const ours=published ? [corrida] : runs(form)
    try {
      const safe=!missing.has(id) && (ours.length>0 || runs(other).length>0)
      if (!safe) {
        if (form===ENGLISH) yield aviso('CORRIDA_AUSENTE',{ruta:folder})
        continue
      }
      // The old form already cleans its own runs, in trabajo.mjs, and without one of them approved it deletes nothing.
      if (form===OLD && !ours.length) continue
      for (const f of form===OLD ? [other] : [form,other]) if (!stay.has(f))
        sweep(folder,f,[corrida,...runs(f),...(f===ENGLISH ? aside.flatMap(a=>a.runs) : [])])
    } catch(e) { yield aviso('LIMPIEZA_FALLIDA',{ruta:folder,motivo:e.code}) }
  }
  if (!published || broken) return
  try { unlinkSync(dir+'/'+other.approval) }
  catch(e) { yield aviso('LIMPIEZA_FALLIDA',{ruta:dir,motivo:e.code}) }
}

// The text of timeline.json. The line of the check has the layout, where the warnings are in both languages.
function timelineText(text,line,modules=MODULOS) {
  const isBuiltIn=id=>!!ANIMATIONS.paramsOf(modules,line.escenas.find(e=>e.id===id)?.anim)
  const whole=Object.defineProperty(JSON.parse(text),'composicion',{value:line.composicion})
  return JSON.stringify(timelinesInEnglish([whole],results(modules,isBuiltIn))[0],null,2)
}
function writeTimeline(folder,text) {
  writeFileSync(folder+'/timeline.part.json',text)
  renameSync(folder+'/timeline.part.json',folder+'/timeline.json')
  unlinkSync(folder+'/linea.json')
}
const RENAMED=OLD.files.map((name,i)=>[name,ENGLISH.files[i]]).filter(([name])=>name!=='linea.json')

// Gives a verified run its English names. sha256 has what was verified: the result has the same bytes with the
// new names, and a timeline made from the verified one.
export async function renameRun(folder,sha256,line,modules) {
  const check=(now,name,old)=>{
    if (now!==sha256[old]) throw error('ARCHIVO_MODIFICADO',{salida:line.salida,archivo:name},'PUBLICACION '+line.salida+' '+name+' cambió después de verificado')
  }
  const old=readFileSync(folder+'/linea.json'), text=timelineText(old,line,modules)
  check(hash(old),'timeline.json','linea.json')
  writeTimeline(folder,text)
  for (const [name,english] of RENAMED) renameSync(folder+'/'+name,folder+'/'+english)
  const result={}
  for (const [name,english] of OLD.files.map((name,i)=>[name,ENGLISH.files[i]])) {
    result[english]=await huella(folder+'/'+english)
    if (name==='linea.json') {
      if (result[english]!==hash(text)) check(undefined,english,name)
    } else check(result[english],english,name)
  }
  return result
}

// A run that failed stays to be looked at, with its English names too. What cannot be renamed stays as it is:
// the error that matters is the one of the render. What FFmpeg said in it names the file as it is now.
export function renameFailed(folder,line,modules,e) {
  const attempt=fn=>{ try { fn() } catch {} }
  attempt(()=>{ if (existsSync(folder+'/linea.json')) writeTimeline(folder,timelineText(readFileSync(folder+'/linea.json'),line,modules)) })
  for (const [name,english] of [...RENAMED,CANDIDATE]) attempt(()=>{
    if (!existsSync(folder+'/'+name)) return
    renameSync(folder+'/'+name,folder+'/'+english)
    if (typeof e?.detalle==='string') e.detalle=e.detalle.replaceAll(folder+'/'+name,folder+'/'+english)
  })
  attempt(()=>rmSync(folder+'/timeline.part.json',{force:true}))
}
