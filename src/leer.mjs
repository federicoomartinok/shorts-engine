import Ajv from 'ajv/dist/2020.js'
import { readFileSync } from 'node:fs'
import { hash, recurso } from '../scripts/reglas.mjs'
import { FORMATOS, zonaSegura } from './formatos.mjs'
import { separar, ancla, ayudaAncla } from './subtitulos.mjs'
import { FPS, porCuadro } from './reloj.mjs'
import { RANGO_LUFS } from './volumen.mjs'

// Una hora: acota lo que se le puede pedir a la memoria y al disco.
const MAXIMO = 3600*48000
const ajv = new Ajv({allErrors:true,strict:true})
// Al menos un carácter visible: no alcanzan espacios, controles ni invisibles.
const texto = {type:'string',pattern:'[^\\p{White_Space}\\p{Default_Ignorable_Code_Point}\\p{Cc}]'}
const entero = {type:'integer',minimum:0,maximum:MAXIMO}
const objeto = (properties,required=Object.keys(properties)) =>
  ({type:'object',properties,required,additionalProperties:false})
const zona = objeto({nombre:texto,arriba:entero,derecha:entero,abajo:entero,izquierda:entero})
// El id nombra la carpeta de la salida. Sin zonas hay un error propio: ZONA_FALTA.
const salida = objeto({
  id:{type:'string',pattern:'^[a-z0-9]+(?:-[a-z0-9]+)*$'},
  formato:{enum:Object.keys(FORMATOS)},
  zonas:{type:'array',items:zona}
},['id','formato'])
// Grupos automáticos por cantidad de palabras y pausas, o bloques escritos con
// sus tiempos en muestras desde el comienzo de la escena.
const enfasis = {type:'array',items:texto}
const renglones = {type:'integer',minimum:1,maximum:4}
const bloque = objeto({texto,inicio:entero,fin:entero})
const subtitulos = {anyOf:[
  objeto({palabras:{type:'integer',minimum:1,maximum:20},renglones,pausa:entero,enfasis},['palabras']),
  objeto({bloques:{type:'array',minItems:1,items:bloque},renglones,enfasis},['bloques'])
]}
const nombreToma = {type:'string',pattern:'^[a-z0-9]+(?:-[a-z0-9]+)*$'}
const voz = {type:'array',items:objeto({toma:nombreToma,frase:texto,pausa:entero},['toma','frase'])}
const escena = objeto({
  id:texto, anim:{const:'tarjeta'}, voz, rotulo:texto, texto,
  ventana:{type:'integer',minimum:porCuadro(Math.max(...FPS)),maximum:MAXIMO}, recortarVoz:{type:'boolean'},
  subtitulos,
  veredicto:objeto({
    valor:{enum:['CIERTO','FALSO','?']},
    en:{type:'string',pattern:'(?:'+ancla.source+'|^fin-\\d+(?:\\.\\d+)?$)'}
  })
},['id','anim','voz','rotulo','texto'])
const guion = ajv.compile(objeto({
  version:{const:1}, fps:{enum:FPS},
  audio:objeto({lufs:{type:'number',minimum:RANGO_LUFS.minimo,maximum:RANGO_LUFS.maximo}},[]),
  salidas:{type:'array',minItems:1,items:salida},
  total:entero, escenas:{type:'array',minItems:1,items:escena}
},['version','fps','salidas','total','escenas']))
const tomas = ajv.compile({type:'object',propertyNames:nombreToma,additionalProperties:{
  type:'array',minItems:1,items:objeto({palabra:texto,inicio:entero,fin:entero})
}})

// Los dos registros Unicode de Archivo Bold usan cmap formato 4 (BMP).
function mapa(b) {
  const u = p=>b.readUInt16BE(p)
  const tabla = b.readUInt32BE(b.indexOf('cmap')+8)
  const p = tabla+b.readUInt32BE(tabla+8)
  if (u(p)!==4) throw Error('ENTORNO cmap incompatible')
  const n = u(p+6)
  return letra=>{
    const c = letra.codePointAt(0)
    for (let i=p+14;i<p+14+n;i+=2) {
      if (c>u(i)) continue
      const primero = u(i+n+2)
      if (c<primero) return false
      const delta = u(i+2*n+2), r = i+3*n+2
      const g = u(r) ? u(r+u(r)+2*(c-primero)) : c
      return g!==0 && ((g+delta)&65535)!==0
    }
    return false
  }
}

