import { error, diagnostico, conjunto, esquema, withNames } from './errores.mjs'
import Ajv from 'ajv/dist/2020.js'
import { readFileSync } from 'node:fs'
import { hash, recurso } from '../scripts/reglas.mjs'
import { MODULOS } from './modulos.mjs'
import { toInternal } from './names.mjs'
import { conAnclas, revisarParametros, capasSinDibujo } from './registro.mjs'
import { VISIBLE, glifoDe, letraPropia, rutaPaquete } from './texto.mjs'
import { COLORES, CONTRASTE, DISTANCIA, ENTRADAS, contraste, distancia, estiloDe, FORMATOS, LUGARES, TAMANOS, zonaSegura } from './formatos.mjs'
import { separar, ayudaAncla } from './subtitulos.mjs'
import { FPS, porCuadro } from './reloj.mjs'
import { RANGO_LUFS, RANGO_MUSICA } from './volumen.mjs'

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
const color = {type:'string',pattern:'^#[0-9a-fA-F]{6}$'}
const estilo = objeto({letra:texto,tamano:{enum:Object.keys(TAMANOS)},lugar:{anyOf:[{enum:LUGARES},{type:'number',minimum:0,maximum:100}]},
  titulo:objeto({dura:{anyOf:[{type:'number',minimum:0.5,maximum:60},{const:'escena'}]}}),entrada:{enum:ENTRADAS},resaltar:{type:'boolean'},
  colores:objeto(Object.fromEntries(Object.keys(COLORES).map(k=>[k,color])),[])},[])
const musica = objeto(Object.fromEntries(Object.entries(RANGO_MUSICA).map(([k,rango])=>[k,{type:'number',...rango}])),[])
// El guion admite en anim los nombres del registro con el que se lo lee.
const guiones = new WeakMap()
function guionDe(modulos) {
  if (!guiones.has(modulos)) guiones.set(modulos,ajv.compile(objeto({
    version:{const:1}, fps:{enum:FPS}, idioma:{enum:['es','en']}, estilo,
    audio:objeto({lufs:{type:'number',minimum:RANGO_LUFS.minimo,maximum:RANGO_LUFS.maximo},musica},[]),
    salidas:{type:'array',minItems:1,items:salida},
    total:entero, escenas:{type:'array',minItems:1,items:escena(Object.keys(modulos))}
  },['version','fps','salidas','total','escenas'])))
  return guiones.get(modulos)
}
const tomas = ajv.compile({type:'object',propertyNames:nombreToma,additionalProperties:{
  type:'array',minItems:1,items:objeto({palabra:texto,inicio:entero,fin:entero})
}})

// La letra del guion o la del motor.
function letraDe({estilo}) {
  if (estilo?.letra!==undefined) return letraPropia(estilo.letra)
  const fuente = JSON.parse(readFileSync(rutaPaquete('assets.json'))).find(a=>a.ruta.endsWith('.ttf'))
  if (!fuente) throw error('FUENTE_FALTA')
  recurso(fuente,readFileSync(rutaPaquete(fuente.ruta)),m=>error('FUENTE_INVALIDA',{},m))
  return fuente
}

// Los colores que se pintan uno sobre otro, con lo que les falta para leerse.
function revisarColores(datos) {
  const {colores} = estiloDe(datos), {texto,contorno,resaltado} = colores
  const errores = [['texto',texto],['resaltado',resaltado]]
    .map(([cual,color])=>({cual,color,contraste:contraste(color,contorno)}))
    .filter(c=>c.contraste<CONTRASTE)
    .map(c=>diagnostico('COLOR_SIN_CONTRASTE',{campo:'estilo/colores/'+c.cual,color:c.color,contorno,
      contraste:Math.floor(c.contraste*10)/10,minimo:CONTRASTE}))
  if (distancia(texto,resaltado)<DISTANCIA)
    errores.push(diagnostico('COLOR_IGUAL',{campo:'estilo/colores/resaltado',color:resaltado,otro:texto}))
  return errores
}

// Los textos de los parámetros, cada uno con su ruta.
function textos(valor,ruta) {
  if (typeof valor==='string') return [[ruta,valor]]
  if (!valor || typeof valor!=='object') return []
  return Object.entries(valor).flatMap(([k,v])=>textos(v,ruta+'/'+k))
}

const rutas = ajv.compile({type:'object',additionalProperties:{type:'string',minLength:1}})

export function validarEsquemas(datos, palabras, modulos=MODULOS, voces, imagenes, archivoMusica, clips) {
  const errores = []
  const mensajes=[]
  const partes=[[guionDe(modulos),datos,'escenas'],[tomas,palabras,'palabras']]
  if (voces!==undefined) partes.push([rutas,voces,'voces'])
  if (imagenes!==undefined) partes.push([rutas,imagenes,'imagenes'])
  if (archivoMusica!==undefined) partes.push([rutas,{musica:archivoMusica},''])
  if (clips!==undefined) partes.push([rutas,clips,'clips'])
  for (const [test,entrada,campo] of partes) {
    if (!test(entrada)) {
      mensajes.push(ajv.errorsText(test.errors))
      for (const e of test.errors) {
        const [,lista,i]=e.instancePath.split('/')
        const id=campo==='escenas' ? entrada?.[lista]?.[i]?.id : undefined
        const contexto=typeof id!=='string'?{}:lista==='escenas'?{escena:id}:{salida:id}
        errores.push(esquema(e,ajv.errorsText([e]),{campo:campo==='escenas'?'':campo,...contexto}))
      }
      if (test.errors.some(e=>e.instancePath.endsWith('/veredicto/en'))) mensajes.push(ayudaAncla)
    }
  }
  if (errores.length) throw conjunto(errores,mensajes.join('\n'))
}

