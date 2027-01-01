// The English names of the script and the word timings, and the Spanish ones they stand for.
// Input is translated once, as it comes in: the rest of the engine only sees the Spanish names.
import { isDeepStrictEqual } from 'node:util'
import { conjunto, diagnostico, withNames } from './errores.mjs'
import { MODULOS } from './modulos.mjs'

// An object: its fields as English:Spanish, and what is inside each one, by its Spanish name.
const object=(names,inside={})=>({names,inside})
export const list=items=>({items})
// An object whose keys are chosen by the user, such as take names. They are never translated.
export const map=each=>({each})
// A field with fixed words. Any other value is left as it is, for validation to judge.
export const words=values=>({values})
const anchor={anchor:true}

const POSITION=words({top:'arriba',center:'centro',bottom:'abajo'})
const WHOLE_SCENE=words({scene:'escena'})
const RECTANGLE=object({width:'ancho',height:'alto'})
const PUNCH=words({punch:'golpe'})

const BACKGROUND={image:'imagen',mode:'modo',protect:'proteger',crop:'recorte',focus:'centro',start:'inicio',
  speed:'velocidad',atEnd:'final',motion:'movimiento',transition:'transicion'}
const IN_BACKGROUND={
  modo:words({fit:'entera',fill:'llena'}),proteger:RECTANGLE,recorte:RECTANGLE,final:words({freeze:'congelar'}),
  movimiento:object({type:'tipo',speed:'velocidad'},{tipo:words({'zoom-in':'acercar','zoom-out':'alejar',
    left:'izquierda',right:'derecha',up:'arriba',down:'abajo'})}),
  transicion:PUNCH
}
const OWN=object(BACKGROUND,IN_BACKGROUND)
const BOTH_FORMATS={...IN_BACKGROUND,vertical:OWN,horizontal:OWN}
const SHOT=object({...BACKGROUND,at:'en'},{...BOTH_FORMATS,en:anchor})
// The parameters of a scene with a background.
const withBackground=(names,inside={})=>object({...BACKGROUND,shots:'planos',highlight:'destacado',credit:'fuente',
  position:'lugar',...names},{...BOTH_FORMATS,planos:list(SHOT),lugar:POSITION,...inside})

export const SCENES={
  card:['tarjeta',object({label:'rotulo',text:'texto',highlight:'destacado'})],
  image:['imagen',withBackground({title:'titulo'})],
  fact:['dato',withBackground({label:'etiqueta',value:'valor',detail:'detalle',prefix:'prefijo',suffix:'sufijo',
    decimals:'decimales',countUp:'contar',spoken:'dice',at:'en',duration:'dura'},{en:anchor,dura:WHOLE_SCENE})],
  closing:['cierre',withBackground({question:'pregunta',options:'opciones',hint:'indicacion',at:'en'},{en:anchor})]
}
// By schema: a module brought by the user keeps its own names, even if it is called like one of these.
const PARAMS=new Map(Object.values(SCENES).map(([name,params])=>[MODULOS[name].esquema,params]))

const CAPTIONS=object({maxWords:'palabras',maxLines:'renglones',pause:'pausa',highlight:'enfasis',blocks:'bloques'},
  {bloques:list(object({text:'texto',start:'inicio',end:'fin'}))})
const SCENE=object({voice:'voz',params:'parametros',duration:'ventana',trimVoice:'recortarVoz',captions:'subtitulos',
  verdict:'veredicto'},{
  voz:list(object({take:'toma',phrase:'frase',pause:'pausa'})),subtitulos:CAPTIONS,
  veredicto:object({value:'valor',at:'en'},{valor:words({TRUE:'CIERTO',FALSE:'FALSO'}),en:anchor})
})
export const STYLE=object({font:'letra',size:'tamano',position:'lugar',title:'titulo',entrance:'entrada',highlight:'resaltar',
  colors:'colores'},{
  tamano:words({small:'chico',large:'grande'}),lugar:POSITION,titulo:object({duration:'dura'},{dura:WHOLE_SCENE}),
  entrada:words({punch:'golpe',soft:'suave'}),
  colores:object({text:'texto',outline:'contorno',highlight:'resaltado',background:'fondo'})
})
const OUTPUT=object({format:'formato',margins:'zonas'},
  {zonas:list(object({name:'nombre',top:'arriba',right:'derecha',bottom:'abajo',left:'izquierda'}))})
