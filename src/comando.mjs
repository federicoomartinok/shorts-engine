#!/usr/bin/env node
// El comando shorts-engine. El motor se usa por su API pública; de errores.mjs
// salen el catálogo y los códigos de salida, los mismos de la demo.
import { readFileSync,readdirSync,statSync } from 'node:fs'
import { dirname,join,parse,resolve } from 'node:path'
import { CODES,toEnglish } from './english.mjs'
import { filesOf,isFolder,settings } from './files.mjs'
import { carpetaImagenes } from './imagenes.mjs'
import { carpetaClips } from './clip.mjs'
import { recordingName } from './grabacion.mjs'
import { commandsFor,init } from './init.mjs'
import { englishOutputs } from './outputs.mjs'
import { setPriority } from 'node:os'
import { parseArgs } from 'node:util'
import { toInternal,writtenBefore } from './names.mjs'
import { chequear,renderizar,VERSION } from './index.mjs'
import { diagnostico,conjunto,error,inesperado,salidaDemo } from './errores.mjs'

const USO=`Usage:
  shorts-engine check <folder>                  Check the script, recordings and word timings
  shorts-engine render <folder> [--out <dir>]   Check and render into <folder>/build or <dir>
  shorts-engine --help | --version
Put scene images in <folder>/imagenes/ and video clips in <folder>/clips/. Clips need FFmpeg.
Save voz.wav, voz.m4a or voz.mp3 next to escenas.json. Pause one second between phrases,
never in the middle. Or use one file per take in voz/ instead. Recordings need FFmpeg.
For background music, add musica.wav, musica.m4a or musica.mp3. It gets quieter under speech.
`
const TONOS='Note: the sound is still test tones made from the word timings. Your voice is not used yet.'
const ETAPAS={
  chequeo:'checking','ENTORNO ffmpeg':'checking FFmpeg',salida:'preparing audio',
  decodificación:'reading recordings',CODIFICADOR:'encoding video',sondeo:'verifying video'
}

function argumentos() {
  try {
    const {values,positionals}=parseArgs({args:process.argv.slice(2),allowPositionals:true,
      options:{help:{type:'boolean'},version:{type:'boolean'},out:{type:'string'}}})
    const [orden,carpeta]=positionals, opciones=Object.keys(values).length
    if((values.help || values.version) && opciones===1 && !positionals.length) return values
    if(values.help || values.version || positionals.length!==2 || !carpeta) return null
    if(orden==='init' && !opciones) return {orden,carpeta}
    if(orden==='check' && !opciones) return {orden,carpeta:resolve(carpeta)}
    if(orden==='render' && values.out!=='') return {orden,carpeta:resolve(carpeta),out:resolve(values.out??join(carpeta,'build'))}
    return null
  } catch(e) {
    if(!e.code?.startsWith('ERR_PARSE_ARGS')) throw e
    return null
  }
}

// La línea y la columna que informa Node, o las que salen de la posición.
function lugar(mensaje,texto) {
  const dicho=/line (\d+) column (\d+)/.exec(mensaje)
  if(dicho) return {linea:Number(dicho[1]),columna:Number(dicho[2])}
  const posicion=mensaje==='Unexpected end of JSON input'?texto.length:/at position (\d+)/.exec(mensaje)?.[1]
  if(posicion===undefined) return {}
  const antes=texto.slice(0,Number(posicion)).split('\n')
  return {linea:antes.length,columna:antes.at(-1).length+1}
}

// El archivo que la ruta atraviesa o nombra: el primer tramo que existe, si no es
// una carpeta.
function archivoEnRuta(ruta) {
  let dato
  // Linux responde ENOTDIR por adentro de un archivo; Windows, que no existe.
  try { dato=statSync(ruta,{throwIfNoEntry:false}) }
  catch(e) { if(e.code!=='ENOTDIR') throw e }
  if(dato) return dato.isDirectory()?undefined:ruta
  const padre=dirname(ruta)
  if(padre!==ruta) return archivoEnRuta(padre)
}

