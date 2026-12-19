import { error, diagnostico, conjunto, esquema } from './errores.mjs'
import Ajv from 'ajv/dist/2020.js'
import { readFileSync } from 'node:fs'
import { hash, recurso } from '../scripts/reglas.mjs'
import { MODULOS } from './modulos.mjs'
import { conAnclas, revisarParametros, capasSinDibujo } from './registro.mjs'
import { VISIBLE, glifoDe, rutaPaquete } from './texto.mjs'
import { FORMATOS, zonaSegura } from './formatos.mjs'
import { separar, ayudaAncla } from './subtitulos.mjs'
import { FPS, porCuadro } from './reloj.mjs'
import { RANGO_LUFS } from './volumen.mjs'

// Una hora: acota lo que se le puede pedir a la memoria y al disco.
const MAXIMO = 3600*48000
const ajv = conAnclas(new Ajv({allErrors:true,strict:true}))
const texto = {type:'string',pattern:VISIBLE}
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
const escena = anims => objeto({
  id:texto, anim:{enum:anims}, voz, parametros:{type:'object'},
  ventana:{type:'integer',minimum:porCuadro(Math.max(...FPS)),maximum:MAXIMO}, recortarVoz:{type:'boolean'},
  subtitulos,
  veredicto:objeto({valor:{enum:['CIERTO','FALSO','?']},en:{ancla:true}})
},['id','anim','voz','parametros'])
// El guion admite en anim los nombres del registro con el que se lo lee.
const guiones = new WeakMap()
function guionDe(modulos) {
  if (!guiones.has(modulos)) guiones.set(modulos,ajv.compile(objeto({
    version:{const:1}, fps:{enum:FPS},
    audio:objeto({lufs:{type:'number',minimum:RANGO_LUFS.minimo,maximum:RANGO_LUFS.maximo}},[]),
    salidas:{type:'array',minItems:1,items:salida},
    total:entero, escenas:{type:'array',minItems:1,items:escena(Object.keys(modulos))}
  },['version','fps','salidas','total','escenas'])))
  return guiones.get(modulos)
}
const tomas = ajv.compile({type:'object',propertyNames:nombreToma,additionalProperties:{
  type:'array',minItems:1,items:objeto({palabra:texto,inicio:entero,fin:entero})
}})

let glifo
function glifoDeArchivo() {
  if (!glifo) {
    const fuente = JSON.parse(readFileSync(rutaPaquete('assets.json'))).find(a=>a.ruta.endsWith('.ttf'))
    if (!fuente) throw error('FUENTE_FALTA','ENTORNO falta fuente')
    glifo = glifoDe(fuente)
  }
  return glifo
}

// Los textos de los parámetros, cada uno con su ruta.
function textos(valor,ruta) {
  if (typeof valor==='string') return [[ruta,valor]]
  if (!valor || typeof valor!=='object') return []
  return Object.entries(valor).flatMap(([k,v])=>textos(v,ruta+'/'+k))
}

