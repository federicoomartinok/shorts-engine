import Ajv from 'ajv/dist/2020.js'
import { readFileSync } from 'node:fs'
import { hash, recurso } from '../scripts/reglas.mjs'

export const muestras = 6 * 48000
const ajv = new Ajv({allErrors:true,strict:true})
// Al menos un carácter visible: no alcanzan espacios, controles ni invisibles.
const texto = {type:'string',pattern:'[^\\p{White_Space}\\p{Default_Ignorable_Code_Point}\\p{Cc}]'}
const entero = {type:'integer',minimum:0,maximum:muestras}
const objeto = (properties,required=Object.keys(properties)) =>
  ({type:'object',properties,required,additionalProperties:false})
const escena = objeto({
  id:texto, anim:{const:'tarjeta'}, toma:texto, texto, frase:texto,
  veredicto:objeto({
    valor:{enum:['CIERTO','FALSO','?']},
    en:{type:'string',pattern:'^(@[\\p{L}]+(?:#[1-9]\\d*|\\$)?(?:[+-]\\d+(?:\\.\\d+)?)?|fin-\\d+(?:\\.\\d+)?)$'}
  })
},['id','anim','toma','texto','frase'])
const guion = ajv.compile(objeto({
  total:entero, escenas:{type:'array',minItems:2,maxItems:2,items:escena}
}))
const tomas = ajv.compile({type:'object',additionalProperties:{
  type:'array',minItems:1,items:objeto({palabra:texto,inicio:entero,fin:entero})
}})

export function validar(datos, palabras) {
  const errores = []
  for (const [test,entrada] of [[guion,datos],[tomas,palabras]]) {
    if (!test(entrada)) errores.push(ajv.errorsText(test.errors))
  }
  if (errores.length) throw Error(errores.join('\n'))
  const ids = new Set()
  for (const [nombre,lista] of Object.entries(palabras)) {
    let fin = 0
    for (const p of lista) {
      if (p.inicio < fin || p.fin <= p.inicio) errores.push(nombre+' tiempos desordenados')
      fin = p.fin
    }
  }
  for (const e of datos.escenas) {
    if (ids.has(e.id)) errores.push(e.id+' ID repetido')
    ids.add(e.id)
    if (!Object.hasOwn(palabras,e.toma)) errores.push(e.id+' toma desconocida')
    else if (palabras[e.toma].map(p=>p.palabra).join(' ') !== e.frase)
      errores.push(e.id+' frase equivocada')
  }
  if (errores.length) throw Error(errores.join('\n'))
  return {...datos,palabras}
}

export function leer(dir='ejemplos/demo') {
  const json = ruta => JSON.parse(readFileSync(ruta))
  const datos = validar(json(dir+'/escenas.json'),json(dir+'/palabras.json'))
  const fuente = json('assets.json').find(a=>a.ruta.endsWith('.ttf'))
  if (!fuente) throw Error('ENTORNO falta fuente')
  recurso(fuente,readFileSync(fuente.ruta))
  return {...datos,fuente,huella:hash(JSON.stringify(datos))}
}
