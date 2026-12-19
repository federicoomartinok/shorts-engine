import { createHash } from 'node:crypto'

export const hash = datos => createHash('sha256').update(datos).digest('hex')

export function privacidad(texto) {
  if (/(?:[a-z]:[\\/]+users|\/home|\/users)[\\/]+[^\s/\\]+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b|\b(?:task|ctx|msg|term)_[a-f0-9]{8,}|\bUC[\w-]{22}\b/i.test(texto))
    throw Error('Privacidad')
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
        || (nombre && !p.integrity)) throw Error('Licencia o integridad ' + nombre)
  }
}

export function recurso(item, datos, fallo=Error) {
  if (!item?.origen?.trim() || !['Apache-2.0','OFL-1.1'].includes(item.spdx)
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
  if (!explica) throw Error('Tocaste tests/: completá la sección "Test changes" de la descripción del PR y volvé a subir')
}