export function validar(datos, palabras, modulos=MODULOS) {
  const errores = []
  const mensajes=[]
  for (const [test,entrada,campo] of [[guionDe(modulos),datos,'escenas'],[tomas,palabras,'palabras']]) {
    if (!test(entrada)) {
      mensajes.push(ajv.errorsText(test.errors))
      for (const e of test.errors) errores.push(esquema(e,ajv.errorsText([e]),{campo}))
      if (test.errors.some(e=>e.instancePath.endsWith('/veredicto/en'))) mensajes.push(ayudaAncla)
    }
  }
  if (errores.length) throw conjunto(errores,mensajes.join('\n'))
  const repetidos = lista=>lista.filter((v,i)=>lista.indexOf(v)!==i)
  for (const id of repetidos(datos.salidas.map(s=>s.id))) errores.push(diagnostico('SALIDA_REPETIDA',id+' ID de salida repetido',{salida:id}))
  for (const s of datos.salidas) zonaSegura(s)
  for (const [nombre,lista] of Object.entries(palabras)) {
    let fin = 0
    for (const p of lista) {
      if (p.inicio < fin || p.fin <= p.inicio) errores.push(diagnostico('TIEMPOS_TOMA',nombre+' tiempos desordenados',{toma:nombre}))
      fin = p.fin
    }
  }
  for (const id of repetidos(datos.escenas.map(e=>e.id))) errores.push(diagnostico('ESCENA_REPETIDA',id+' ID repetido',{escena:id}))
  const dicho = texto=>separar(texto.normalize('NFC')).join(' ')
  const tiene = glifoDeArchivo()
  const sinGlifo = texto=>[...texto].some(c=>!/\s/.test(c) && !tiene(c))
  function revisar(escena,campo,texto) {
    if (sinGlifo(texto)) errores.push(diagnostico('GLIFO_FALTA',escena+' '+campo+' GLIFO_FALTA',
      {escena,campo:campo==='bloque'?'subtitulos.bloques':campo}))
  }
  for (const e of datos.escenas) {
    const modulo = modulos[e.anim]
    errores.push(...revisarParametros(e.id,modulo,e.parametros),...capasSinDibujo(e,modulo))
    for (const [ruta,texto] of textos(e.parametros,'parametros')) revisar(e.id,ruta,texto)
    for (const b of e.subtitulos?.bloques ?? []) revisar(e.id,'bloque',b.texto)
    for (const v of e.subtitulos?.enfasis ?? []) revisar(e.id,'enfasis',v)
    for (const {toma} of e.voz) if (Object.hasOwn(palabras,toma))
      for (const p of palabras[toma]) revisar(e.id,toma,p.palabra)
    if (e.ventana<porCuadro(datos.fps)) errores.push(diagnostico('VENTANA_CORTA',e.id+' ventana menor que un cuadro',{escena:e.id}))
    if (e.ventana!==undefined && e.voz.at(-1)?.pausa!==undefined) errores.push(diagnostico('PAUSA_CON_VENTANA',e.id+' pausa con ventana',{escena:e.id}))
    if (e.recortarVoz && e.ventana===undefined) errores.push(diagnostico('RECORTE_SIN_VENTANA',e.id+' recortarVoz sin ventana',{escena:e.id}))
    if (!e.voz.length && e.ventana===undefined) errores.push(diagnostico('VENTANA_FALTA',e.id+' VENTANA_FALTA',{escena:e.id}))
    if (!e.voz.length && e.subtitulos) errores.push(diagnostico('SUBTITULOS_SIN_VOZ',e.id+' SUBTITULOS_SIN_VOZ',{escena:e.id}))
    for (const nombre of repetidos(e.voz.map(v=>v.toma))) errores.push(diagnostico('TOMA_REPETIDA',e.id+' TOMA_REPETIDA '+nombre,{escena:e.id,toma:nombre}))
    let largo = 0
    for (const {toma,frase,pausa=0} of e.voz) {
      if (!Object.hasOwn(palabras,toma)) {
        errores.push(diagnostico('TOMA_DESCONOCIDA',e.id+' toma desconocida '+toma,{escena:e.id,toma}))
        continue
      }
      if (dicho(palabras[toma].map(p=>p.palabra).join(' ')) !== dicho(frase))
        errores.push(diagnostico('FRASE_EQUIVOCADA',e.id+' frase equivocada '+toma,{escena:e.id,toma}))
      largo += palabras[toma].at(-1).fin+pausa
    }
    if (e.ventana<largo && !e.recortarVoz)
      errores.push(diagnostico('VOZ_NO_ENTRA',e.id+' VOZ_NO_ENTRA '+largo+' muestras en una ventana de '+e.ventana,{escena:e.id,largo,ventana:e.ventana}))
  }
  if (errores.length) throw conjunto(errores)
  return {...datos,palabras}
}

export function leer(dir='ejemplos/demo') {
  const json = ruta => JSON.parse(readFileSync(ruta))
  return cargar(json(dir+'/escenas.json'),json(dir+'/palabras.json'))
}

export function cargar(escenas,palabras,modulos) {
  const datos = validar(escenas,palabras,modulos)
  const fuente = JSON.parse(readFileSync(rutaPaquete('assets.json'))).find(a=>a.ruta.endsWith('.ttf'))
  if (!fuente) throw error('FUENTE_FALTA','ENTORNO falta fuente')
  recurso(fuente,readFileSync(rutaPaquete(fuente.ruta)),m=>error('FUENTE_INVALIDA',m))
  return {...datos,fuente,huella:hash(JSON.stringify(datos))}
}

function control() { throw new TypeError('control') }
