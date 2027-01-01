// The English names of the script and the word timings, and the Spanish ones they stand for.
// Input is translated once, as it comes in: the rest of the engine only sees the Spanish names.
import { isDeepStrictEqual } from 'node:util'
import { conjunto, diagnostico } from './errores.mjs'
import { MODULOS } from './modulos.mjs'

// An object: its fields as English:Spanish, and what is inside each one, by its Spanish name.
const object=(names,inside={})=>({names,inside})
const list=items=>({items})
// An object whose keys are chosen by the user, such as take names. They are never translated.
const map=each=>({each})
// A field with fixed words. Any other value is left as it is, for validation to judge.
const words=values=>({values})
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

const SCENES={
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
const STYLE=object({font:'letra',size:'tamano',position:'lugar',title:'titulo',entrance:'entrada',highlight:'resaltar',
  colors:'colores'},{
  tamano:words({small:'chico',large:'grande'}),lugar:POSITION,titulo:object({duration:'dura'},{dura:WHOLE_SCENE}),
  entrada:words({punch:'golpe',soft:'suave'}),
  colores:object({text:'texto',outline:'contorno',highlight:'resaltado',background:'fondo'})
})
const OUTPUT=object({format:'formato',margins:'zonas'},
  {zonas:list(object({name:'nombre',top:'arriba',right:'derecha',bottom:'abajo',left:'izquierda'}))})
const SCRIPT=object({language:'idioma',style:'estilo',outputs:'salidas',scenes:'escenas'},{
  estilo:STYLE,salidas:list(OUTPUT),escenas:list(SCENE),
  audio:object({music:'musica'},{musica:object({volume:'volumen',pauseBoost:'subida',start:'desde',fadeIn:'entrada'})})
})
const TIMINGS=map(list(object({word:'palabra',start:'inicio',end:'fin'})))

const has=Object.hasOwn
const isObject=v=>v!==null && typeof v==='object' && !Array.isArray(v)

// The shape of one scene: its parameters depend on the animation.
function sceneShape(scene,modules) {
  if (!isObject(scene)) return [scene,SCENE]
  const builtIn=name=>PARAMS.get(has(modules,name) ? modules[name]?.esquema : undefined)
  const {anim}=scene
  if (typeof anim!=='string') return [scene,SCENE]
  // A registered animation with an English name is the one meant.
  const spanish=!has(modules,anim) && has(SCENES,anim) && builtIn(SCENES[anim][0]) ? SCENES[anim][0] : anim
  return [spanish===anim ? scene : {...scene,anim:spanish},
    {...SCENE,inside:{...SCENE.inside,parametros:builtIn(spanish)}}]
}

// The script and the word timings with the Spanish names, in the same order, because the hash
// depends on it. What has no English name comes back as the same object. Both may hold anything:
// validation comes later.
export function toInternal(script,timings,modules=MODULOS) {
  const conflicts=[]
  function translate(value,shape,path,context) {
    if (!shape) return value
    if (shape.values) return typeof value==='string' && has(shape.values,value) ? shape.values[value] : value
    if (shape.anchor) return typeof value==='string' ? value.replace(/^end(?=$|-)/,'fin') : value
    if (Array.isArray(value)) {
      if (!shape.items) return value
      const items=value.map((v,i)=>{
        const inside=['salidas','escenas'].includes(path) && typeof v?.id==='string' ?
          {[path==='escenas' ? 'escena' : 'salida']:v.id} : context
        const [item,itemShape]=shape.items===SCENE ? sceneShape(v,modules) : [v,shape.items]
        return translate(item,itemShape,path+'/'+i,inside)
      })
      return items.some((v,i)=>v!==value[i]) ? items : value
    }
    if (!isObject(value) || shape.items) return value
    const {names={},inside={},each}=shape
    const fields=new Map()
    let changed=false
    for (const [key,given] of Object.entries(value)) {
      const name=has(names,key) ? names[key] : key, field=path ? path+'/'+name : name
      const content=translate(given,each ?? (has(inside,name) ? inside[name] : undefined),field,context)
      changed||=name!==key || content!==given
      const before=fields.get(name)
      if (before===undefined) fields.set(name,content)
      else if (content!==undefined && !isDeepStrictEqual(before,content)) conflicts.push(diagnostico('NAME_CONFLICT',
        {...context,campo:field,nombre:name,otro:Object.keys(names).find(k=>names[k]===name)}))
    }
    return changed ? Object.fromEntries(fields) : value
  }
  const result=[translate(script,SCRIPT,'',{}),translate(timings,TIMINGS,'palabras',{})]
  if (conflicts.length) throw conjunto(conflicts)
  return result
}