// De cada toma, su archivo en la carpeta de voces.
function leerVoces(dir,guion) {
  const tomas=new Map()
  for(const nombre of readdirSync(dir).sort()) {
    const toma=/^([^.].*)\.(?:wav|m4a|mp3)$/i.exec(nombre)?.[1]
    if(toma) tomas.set(toma,[...tomas.get(toma)??[],nombre])
  }
  const orden=Array.isArray(guion?.escenas)
    ? [...new Set(guion.escenas.flatMap(e=>Array.isArray(e?.voz)?e.voz.map(v=>v?.toma):[]))] : []
  const repetidas=[...tomas].filter(([,n])=>n.length>1)
  if(repetidas.length) throw conjunto(repetidas.map(([toma,n])=>
    diagnostico('GRABACION_REPETIDA',{toma,numero:orden.indexOf(toma)+1||undefined,archivos:n.join(', ')})))
  return Object.fromEntries([...tomas].map(([toma,[n]])=>[toma,join(dir,n)]))
}

// Lee los archivos y junta las fallas de todos.
function leerProyecto(ruta) {
  if(!isFolder(ruta)) throw error('CARPETA_FALTA',{ruta})
  const archivos=filesOf(ruta), fuentes=archivos.sources, musicas=archivos.music
  english=archivos.english
  if(archivos.warning) avisar(archivos.warning)
  if(fuentes.length>1) throw error('FUENTES_DE_VOZ',{archivos:fuentes.join(', ')})
  if(musicas.length>1) throw error('MUSICA_REPETIDA',{archivos:musicas.join(', ')})
  const errores=[]
  const leidos=[archivos.script,archivos.words].map(archivo=>{
    let texto
    try { texto=readFileSync(join(ruta,archivo),'utf8') }
    catch(e) {
      if(e.code!=='ENOENT' && !(english && e.code==='EISDIR')) throw e
      // Con grabaciones, los tiempos se estiman.
      if(archivo===archivos.words && fuentes.length) return
      errores.push(diagnostico('ARCHIVO_FALTA',{ruta,archivo}))
      return
    }
    // El Bloc de notas agrega BOM.
    texto=texto.replace(/^\uFEFF/,'')
    try { return JSON.parse(texto) }
    catch(e) { errores.push(diagnostico('JSON_INVALIDO',{ruta,archivo,...lugar(e.message,texto)})) }
  })
  if(errores.length) throw conjunto(errores)
  const [escenas,palabras,names]=toInternal(...leidos,undefined,archivos.names)
  // La letra propia va al lado de escenas.json.
  if(typeof escenas?.estilo?.letra==='string') escenas.estilo.letra=resolve(ruta,escenas.estilo.letra)
  const en=nombre=>nombre && join(ruta,nombre)
  return {escenas,palabras,names,voces:archivos.voices && leerVoces(en(archivos.voices),escenas),grabacion:en(archivos.recording),
    musica:en(musicas[0]),imagenes:en(archivos.images),clips:en(archivos.clips)}
}

const linea=texto=>process.stderr.write(texto+'\n')
// The codes of a script.json project are shown in English.
let english=false
const nombre=codigo=>english ? toEnglish(codigo,CODES) : codigo
const avisar=aviso=>linea('Warning '+nombre(aviso.codigo)+': '+guia(aviso))

function avance() {
  let id, anterior
  return evento=>{
    if(evento.id) id=evento.id
    if(!Object.hasOwn(ETAPAS,evento.etapa)) return
    const general=evento.etapa.startsWith('ENTORNO') || evento.etapa==='decodificación'
    const actual=(general?'':id+': ')+ETAPAS[evento.etapa]
    if(actual!==anterior) linea(anterior=actual)
  }
}

// Lo que se muestra no lleva datos internos: PID ni candado.
function guia({codigo,ingles}) {
  if(codigo==='CANDADO_OCUPADO')
    return 'Another render is using this output folder. Wait for it to finish before retrying.'
  return ingles.replace(/\s*\n\s*/g,' ')
}