export const MUSIC=object({volume:'volumen',pauseBoost:'subida',start:'desde',fadeIn:'entrada'})
export const SCRIPT=object({language:'idioma',style:'estilo',outputs:'salidas',scenes:'escenas'},{
  estilo:STYLE,salidas:list(OUTPUT),escenas:list(SCENE),
  audio:object({music:'musica'},{musica:MUSIC})
})
export const TIMINGS=map(list(object({word:'palabra',start:'inicio',end:'fin'})))

// The parameters of any scene, for a message that does not say which animation it is about.
const SHAPES=Object.values(SCENES).map(([,params])=>params)
const ANY_PARAMS=object(Object.assign({},...SHAPES.map(s=>s.names)),Object.assign({},...SHAPES.map(s=>s.inside)))

const has=Object.hasOwn
const isObject=v=>v!==null && typeof v==='object' && !Array.isArray(v)

export const keyOf=(table,value)=>Object.keys(table).find(k=>table[k]===value)
const builtIn=(modules,name)=>PARAMS.get(has(modules,name) ? modules[name]?.esquema : undefined)

// Every Spanish field and fixed value with an English name: what a message may not name directly.
export function spanishNames() {
  const all=new Set(), seen=new Set()
  const add=shape=>{
    if (!shape || seen.has(shape)) return
    seen.add(shape)
    for (const name of [...Object.values(shape.names??{}),...Object.values(shape.values??{})]) all.add(name)
    for (const inner of [shape.items,shape.each,...Object.values(shape.inside??{})]) add(inner)
  }
  for (const shape of [SCRIPT,TIMINGS,ANY_PARAMS,...SHAPES]) add(shape)
  for (const [name] of Object.values(SCENES)) all.add(name)
  return all
}

// The English name of a built-in animation. One that the user brought keeps its name, and takes the English
// one from the engine's if it is called the same.
function animationName(modules,value) {
  const name=Object.keys(SCENES).find(k=>SCENES[k][0]===value)
  return name && builtIn(modules,value) && !has(modules,name) ? name : value
}
// Its name, and its parameters unless the user brought it.
export const ANIMATIONS={nameOf:animationName,paramsOf:builtIn}

// The shape of one scene: its parameters depend on the animation.
function sceneShape(scene,modules) {
  if (!isObject(scene)) return [scene,SCENE]
  const {anim}=scene
  if (typeof anim!=='string') return [scene,SCENE]
  // A registered animation with an English name is the one meant.
  const spanish=!has(modules,anim) && has(SCENES,anim) && builtIn(modules,SCENES[anim][0]) ? SCENES[anim][0] : anim
  return [spanish===anim ? scene : {...scene,anim:spanish},
    {...SCENE,inside:{...SCENE.inside,parametros:builtIn(modules,spanish)}}]
}