export function validar(datos, palabras, modulos=MODULOS) {
  validarEsquemas(datos,palabras,modulos)
  const errores = revisarColores(datos)
  const repetidos = lista=>lista.filter((v,i)=>lista.indexOf(v)!==i)
  for (const id of repetidos(datos.salidas.map(s=>s.id))) errores.push(diagnostico('SALIDA_REPETIDA',{salida:id}))
  for (const s of datos.salidas) zonaSegura(s)
  for (const [nombre,lista] of Object.entries(palabras)) {
    let fin = 0
    for (const p of lista) {
      if (p.inicio < fin || p.fin <= p.inicio) errores.push(diagnostico('TIEMPOS_TOMA',{toma:nombre}))
      fin = p.fin
    }
  }
  for (const id of repetidos(datos.escenas.map(e=>e.id))) errores.push(diagnostico('ESCENA_REPETIDA',{escena:id}))
  const dicho = texto=>separar(texto.normalize('NFC'))
  const tiene = glifoDe(letraDe(datos))
  // Los textos se parten por separadores; otro espacio llega a la fuente.
  function revisar(escena,campo,texto,toma,separadores=/[ \t\r\n]/) {
    const faltan=[...new Set(texto)].filter(c=>!separadores.test(c) && !tiene(c))
    if (faltan.length) errores.push(diagnostico('GLIFO_FALTA',{escena,campo,toma,faltan,letra:datos.estilo?.letra!==undefined}))
  }
  for (const [indice,e] of datos.escenas.entries()) {
    const modulo = modulos[e.anim]
    errores.push(...revisarParametros(e.id,modulo,e.parametros,indice),...capasSinDibujo(e,modulo))
    for (const [ruta,texto] of textos(e.parametros,'parametros')) revisar(e.id,ruta,texto)
    for (const b of e.subtitulos?.bloques ?? []) revisar(e.id,'subtitulos.bloques',b.texto)
    for (const v of e.subtitulos?.enfasis ?? []) revisar(e.id,'enfasis',v,undefined,/\s/)
    for (const {toma} of e.voz) if (Object.hasOwn(palabras,toma))
      for (const p of palabras[toma]) revisar(e.id,undefined,p.palabra,toma)
    if (e.ventana<porCuadro(datos.fps)) errores.push(diagnostico('VENTANA_CORTA',{escena:e.id}))
    if (e.ventana!==undefined && e.voz.at(-1)?.pausa!==undefined) errores.push(diagnostico('PAUSA_CON_VENTANA',{escena:e.id}))
    if (e.recortarVoz && e.ventana===undefined) errores.push(diagnostico('RECORTE_SIN_VENTANA',{escena:e.id}))
    if (!e.voz.length && e.ventana===undefined) errores.push(diagnostico('VENTANA_FALTA',{escena:e.id}))
    if (!e.voz.length && e.subtitulos) errores.push(diagnostico('SUBTITULOS_SIN_VOZ',{escena:e.id}))
    for (const nombre of repetidos(e.voz.map(v=>v.toma))) errores.push(diagnostico('TOMA_REPETIDA',{escena:e.id,toma:nombre}))
    let largo = 0
    for (const {toma,frase,pausa=0} of e.voz) {
      if (!Object.hasOwn(palabras,toma)) {
        errores.push(diagnostico('TOMA_DESCONOCIDA',{escena:e.id,toma}))
        continue
      }
      const esperada=dicho(palabras[toma].map(p=>p.palabra).join(' ')), actual=dicho(frase)
      const i=esperada.findIndex((v,i)=>v!==actual[i])
      const n=i<0?esperada.length:i
      if (i>=0 || actual.length!==esperada.length)
        errores.push(diagnostico('FRASE_EQUIVOCADA',{escena:e.id,toma,palabra:n+1,esperada:esperada[n],actual:actual[n]}))
      largo += palabras[toma].at(-1).fin+pausa
    }
    if (e.ventana<largo && !e.recortarVoz)
      errores.push(diagnostico('VOZ_NO_ENTRA',{escena:e.id,largo,ventana:e.ventana}))
  }
  if (errores.length) throw conjunto(errores)
  return {...datos,palabras}
}

export function leer(dir='ejemplos/demo') {
  const json = ruta => JSON.parse(readFileSync(ruta))
  const [escenas,palabras,names] = toInternal(json(dir+'/escenas.json'),json(dir+'/palabras.json'))
  return withNames(names,()=>cargar(escenas,palabras))
}

// voces y musica: las huellas de los archivos, que entran en la de la corrida.
export function cargar(escenas,palabras,modulos,voces,musica) {
  const datos = validar(escenas,palabras,modulos)
  const fuente = letraDe(datos)
  // La ruta de una letra propia no entra en la huella ni en la línea: sí su contenido.
  if (fuente.propia) datos.estilo = {...datos.estilo,letra:fuente.sha256}
  return {...datos,fuente,...(musica && {musica}),
    huella:hash(JSON.stringify({...datos,...(voces && {voces}),...(musica && {musica})}))}
}