function mostrar(e) {
  for(const d of e.errores) linea(nombre(d.codigo)+': '+guia(d))
  if(e.codigo==='INESPERADO') linea('Original message: '+String(e.cause?.message??e.message).split('\n')[0])
  else if(e.codigo!=='CANCELADO' && e.detalle)
    linea('Technical details:\n'+e.detalle.split('\n').slice(-5).map(l=>'  '+l.trimEnd()).join('\n'))
}

async function ejecutar({orden,carpeta,out},signal) {
  // init takes the folder as it was written, to say it the same way.
  if(orden==='init') {
    // The project it writes has a script.json, so its codes are the English ones.
    english=true
    await init(carpeta,{signal})
    console.log('Created '+carpeta+' with script.json, words.json, images/ and README.txt.\nNext:\n'+
      commandsFor(carpeta).map(c=>'  '+c+'\n').join('')+
      'The render needs FFmpeg. The sound is test tones until you add your voice: see README.txt.')
    return
  }
  const opciones={signal,alAvanzar:avance(),alAvisar:avisar,...settings()}
  const {escenas,palabras,names,voces,grabacion,musica,imagenes,clips}=leerProyecto(carpeta)
  // Con música y sin frases suena la música sola.
  const sola=musica && Array.isArray(escenas?.escenas) && !escenas.escenas.some(e=>e?.voz?.length)
  if(orden==='render' && !voces && !grabacion && !sola) linea(TONOS)
  opciones.grabacion=grabacion
  opciones.musica=musica
  opciones[writtenBefore]=names
  opciones[englishOutputs]=english
  if(english && grabacion) opciones[recordingName]=parse(grabacion).name
  opciones[carpetaImagenes]=imagenes
  opciones[carpetaClips]=clips
  const archivo=out && archivoEnRuta(out)
  if(archivo) throw error('DESTINO_ES_ARCHIVO',{destino:archivo})
  if(orden==='check') {
    await chequear(escenas,{...opciones,palabras,voces})
    console.log('Check passed.')
    return
  }
  const {salidas}=await renderizar(escenas,{...opciones,palabras,voces,trabajo:out})
  for(const {id,mp4,informe} of salidas) {
    for(const {escena,comparados,sinComparar,verificado,escapan,ciegos,dudosos} of informe.orden)
      linea(id+': scene '+escena+' has movement. Frame order '+
        {todo:'checked',nada:'NOT checked','en parte':'checked only in part'}[verificado]+
        (verificado!=='nada' ? ', up to '+Math.min(escenas.fps,30)+' frames away' : '')+
        ' ('+comparados+' pairs compared, '+sinComparar+' not).'+(verificado!=='nada' && escapan ?
        ' Where it was fully checked, an image up to '+escapan+' frames late or early could still pass.' : '')+
        // Lo que toca un tramo sin fin conocido no lo limita ese número.
        (verificado!=='nada' && (ciegos.length || dudosos.some(t=>t.mas)) ?
        ' A longer fault that reaches the other parts could pass too.' : ''))
    console.log(id+' '+resolve(mp4))
  }
}

const pedido=argumentos()
if(!pedido) {
  process.stderr.write(USO)
  process.exitCode=1
} else if(pedido.help) process.stdout.write(USO)
else if(pedido.version) console.log(VERSION)
else {
  const control=new AbortController()
  const abortar=()=>control.abort('cancelado')
  process.on('SIGINT',abortar)
  process.on('SIGTERM',abortar)
  try {
    // Bajar la prioridad ayuda, no es un requisito.
    try { setPriority(10) }
    catch(e) { if(!['EACCES','EPERM'].includes(e.info?.code)) throw e }
    await ejecutar(pedido,control.signal)
  } catch(e) {
    const propio=e.errores?e:inesperado(e)
    mostrar(propio)
    process.exitCode=salidaDemo(propio)
  } finally {
    if(control.signal.aborted) process.exitCode=130
    process.off('SIGINT',abortar)
    process.off('SIGTERM',abortar)
  }
}