// The names that messages show, from what toInternal saw: fields and values by their Spanish place,
// such as escenas/0/ventana, and whether the person used English anywhere.
// A name that was written is shown as it was written. One that is missing, or a value to choose,
// is shown in English if the script has an English name, and in Spanish otherwise.
// api comes from the English entry, with the names of its options and of the drawn texts. There everything missing is in English.
function writtenNames({script,fields,values,english,modules,api}) {
  if (api) english={fields:true,values:true,timings:true}
  const scenes=Array.isArray(script?.escenas) ? script.escenas : [], outputs=Array.isArray(script?.salidas) ? script.salidas : []
  const sceneOf=i=>{ const s=scenes[i]; return isObject(s) ? builtIn(modules,s.anim) : ANY_PARAMS }

  // The shape of a Spanish place. Positions in lists may be missing: the texts do not have them.
  const isIndex=key=>/^\d+$/.test(key)
  function shapeAt(path) {
    let shape=path[0]==='palabras' ? object({},{palabras:TIMINGS}) : SCRIPT
    for (const [i,key] of path.entries()) {
      if (shape?.each) { shape=shape.each; continue }
      if (shape?.items) {
        shape=shape.items
        if (isIndex(key)) continue
      }
      if (shape===SCENE && key==='parametros') shape=isIndex(path[i-1]) ? sceneOf(path[i-1]) : ANY_PARAMS
      else shape=shape?.inside && has(shape.inside,key) ? shape.inside[key] : undefined
    }
    return shape?.items ?? shape
  }
  // The name of the last field of a place.
  function nameAt(path) {
    const spanish=path.at(-1), written=fields.get(path.join('/'))
    if (written!==undefined) return written
    const option=path.length===1 && api?.option(spanish)
    if (option) return option
    if (!english.fields && !(path[0]==='palabras' && english.timings)) return spanish
    return keyOf(shapeAt(path.slice(0,-1))?.names??{},spanish)??spanish
  }
  function valueAt(path,value) {
    const written=values.get(path.join('/'))
    if (written?.internal===value) return written.given
    if (!english.fields && !english.values) return value
    if (path.at(-1)==='anim') return animationName(modules,value)
    return keyOf(shapeAt(path)?.values??{},value)??value
  }

  const isBuiltIn=id=>!!builtIn(modules,scenes.find(s=>s?.id===id)?.anim)
  const isRoot=key=>Object.values(SCRIPT.names).includes(key) || key==='audio'
  // A place as messages give it, from the script or from the scene they name.
  function full(path,{escena}) {
    if (path[0]==='palabras' || isRoot(path[0]) || escena===undefined) return path
    const i=scenes.findIndex(s=>s?.id===escena)
    return i<0 ? path : ['escenas',String(i),...path]
  }

  // Of the places where the person wrote this field, the one the message is about: in its scene or
  // output and, if it can be told, in its take, its picture or its format. If not, the last one.
  const LOOSE=/^(?:\d+|vertical|horizontal|planos)$/
  function find(place,data,written) {
    const wanted=isRoot(place[0]) ? place : ['escenas',...place]
    const {escena,salida,formato,toma}=data, picture=data.clip??data.imagen
    const scene=escena===undefined && /^escenas\/(\d+)/.exec(data.campo)?.[1]
    let best, most=-Infinity
    for (const key of written) {
      if (!key.endsWith(wanted.at(-1))) continue
      const path=key.split('/')
      let n=0
      if (path.at(-1)!==wanted.at(-1) || !path.every(k=>k===wanted[n] ? ++n : LOOSE.test(k)) || n<wanted.length) continue
      // When a shot starts is not when a number does.
      if (path.at(-1)==='en' && path.includes('planos') && !wanted.includes('planos')) continue
      if (path[0]==='escenas' && (escena!==undefined ? scenes[path[1]]?.id!==escena : scene && path[1]!==scene)) continue
      if (path[0]==='salidas' && path.length>2 && salida!==undefined && outputs[path[1]]?.id!==salida) continue
      let points=0, value=script
      for (const k of path) {
        if (formato && (k==='vertical' || k==='horizontal')) points+=k===formato ? 1 : -2
        value=value?.[k]
        for (const [own,wanted] of [[value?.toma,toma],[value?.clip??value?.imagen,picture]])
          if (own!==undefined && wanted!==undefined) points+=own===wanted ? 4 : -4
      }
      if (points>=most) { best=path; most=points }
    }
    return best
  }
  const notWritten=(place,data)=>isRoot(place[0]) ? place : data.escena===undefined ? ['escenas',...place] : full(place,data)
  const split=path=>path.split(path.includes('/') ? '/' : '.')
  const field=(place,data)=>nameAt(find(place,data,fields.keys())??notWritten(place,data))

  return {
    // The name of a field. With dots, the whole place.
    field(place,data) {
      if (!place.includes('.')) return field(place.split('/'),data)
      const parts=place.split('.')
      return parts.map((_,i)=>field(parts.slice(0,i+1),data)).join('.')
    },
    // A fixed value of a field.
    value(place,value,data) {
      const parts=place.split('/')
      const same=[...values].filter(([,v])=>v.internal===value).map(([path])=>path)
      return valueAt(find(parts,data,same)??notWritten(parts,data),value)
    },
    // The values to choose from for the field at a place.
    options:(campo,list,data)=>list.map(v=>typeof v==='string' ? valueAt(full(split(campo),data),v) : v),
    // A place with its separators, each name as it was written.
    path(campo,data) {
      if (api && campo==='voces/grabacion' && !api.written.has('voces')) return api.option('grabacion')
      // A caption as subtitulos.bloques[2].texto.
      const index=api && /^(subtitulos\.bloques)(\[\d+\])(\.texto)$/.exec(campo)
      if (index) return this.path(index[1],data)+index[2]+'.'+field(['subtitulos','bloques','texto'],data)
      const parts=split(campo)
      if (campo==='enfasis') return field(['subtitulos','enfasis'],data)
      const path=full(parts,data), skipped=path.length-parts.length
      return parts.map((_,i)=>nameAt(path.slice(0,skipped+i+1))).join(campo.includes('/') ? '/' : '.')
    },
    // Only for the English entry and a script.json project: an option, or the script, the same in a text, a
    // file, and the id of a drawn text.
    option:name=>api?.option(name)??name,
    setting:name=>(api?.setting??api?.option)?.(name)??name,
    file:name=>api?.file?.(name)??name,
    input:name=>api && name==='escenas' ? 'script' : api?.option(name)??name,
    textId:(id,{escena})=>api ? api.textId(id,isBuiltIn(escena)) : id,
    isBuiltIn,
    // What a message shows before its text. Nothing if it has no name of the script.
    label(key,data) {
      const value=data[key]
      if (key==='campo') return this.path(value,data)
      if (key==='id') return this.textId(value,data)
      if (key==='modulo' && data.escena!==undefined) return valueAt(full(['anim'],data),value)
      if (['valor','ancla'].includes(key) && data.campo) {
        const written=values.get(full(split(data.campo),data).join('/'))
        if (written?.internal===value) return written.given
      }
    }
  }
}

