// The rows of the tables of docs/, made from the lists of the code. Only the names that are different.
import { CODES,ERROR_DATA,EVENT,OPTIONS,STAGES,TEXT_IDS,WARNING,results } from '../src/english.mjs'
import { SCENES,SCRIPT,TIMINGS,keyOf } from '../src/names.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { MUSIC,IMAGES,SCRIPT as SCRIPT_FILE,VARIABLES,VOICE,WORDS } from '../src/files.mjs'
import { CANDIDATE,formOf } from '../src/outputs.mjs'

const code=name=>'`'+name+'`'
const row=cells=>'| '+cells.join(' | ')+' |'
// Each pair once, with every place where it goes. The three animations with a picture share most of their names.
const PICTURE=['image','fact','closing'].map(name=>'`params` of '+code(name))
function rows(pairs) {
  const places=new Map()
  for (const [english,old,where] of pairs) {
    const key=row([code(english),code(old)])
    places.set(key,(places.get(key)??new Set()).add(where))
  }
  return [...places].map(([key,where])=>{
    const all=PICTURE.every(p=>where.has(p))
    return key+' '+[...[...where].filter(w=>!(all && PICTURE.includes(w))),...(all ? ['`params` with a picture'] : [])].join(', ')+' |'
  })
}
const every=table=>Object.entries(table).map(names=>row(names.map(code)))
const different=table=>every(Object.fromEntries(Object.entries(table).filter(([english,old])=>english!==old)))

// Goes over a shape of src/names.mjs or src/english.mjs. skip are the fields that are not entered.
function walk(shape,where,skip=[],out={fields:[],values:[]}) {
  if (typeof shape==='function') shape=shape({id:'x',anim:'x'})
  if (!shape) return out
  for (const [english,old] of Object.entries(shape.values??{})) if (english!==old) out.values.push([english,old,where])
  if (shape.items || shape.each) return walk(shape.items??shape.each,where,skip,out)
  for (const [english,old] of Object.entries(shape.names??{})) if (english!==old) out.fields.push([english,old,where])
  for (const [old,inner] of Object.entries(shape.inside??{}))
    if (!skip.includes(old)) walk(inner,code(keyOf(shape.names??{},old)??old),skip,out)
  return out
}
const join=parts=>({fields:rows(parts.flatMap(p=>p.fields)),values:rows(parts.flatMap(p=>p.values))})

// vertical and horizontal take the names of the picture, so they are not repeated.
const script=join([walk(SCRIPT,'script'),
  {fields:[],values:Object.entries(SCENES).map(([english,[old]])=>[english,old,code('anim')])},
  ...Object.entries(SCENES).map(([english,[,params]])=>walk(params,code('params')+' of '+code(english),['vertical','horizontal'])),
  walk(TIMINGS,code('words.json'))])
const {result,timelines}=results(MODULOS,()=>true)
const found=join([walk(result,'result',['codigo']),walk(timelines,'timeline',['codigo','estilo','musica'])])
const errors=walk(ERROR_DATA,'error',['etapa'])

const audio=names=>['.wav','.m4a','.mp3'].map(end=>names.map(n=>n+end))
const folder=names=>names.map(n=>n+'/')
const files=pairs=>pairs.map(([old,english])=>row([code(english),code(old)]))
const [old,english]=[formOf(false),formOf(true)]
export const TABLES={
  'english-names.md':{
    files:files([SCRIPT_FILE,WORDS,...audio(VOICE),folder(VOICE),...audio(MUSIC),folder(IMAGES)]),
    variables:files(Object.values(VARIABLES)),
    outputs:files([[old.approval,english.approval],folder([old.runs,english.runs]),...old.files.map((n,i)=>[n,english.files[i]]),CANDIDATE])
  },
  'name-tables.md':{
    'script fields':script.fields,'script values':script.values,
    options:different(OPTIONS),
    'event fields':rows(walk(EVENT,'event',['etapa']).fields),stages:different(STAGES.values),
    'warning fields':rows(walk(WARNING,'warning',['codigo']).fields),
    'result fields':found.fields,'result values':found.values,'text ids':different(TEXT_IDS)
  },
  'error-codes.md':{codes:every(CODES.values),'data fields':rows(errors.fields)}
}
