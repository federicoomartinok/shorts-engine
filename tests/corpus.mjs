// Corre los guiones de tests/corpus y compara lo que sale con su esperado.json.
// Los resultados se miran por fuera del motor: segundos, textos y colores.
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { createCanvas } from '@napi-rs/canvas'
import { chequear } from '../src/index.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { voz, wav } from './voces.mjs'

const comando=fileURLToPath(new URL('../src/comando.mjs',import.meta.url))
const HECHOS=['duracion','bloques','veredictos','imagenes']
const DEL_ERROR=['codigo','escena','campo','toma','archivo']
// Las imágenes de un caso son lisas, de un color por orden: así se reconoce en
// el cuadro dibujado cuál lleva cada escena.
const COLORES=[[220,40,40],[40,180,60],[40,80,220]]

const leer=ruta=>existsSync(ruta) ? JSON.parse(readFileSync(ruta,'utf8')) : undefined

function lisa(color) {
  const c=createCanvas(1080,1920), ctx=c.getContext('2d')
  ctx.fillStyle='rgb('+color+')'
  ctx.fillRect(0,0,c.width,c.height)
  return c.encodeSync('png')
}

async function hechos(linea,nombres) {
  const d=dibujante(linea), imagenes=[]
  for(const e of linea.escenas) {
    if(e.anim!=='imagen') { imagenes.push(null); continue }
    await d.preparar(e)
    const c=d.dibujar(e.inicio)
    // Debajo de la zona segura no hay ningún texto.
    const punto=c.getContext('2d').getImageData(c.width/2,Math.round((linea.zona.y1+c.height)/2),1,1).data
    imagenes.push(nombres.find((_,i)=>COLORES[i].every((v,k)=>Math.abs(v-punto[k])<8))??'ninguna')
  }
  return {
    duracion:linea.cuadros/linea.fps,
    bloques:linea.escenas.map(e=>e.subtitulos.map(s=>s.texto)),
    veredictos:linea.eventos.map(v=>({escena:v.escena,valor:v.valor,segundo:v.cuadro/linea.fps})),
    imagenes
  }
}

// Lo que muestra el comando check, para lo que pasa al leer los archivos.
function porComando(carpeta) {
  const {status,stderr}=spawnSync(process.execPath,[comando,'check',carpeta],{encoding:'utf8',windowsHide:true})
  const codigo=/^([A-Z_]+):/m.exec(stderr)?.[1]
  if(status===0 || !codigo) throw Error('check salió con '+status+': '+stderr)
  return {error:{codigo,escena:null,campo:null,archivo:/The file (\S+) is/.exec(stderr)?.[1]??null}}
}

// {error} o {salidas}, con los hechos de cada salida.
async function correr(carpeta) {
  const material=leer(join(carpeta,'material.json'))??{}
  if(material.comando) return porComando(carpeta)
  const dir=mkdtempSync(join(tmpdir(),'corpus-'))
  try {
    const escenas=leer(join(carpeta,'escenas.json'))
    const opciones={palabras:leer(join(carpeta,'palabras.json'))}
    for(const [i,nombre] of (material.imagenes??[]).entries()) {
      const ruta=join(dir,nombre+'.png')
      writeFileSync(ruta,lisa(COLORES[i]))
      ;(opciones.imagenes??={})[nombre]=ruta
    }
    for(const toma of material.voces??[]) {
      const ruta=join(dir,toma+'.wav')
      wav(ruta,voz(escenas.escenas.flatMap(e=>e.voz).find(v=>v.toma===toma).frase).audio)
      ;(opciones.voces??={})[toma]=ruta
    }
    let lineas
    try { lineas=await chequear(escenas,opciones) }
    catch(e) {
      if(!e.errores || e.codigo==='INESPERADO') throw e
      const d=e.errores[0]
      // El mismo campo se informa con puntos o con barras según el error.
      return {error:Object.fromEntries(DEL_ERROR.map(k=>[k,d[k]?.replaceAll('/','.')??null]))}
    }
    const salidas=[]
    for(const l of lineas) salidas.push(await hechos(l,material.imagenes??[]))
    return {salidas}
  } finally { rmSync(dir,{recursive:true,force:true}) }
}

// Las partes de esperado que no se cumplen. Un guion válido que da un error falla
// por la parte "error".
export function comparar(esperado,resultado) {
  const invalido='codigo' in esperado
  const claves=Object.keys(esperado)
  const admitidas=invalido ? DEL_ERROR : HECHOS
  const falta=invalido ? ['codigo','escena','campo'] : ['duracion','bloques']
  if(claves.some(k=>!admitidas.includes(k)) || falta.some(k=>!claves.includes(k)))
    throw Error('esperado.json mal formado')
  if(invalido) return resultado.error ? claves.filter(k=>resultado.error[k]!==esperado[k]) : ['error']
  if(resultado.error) return ['error']
  // Un hecho que el caso no declara quedaría sin comparar.
  if(resultado.salidas.some(s=>HECHOS.some(k=>!claves.includes(k) && [s[k]].flat().some(v=>v!=null))))
    throw Error('esperado.json mal formado: falta un hecho que el resultado trae')
  return claves.filter(k=>!resultado.salidas.every(s=>isDeepStrictEqual(s[k],esperado[k])))
}

// Lo que está mal en el corpus; vacío si cada caso hace lo que se sabe de él.
export async function revisarCorpus(dir,ejecutar=correr) {
  const casos=readdirSync(dir,{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name).sort()
  const lista=leer(join(dir,'fallas.json'))
  const problemas=[], conocidas=new Map()
  let pasan=0
  for(const f of lista) {
    if(!casos.includes(f.caso)) problemas.push(f.caso+': está en fallas.json y no tiene carpeta')
    if(conocidas.has(f.caso)) problemas.push(f.caso+': está dos veces en fallas.json')
    for(const k of ['motivo','parte','issue'])
      if(!f[k]?.trim()) problemas.push(f.caso+': falta '+k+' en fallas.json')
    if(f.parte==='error' && !f.codigo) problemas.push(f.caso+': falta el codigo que sale hoy')
    if(f.parte?.split(',').includes('campo') && f.campo===undefined)
      problemas.push(f.caso+': falta el campo que sale hoy')
    conocidas.set(f.caso,f)
  }
  for(const caso of casos) {
    const falla=conocidas.get(caso)
    let partes, resultado
    try {
      const esperado=leer(join(dir,caso,'esperado.json'))
      if(!esperado) throw Error('falta esperado.json')
      resultado=await ejecutar(join(dir,caso))
      partes=comparar(esperado,resultado)
    } catch(e) {
      problemas.push(caso+': sin resultado, '+e.message)
      continue
    }
    const salio=JSON.stringify(resultado)
    if(!partes.length) {
      if(falla) problemas.push(caso+': ya pasa, sacalo de fallas.json')
      else pasan++
    } else if(!falla) problemas.push(caso+': no cumple '+partes+'; salió '+salio)
    else if(String(partes)!==falla.parte || (falla.codigo && resultado.error?.codigo!==falla.codigo) ||
      (falla.campo!==undefined && resultado.error?.campo!==falla.campo))
      problemas.push(caso+': falla por otra cosa que la anotada ('+partes+'); salió '+salio)
  }
  return {problemas,resumen:casos.length+' casos, '+pasan+' pasan, '+lista.length+' fallas conocidas'}
}