let glifo
function glifoDeArchivo() {
  if (!glifo) {
    const fuente = JSON.parse(readFileSync('assets.json')).find(a=>a.ruta.endsWith('.ttf'))
    if (!fuente) throw Error('ENTORNO falta fuente')
    const b = readFileSync(fuente.ruta)
    recurso(fuente,b)
    glifo = mapa(b)
  }
  return glifo
}

export function validar(datos, palabras) {
  const errores = []
  for (const [test,entrada] of [[guion,datos],[tomas,palabras]]) {
    if (!test(entrada)) {
      errores.push(ajv.errorsText(test.errors))
      if (test.errors.some(e=>e.instancePath.endsWith('/veredicto/en'))) errores.push(ayudaAncla)
    }
  }
  if (errores.length) throw Error(errores.join('\n'))
  const repetidos = lista=>lista.filter((v,i)=>lista.indexOf(v)!==i)
  for (const id of repetidos(datos.salidas.map(s=>s.id))) errores.push(id+' ID de salida repetido')
  for (const s of datos.salidas) zonaSegura(s)
  for (const [nombre,lista] of Object.entries(palabras)) {
    let fin = 0
    for (const p of lista) {
      if (p.inicio < fin || p.fin <= p.inicio) errores.push(nombre+' tiempos desordenados')
      fin = p.fin
    }
  }
  for (const id of repetidos(datos.escenas.map(e=>e.id))) errores.push(id+' ID repetido')
  const dicho = texto=>separar(texto.normalize('NFC')).join(' ')
  const tiene = glifoDeArchivo()
  const sinGlifo = texto=>[...texto].some(c=>!/\s/.test(c) && !tiene(c))
  const revisar = (campo,texto)=>{ if (sinGlifo(texto)) errores.push(campo+' GLIFO_FALTA') }
  for (const e of datos.escenas) {
    revisar(e.id+' rotulo',e.rotulo)
    revisar(e.id+' texto',e.texto)
    for (const b of e.subtitulos?.bloques ?? []) revisar(e.id+' bloque',b.texto)
    for (const {toma} of e.voz) if (Object.hasOwn(palabras,toma))
      for (const p of palabras[toma]) revisar(e.id+' '+toma,p.palabra)
    if (e.ventana<porCuadro(datos.fps)) errores.push(e.id+' ventana menor que un cuadro')
    if (e.ventana!==undefined && e.voz.at(-1)?.pausa!==undefined) errores.push(e.id+' pausa con ventana')
    if (e.recortarVoz && e.ventana===undefined) errores.push(e.id+' recortarVoz sin ventana')
    if (!e.voz.length && e.ventana===undefined) errores.push(e.id+' VENTANA_FALTA')
    if (!e.voz.length && e.subtitulos) errores.push(e.id+' SUBTITULOS_SIN_VOZ')
    for (const nombre of repetidos(e.voz.map(v=>v.toma))) errores.push(e.id+' TOMA_REPETIDA '+nombre)
    let largo = 0
    for (const {toma,frase,pausa=0} of e.voz) {
      if (!Object.hasOwn(palabras,toma)) {
        errores.push(e.id+' toma desconocida '+toma)
        continue
      }
      if (dicho(palabras[toma].map(p=>p.palabra).join(' ')) !== dicho(frase))
        errores.push(e.id+' frase equivocada '+toma)
      largo += palabras[toma].at(-1).fin+pausa
    }
    if (e.ventana<largo && !e.recortarVoz)
      errores.push(e.id+' VOZ_NO_ENTRA '+largo+' muestras en una ventana de '+e.ventana)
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
