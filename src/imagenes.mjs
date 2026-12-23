import { readFileSync, readdirSync } from 'node:fs'
import { extname, join } from 'node:path'
import { Image } from '@napi-rs/canvas'
import { hash } from '../scripts/reglas.mjs'
import { conjunto, diagnostico } from './errores.mjs'
import { MODULOS } from './modulos.mjs'

export const carpetaImagenes=Symbol('imagenes/')
// La línea comparte la ficha con los datos de entrada. Ni la ruta ni el
// archivo se serializan, y no se retiene ningún Image entre escenas.
const archivos=new WeakMap()

function buscar(dir) {
  let lista
  try { lista=readdirSync(dir).sort() }
  catch(e) { return ()=>({codigo:e.code==='ENOENT'?'IMAGEN_FALTA':'IMAGEN_ILEGIBLE'}) }
  return nombre=>{
    const candidatas=lista.filter(n=>n.slice(0,n.length-extname(n).length)===nombre)
    const admitidas=candidatas.filter(n=>/^\.(png|jpe?g|webp)$/i.test(extname(n)))
    if (admitidas.length>1) return {codigo:'IMAGEN_REPETIDA',archivos:admitidas.join(', ')}
    if (admitidas.length) return {ruta:join(dir,admitidas[0])}
    return {codigo:'IMAGEN_FALTA',archivos:candidatas.join(', ')}
  }
}

// Saltear los segmentos (incluida la miniatura EXIF) hasta el primer SOS.
function jpeg(b) {
  let medidas
  for (let i=2;i<b.length;) {
    if (b[i++]!==255) return
    while (b[i]===255) i++
    const marca=b[i++], largo=b.readUInt16BE(i)
    if (largo<2) return
    if (marca===218) return b.indexOf(Buffer.from([255,217]),i+largo)>=0 && medidas
    if (marca>=192 && marca<=207 && ![196,200,204].includes(marca))
      medidas=[b.readUInt16BE(i+5),b.readUInt16BE(i+3)]
    i+=largo
  }
}

// Comprobar el final y limitar el área antes de reservar memoria nativa.
function medidas(b) {
  if (b.subarray(0,8).toString('hex')==='89504e470d0a1a0a') {
    for (let i=8;i+12<=b.length;) {
      const fin=i+12+b.readUInt32BE(i)
      if (fin>b.length) return
      if (b.toString('latin1',i+4,i+8)==='IEND') return [b.readUInt32BE(16),b.readUInt32BE(20)]
      i=fin
    }
  }
  if (b[0]===255 && b[1]===216) return jpeg(b)
  if (b.toString('latin1',0,4)!=='RIFF' || b.toString('latin1',8,12)!=='WEBP' ||
      b.readUInt32LE(4)+8>b.length) return
  switch (b.toString('latin1',12,16)) {
    case 'VP8 ': return [b.readUInt16LE(26)&16383,b.readUInt16LE(28)&16383]
    case 'VP8L': return [(b.readUInt32LE(21)&16383)+1,((b.readUInt32LE(21)>>14)&16383)+1]
    case 'VP8X': return [b.readUIntLE(24,3)+1,b.readUIntLE(27,3)+1]
  }
}

async function abrir(bytes,foto=new Image()) {
  foto.src=bytes
  await foto.decode()
  return foto
}

async function leer({ruta,codigo,archivos:nombres},lector) {
  if (!ruta) return {codigo:codigo??'IMAGEN_FALTA',archivos:nombres}
  try {
    const bytes=readFileSync(ruta)
    const [w,h]=medidas(bytes) || []
    if (!w || !h) return {codigo:'IMAGEN_ILEGIBLE'}
    if (w*h>64000000) return {codigo:'IMAGEN_GRANDE',ancho:w,alto:h}
    const {width:ancho,height:alto}=await abrir(bytes,lector)
    if (ancho*alto!==w*h) return {codigo:'IMAGEN_ILEGIBLE'}
    const ficha={sha256:hash(bytes),ancho,alto}
    archivos.set(ficha,bytes)
    return ficha
  } catch(e) { return {codigo:e.code==='ENOENT'?'IMAGEN_FALTA':'IMAGEN_ILEGIBLE'} }
}

export async function cargarImagenes(datos,modulos=MODULOS,rutas={},dir) {
  const usadas=new Map(), errores=[]
  let encontrar,lector
  for (const {id,anim,parametros} of datos.escenas) {
    // Una imagen, o varias cuando el fondo tiene más de un plano.
    const nombres=formato=>[modulos[anim].imagen?.(parametros,formato)].flat().filter(n=>n!==undefined)
    const distintas=nombres('horizontal').join('\n')!==nombres('vertical').join('\n')
    // Una vez por imagen, aunque la usen varias salidas.
    for (const [imagen,formato] of new Map(datos.salidas.flatMap(s=>nombres(s.formato).map(n=>[n,s.formato])))) {
      encontrar??=dir ? buscar(dir) : nombre=>({ruta:Object.hasOwn(rutas,nombre)?rutas[nombre]:undefined})
      if (!usadas.has(imagen)) {
        usadas.set(imagen,await leer(encontrar(imagen),lector??=new Image()))
        await new Promise(setImmediate)
      }
      const {codigo,...detalle}=usadas.get(imagen)
      if (codigo) errores.push(diagnostico(codigo,{escena:id,imagen,...(distintas && {formato}),...detalle}))
    }
  }
  if (errores.length) throw conjunto(errores)
  if (usadas.size) {
    datos.imagenes=Object.fromEntries(usadas)
    datos.huella=hash(JSON.stringify([datos.huella,datos.imagenes]))
  }
  return datos
}

export function imagenDe(linea,modulo,escena) {
  const [nombre]=[modulo.imagen?.(escena.parametros,linea.formato)].flat()
  if (nombre!==undefined) return abrir(archivos.get(linea.imagenes[nombre]))
}

// La foto de una ficha de la línea, lista para dibujar.
export const abrirImagen=ficha=>abrir(archivos.get(ficha))
