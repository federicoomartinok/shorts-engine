import { createHash } from 'node:crypto'

export const hash = datos => createHash('sha256').update(datos).digest('hex')

const MAIL = /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i
function sinMail(texto) {
  if (/(?:[a-z]:[\\/]+users|\/home|\/users)[\\/]+[^\s/\\]+|\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b|\b(?:task|ctx|msg|term)_[a-f0-9]{8,}|\bUC[\w-]{22}\b/i.test(texto))
    throw Error('Privacidad')
}
export function privacidad(texto) {
  if (MAIL.test(texto)) throw Error('Privacidad')
  sinMail(texto)
}

// En los datos comprimidos de los cuadros de un GIF aparecen por azar letras con forma
// de mail: ahí, y solo ahí, no se busca ese patrón. Lo demás se lee con todas las reglas,
// como está y con los trozos de cada bloque unidos.
function privacidadGif(datos) {
  const partes = [], textos = []
  let p = 0, desde = 0
  const avanzar = n => { if ((p+=n) > datos.length) throw Error('GIF inválido') }
  const byte = () => { avanzar(1); return datos[p-1] }
  const colores = campo => avanzar(campo & 128 ? 3*2**((campo & 7)+1) : 0)
  const trozos = () => {
    const lista = []
    for (let n; (n=byte());) { avanzar(n); lista.push(datos.subarray(p-n,p)) }
    return Buffer.concat(lista)
  }
  avanzar(13)
  colores(datos[10])
  for (let tipo; (tipo=byte())!==0x3b;) {
    if (tipo===0x21) { byte(); textos.push(trozos()) }
    else if (tipo===0x2c) {
      avanzar(9)
      colores(datos[p-1])
      byte()
      partes.push(datos.subarray(desde,p))
      trozos()
      desde = p
    } else throw Error('GIF inválido')
  }
  if (p!==datos.length) throw Error('GIF inválido')
  partes.push(datos.subarray(desde))
  sinMail(datos.toString())
  for (const parte of [...partes,...textos]) privacidad(parte.toString())
}
// La excepción de los cuadros es solo para un GIF registrado en assets.json.
export function privacidadArchivo(ruta, datos, registrado) {
  const gif = /^GIF8[79]a$/.test(datos.toString('latin1',0,6))
  if (gif) privacidadGif(datos)
  if (gif ? !registrado : !/\.(png|ttf)$/i.test(ruta)) privacidad(datos.toString())
}

export function mensaje(texto, commit=false) {
  const firma='Signed-off-by: dependabot[bot] <support'+'@github.com>'
  privacidad(commit ? texto.split(/\r?\n/).filter(linea=>linea!==firma).join('\n') : texto)
  if (/co-authored-by\s*:|generated\s+with/i.test(texto)) throw Error('Trailer')
}

export function tamano(ruta, bytes, registrado) {
  if (/\.(wav|mp3|ogg|opus|aiff?|aac|m4a|flac|pcm|mp4|avi|mov|mkv|webm|m4v|safetensors|pt|pth|onnx|ckpt|gguf|bin)$/i.test(ruta)
      || (bytes > 300000 && !registrado)) throw Error('Tamaño o extensión')
}

export function licencias(lock) {
  for (const [nombre,p] of Object.entries(lock.packages)) {
    if (!['Apache-2.0','MIT','BSD-3-Clause','ISC','BSD-2-Clause','0BSD'].includes(p.license)
        || (nombre && !p.integrity)) throw Error('License or integrity: ' + nombre)
  }
}

// El material de NASA no tiene una licencia SPDX: se usa según sus normas, que van
// enlazadas. Vale solo para el GIF del README.
export const NASA = Object.freeze({ruta:'assets/diagramas/recorrido.gif',spdx:'LicenseRef-NASA-Media-Guidelines',
  condiciones:'https://www.nasa.gov/nasa-brand-center/images-and-media/'})
const licenciado = item => ['Apache-2.0','OFL-1.1'].includes(item.spdx) ||
  Object.entries(NASA).every(([campo,valor])=>item[campo]===valor)

export function recurso(item, datos, fallo=Error) {
  if (!item?.origen?.trim() || !licenciado(item)
      || item.sha256 !== hash(datos)) throw fallo('Recurso ausente o alterado')
}

// Tocar tests o referencias pide explicarlo en la descripción del PR.
export function cambiosEnTests(archivos, cuerpo) {
  if (!archivos.some(ruta=>ruta.startsWith('tests/'))) return
  // El código en línea se reemplaza antes: puede nombrar un comentario sin abrirlo.
  // Un comentario sin cerrar oculta todo lo que sigue.
  const visible = cuerpo.replace(/`[^`\r\n]*`/g,'código').replace(/<!--[\s\S]*?(?:-->|$)/g,'')
  const seccion = visible.split(/^##[ \t]+(?:Test changes|Cambios en tests)[ \t]*$/im)[1]?.split(/^##?[ \t]/m)[0] ?? ''
  // Subtítulos, viñetas, casillas y rellenos no explican nada.
  const explica = seccion.split(/\r?\n/)
    .map(linea=>linea.replace(/^\s*#{1,6}(?:\s.*)?$/,'').replace(/^\s*(?:(?:[-*+>]|\d+[.)])\s+)*(?:\[[ xX]?\])?/,''))
    .some(linea=>/[\p{L}\p{N}]/u.test(linea) && !/^[\W_]*(?:tbd|todo|n\/?a|none|ninguno|nada)[\W_]*$/i.test(linea))
  if (!explica) throw Error('You changed tests/: fill in the "Test changes" section of the pull request description and push again')
}
