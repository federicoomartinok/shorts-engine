// The English entry, shorts-engine/api. It is the same engine as src/index.mjs: what comes in and out is
// renamed here with the lists of src/english.mjs. Own animations (the modules option) keep their contract.
import { isDeepStrictEqual } from 'node:util'
import { chequear,renderizar,entorno,VERSION } from './index.mjs'
import { conjunto,diagnostico,inEnglish,withNames } from './errores.mjs'
import { EVENT,OPTIONS,WARNING,errorInEnglish,namesOfEntry,results,timelinesInEnglish,toEnglish } from './english.mjs'
import { MODULOS } from './modulos.mjs'
import { fromApi,toInternal } from './names.mjs'

export { VERSION }

// The options with the names of the engine. An old name is accepted too. With both, the values must be equal.
function translate(options,written) {
  // null fails here, as it does in the other entry.
  Object.keys(options)
  const given={...options}, conflicts=[]
  for (const [english,spanish] of Object.entries(OPTIONS)) {
    const old=given[spanish], value=given[english]
    if (value!==undefined) {
      if (old===undefined) given[spanish]=value
      else if (!isDeepStrictEqual(old,value)) conflicts.push({campo:spanish,nombre:spanish,otro:english})
    }
    if (given[spanish]!==undefined) written.set(spanish,old===undefined ? english : spanish)
  }
  return {given,conflicts}
}

const call=(run,result)=>async(options,...args)=>{
  const api=namesOfEntry()
  const thrown=new Set()
  // What a callback throws comes out as it is, also an error of another call.
  const callback=(fn,shape)=>fn && (async value=>{
    try { return await fn(toEnglish(value,shape)) }
    catch(e) { thrown.add(e); throw e }
  })
  toInternal(undefined,undefined,undefined,api)
  try {
    const {given,conflicts}=translate(options,api.written)
    if (conflicts.length) throw withNames(api.names,()=>conjunto(conflicts.map(c=>diagnostico('NAME_CONFLICT',c))))
    const {alAvanzar,alAvisar,modulos=MODULOS}=given
    const value=await withNames(api.names,()=>run(...args,{...given,[fromApi]:api,
      alAvanzar:callback(alAvanzar,EVENT),alAvisar:callback(alAvisar,WARNING)}))
    return result?.(value,results(modulos,api.names.isBuiltIn))
  } catch(e) {
    if (thrown.has(e)) throw e
    throw inEnglish(e,d=>errorInEnglish(d,api.names))
  }
}

const checking=call(chequear,timelinesInEnglish)
const rendering=call(renderizar,(value,{result})=>toEnglish(value,result))
const tools=call(entorno)
export const check=(script,options={})=>checking(options,script)
export const render=(script,options={})=>rendering(options,script)
export const checkTools=(options={})=>tools(options)