// How the command hands over the names of a script it has already translated.
export const writtenBefore=Symbol('names')
// How the English entry says that it is the one calling: see src/api.mjs. The command gives the same to
// toInternal for a script.json project: see src/files.mjs.
export const fromApi=Symbol('api')

// The script and the word timings with the Spanish names, in the same order, because the hash
// depends on it. What has no English name comes back as the same object. Both may hold anything:
// validation comes later. The third result is for withNames, and is missing if nothing was in English.
export function toInternal(script,timings,modules=MODULOS,api) {
  const conflicts=[], fields=new Map(), values=new Map(), english={}
  const wrote=(path,given,internal)=>{
    values.set(path,{given,internal})
    english.values||=given!==internal
    return internal
  }
  function translate(value,shape,path,context) {
    if (!shape) return value
    if (shape.values) {
      if (typeof value!=='string') return value
      return wrote(path,value,has(shape.values,value) ? shape.values[value] : value)
    }
    if (shape.anchor) return typeof value==='string' ? wrote(path,value,value.replace(/^end(?=$|-)/,'fin')) : value
    if (Array.isArray(value)) {
      if (!shape.items) return value
      const items=value.map((v,i)=>{
        const inside=['salidas','escenas'].includes(path) && typeof v?.id==='string' ?
          {[path==='escenas' ? 'escena' : 'salida']:v.id} : context
        const [item,itemShape]=shape.items===SCENE ? sceneShape(v,modules) : [v,shape.items]
        if (shape.items===SCENE && typeof v?.anim==='string') wrote(path+'/'+i+'/anim',v.anim,item.anim)
        return translate(item,itemShape,path+'/'+i,inside)
      })
      return items.some((v,i)=>v!==value[i]) ? items : value
    }
    if (!isObject(value) || shape.items) return value
    const {names={},inside={},each}=shape
    const result=new Map()
    let changed=false
    for (const [key,given] of Object.entries(value)) {
      const name=has(names,key) ? names[key] : key, field=path ? path+'/'+name : name
      const content=translate(given,each ?? (has(inside,name) ? inside[name] : undefined),field,context)
      changed||=name!==key || content!==given
      // With both names, the message shows the Spanish one, whatever their order.
      if (!fields.has(field) || key===name) fields.set(field,key)
      if (name!==key) english[path.startsWith('palabras') ? 'timings' : 'fields']=true
      const before=result.get(name)
      if (before===undefined) result.set(name,content)
      else if (content!==undefined && !isDeepStrictEqual(before,content)) conflicts.push(
        {...context,campo:field,nombre:name,otro:keyOf(names,name)})
    }
    return changed ? Object.fromEntries(result) : value
  }
  const result=[translate(script,SCRIPT,'',{}),translate(timings,TIMINGS,'palabras',{})]
  const names=api || Object.keys(english).some(k=>english[k]) ?
    writtenNames({script:result[0],fields,values,english,modules,api}) : undefined
  if (api) api.names=names
  if (conflicts.length) throw withNames(names,()=>conjunto(conflicts.map(c=>diagnostico('NAME_CONFLICT',c))))
  return [...result,names]
}
