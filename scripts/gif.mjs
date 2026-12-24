// Escribe assets/diagramas/recorrido.gif: el recorrido del motor para el README,
// con material real. Arma el proyecto de ejemplos/nasa, lo chequea, lo renderiza en
// los dos formatos y pasa al GIF los cuadros de esos MP4, sin retocarlos.
//
//   npm run gif -- <carpeta>            la carpeta con los dos archivos de MATERIAL
//   npm run gif -- <carpeta> --reusar   con el chequeo y los MP4 de la vez anterior
//
// Necesita FFmpeg y FFprobe. Después, copiar en assets.json el sha256 que imprime.
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { createCanvas, GlobalFonts, ImageData } from '@napi-rs/canvas'
import { colores } from '../src/formatos.mjs'
import { voz, wav } from '../tests/voces.mjs'
import { hash } from './reglas.mjs'

// No está en el repo por su peso. Se baja de la página de cada uno.
const MATERIAL = [
  // https://svs.gsfc.nasa.gov/13003 · NASA GSFC/CIL/Brian Monroe
  { archivo: 'ParkerBeauty_HD1080.mp4', destino: 'clips/probe.mp4',
    sha256: '2738f1bc8106ea82096a6068ca264f89d3219d8eab928a9604d068c3a66985bc' },
  // https://images.nasa.gov/details/PIA22661 (el original) · NASA/GSFC/Solar Dynamics Observatory
  { archivo: 'PIA22661.jpg', destino: 'imagenes/sun.jpg',
    sha256: '292a5107a6b186ebe2a17d74d816549d17aeee868631d592870176f690f44dd9' }
]

const SALIDA = 'assets/diagramas/recorrido.gif'
const ANCHO = 800, ALTO = 600, FPS = 25, MARGEN = 56, FUNDIDO = 5
// Papel claro y la tinta de la demo: sus cuadros se destacan, y el único color es el de ellos.
const papel = '#F3F4F6', tinta = colores.fondo

// Bajar la prioridad ayuda, no es un requisito. FFmpeg la hereda.
try { setPriority(10) } catch {}
if (!GlobalFonts.registerFromPath('assets/archivo/ArchivoSemiCondensed-Black.ttf', 'Recorrido'))
  throw Error('No se pudo cargar la fuente')

const [origen, opcion] = process.argv.slice(2)
const salir = mensaje => { console.error(mensaje); process.exit(1) }
const SIN_FFMPEG = 'Falta FFmpeg. Instalalo o indicá su ruta con MOTOR_FFMPEG.'
if (!origen || (opcion && opcion !== '--reusar')) salir('Uso: npm run gif -- <carpeta con el material> [--reusar]')
const base = resolve('build/gif'), proyecto = join(base, 'my-video')
const guion = JSON.parse(readFileSync('ejemplos/nasa/escenas.json', 'utf8'))

// El proyecto completo. La voz es la de las pruebas: tonos con los tiempos de cada palabra.
function armar(carpeta, datos) {
  for (const sub of ['clips', 'imagenes', 'voz']) mkdirSync(join(carpeta, sub), { recursive: true })
  for (const { archivo, destino, sha256 } of MATERIAL) {
    const ruta = join(origen, archivo)
    if (!existsSync(ruta)) salir('Falta ' + ruta + '. La página de donde se baja está en scripts/gif.mjs.')
    if (hash(readFileSync(ruta)) !== sha256) salir('No es el archivo esperado: ' + archivo)
    copyFileSync(ruta, join(carpeta, destino))
  }
  const palabras = {}
  datos.escenas.flatMap(e => e.voz).forEach(({ toma, frase }, i) => {
    const hablada = voz(frase, i + 1)
    wav(join(carpeta, 'voz', toma + '.wav'), hablada.audio)
    palabras[toma] = hablada.palabras
  })
  writeFileSync(join(carpeta, 'escenas.json'), JSON.stringify(datos, null, 2))
  writeFileSync(join(carpeta, 'palabras.json'), JSON.stringify(palabras, null, 2))
}
armar(proyecto, guion)
const lineasGuion = ['On screen: "' + guion.escenas[0].parametros.titulo + '"', 'Spoken: "' + guion.escenas[0].voz[1].frase + '"']

const comando = resolve('src/comando.mjs')
const guardado = join(base, 'check.txt'), FORMATOS = ['horizontal', 'vertical']
async function correr(args, salida) {
  const p = spawn(process.execPath, [comando, ...args], { cwd: base, stdio: ['ignore', salida, salida], windowsHide: true })
  let texto = ''
  for (const s of [p.stderr, p.stdout]) s?.setEncoding('utf8').on('data', t => { texto += t })
  const [codigo] = await once(p, 'close')
  if (codigo !== 0) salir('Falló ' + args.join(' ') + '\n' + texto)
  return texto
}
// El chequeo que se muestra es del guion entero; cada formato se renderiza en su proceso.
if (!opcion) await Promise.all([
  correr(['check', 'my-video'], 'pipe').then(texto => writeFileSync(guardado, texto)),
  ...FORMATOS.map(formato => {
    armar(join(base, formato), { ...guion, salidas: guion.salidas.filter(s => s.formato === formato) })
    return correr(['render', formato], 'inherit')
  })
])
const lineasChequeo = readFileSync(guardado, 'utf8').trim().split(/\r?\n/)

const [mp4H, mp4V] = FORMATOS.map(formato => {
  const { salidas: [{ id, corrida }] } = JSON.parse(readFileSync(join(base, formato, 'build/aprobado.json')))
  return join(base, formato, 'build', id, 'corridas', corrida, 'salida.mp4')
})

// Un tramo seguido del MP4, achicado: `cuadros` imágenes a VIVO por segundo.
// Con más colores el archivo pasa los 3 MB.
const COLORES = 64
const VIVO = FPS / 3
function tramo(mp4, desde, dura, w, h) {
  const r = spawnSync(process.env.MOTOR_FFMPEG || 'ffmpeg', ['-v', 'error', '-threads', '2', '-ss', String(desde), '-i', mp4,
    '-t', String(dura), '-vf', `fps=${VIVO}:round=down,scale=${w}:${h}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'],
  { maxBuffer: 2 ** 30, windowsHide: true })
  if (r.error?.code === 'ENOENT') salir(SIN_FFMPEG)
  if (r.status !== 0) throw Error('No se pudo leer ' + mp4 + ': ' + (r.error?.message ?? r.stderr))
  return Array.from({ length: r.stdout.length / (w * h * 4) }, (_, i) => {
    const lienzo = createCanvas(w, h)
    lienzo.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.stdout.subarray(i * w * h * 4, (i + 1) * w * h * 4)), w, h), 0, 0)
    return lienzo
  })
}
const H = { x: MARGEN, y: 140, w: 440, h: 248 }, V = { x: 519, y: 140, w: 225, h: 400 }, GRANDE = { x: MARGEN, y: 124, w: 688, h: 387 }
// El número: desde un poco antes de que empiece su escena.
const { fps, escenas } = JSON.parse(readFileSync(join(dirname(mp4H), 'linea.json')))
const APERTURA = 0.3, NUMERO = escenas.find(e => e.id === 'heat').inicio / fps - 0.5
const numero = tramo(mp4H, NUMERO, 2.6, GRANDE.w, GRANDE.h)
const abreH = tramo(mp4H, APERTURA, 3.2, H.w, H.h), abreV = tramo(mp4V, APERTURA, 3.2, V.w, V.h)

const lienzo = createCanvas(ANCHO, ALTO), ctx = lienzo.getContext('2d')
ctx.imageSmoothingQuality = 'high'

function texto(contenido, x, y, cuerpo, color = tinta) {
  ctx.font = cuerpo + 'px Recorrido'
  ctx.fillStyle = color
  if (x + ctx.measureText(contenido).width > ANCHO - MARGEN) throw Error('No entra: ' + contenido)
  ctx.fillText(contenido, x, y)
}
function panel(y, alto) {
  ctx.fillStyle = tinta
  ctx.fillRect(MARGEN, y, ANCHO - 2 * MARGEN, alto)
}
function tilde(x, y, lado) {
  ctx.strokeStyle = tinta
  ctx.lineWidth = lado / 5
  ctx.beginPath()
  ctx.moveTo(x, y - lado * 0.35)
  ctx.lineTo(x + lado * 0.35, y)
  ctx.lineTo(x + lado, y - lado * 0.7)
  ctx.stroke()
}
// Pasado el final del tramo, queda su último cuadro.
const video = (cuadros, s, { x, y }) => ctx.drawImage(cuadros[Math.min(Math.floor(s * VIVO), cuadros.length - 1)], x, y)

// El orden es el de src/trabajo.mjs: se chequea todo, cada formato se renderiza y
// se controla, y recién al final se aprueban los dos. s: segundos dentro del paso.
const CORTE = 2.4
const PASOS = [
  { titulo: 'Your script and voice', dura: 3, dibujar() {
    texto('Script', MARGEN, 176, 34)
    const [pantalla, dicho] = lineasGuion, corte = dicho.lastIndexOf(' ', 28)
    const lineas = [pantalla, dicho.slice(0, corte), dicho.slice(corte + 1)]
    panel(196, 216)
    lineas.forEach((linea, i) => texto(linea, MARGEN + 28, 254 + i * 58, 38, papel))
    texto('+ your recording', MARGEN, 470, 34)
  } },
  { titulo: 'Check before rendering', dura: 3.2, dibujar(s) {
    panel(140, 370)
    texto('$ shorts-engine check my-video', MARGEN + 28, 208, 36, papel)
    lineasChequeo.slice(0, Math.floor(s / 0.25)).forEach((linea, i) =>
      texto(linea, MARGEN + 28, 280 + i * 60, 36, papel))
  } },
  { titulo: 'Render each format', dura: 2 * CORTE, videos(s) {
    if (s < CORTE) return video(numero, s, GRANDE)
    video(abreH, 0, H)
    video(abreV, s - CORTE, V)
  }, dibujar(s) {
    if (s < CORTE) return texto('16:9', MARGEN, 550, 36)
    texto('16:9', MARGEN, 462, 52)
    texto('9:16', MARGEN, 526, 52)
  } },
  { titulo: 'Check each video', dura: 2.8, videos() {
    video(abreH, 0, H)
    video(abreV, 0, V)
  }, dibujar(s) {
    ['Picture', 'Sound', 'Sync', 'Loudness'].forEach((nombre, i) => {
      const x = MARGEN + (i % 2) * 210, y = 456 + (i >> 1) * 64
      if (s >= 0.3 + i * 0.25) tilde(x, y, 28)
      texto(nombre, x + 42, y, 38)
    })
  } },
  { titulo: 'Two approved videos', dura: 3.2, videos(s) {
    video(abreH, s, H)
    video(abreV, s, V)
  }, dibujar() {
    ['16:9', '9:16'].forEach((formato, i) => {
      tilde(MARGEN, 462 + i * 64, 38)
      texto(formato, MARGEN + 60, 462 + i * 64, 52)
    })
  } }
]

function dibujar(indice, n, total) {
  const paso = PASOS[indice], s = n / FPS
  const entra = Math.min(1, (n + 1) / FUNDIDO), sale = Math.min(1, (total - n) / FUNDIDO)
  ctx.globalAlpha = 1
  ctx.fillStyle = papel
  ctx.fillRect(0, 0, ANCHO, ALTO)
  // Los videos no se funden: cada cuadro intermedio pesa como uno entero.
  if (paso.videos && (sale === 1 || PASOS[indice + 1]?.videos)) paso.videos(s)
  ctx.globalAlpha = Math.min(entra, sale)
  texto(paso.titulo, MARGEN, 98, 60)
  paso.dibujar(s)
  const hueco = 8, ancho = (ANCHO - 2 * MARGEN - 4 * hueco) / 5
  ctx.fillStyle = tinta
  PASOS.forEach((_, i) => {
    ctx.globalAlpha = i === indice ? 1 : 0.2
    ctx.fillRect(MARGEN + i * (ancho + hueco), 564, ancho, 6)
  })
  return lienzo.data()
}

const orden = PASOS.flatMap(({ dura }, i) => {
  const total = Math.round(dura * FPS)
  return Array.from({ length: total }, (_, n) => [i, n, total])
})
// El primer cuadro es el paso 1 ya completo; su entrada cierra el ciclo.
orden.push(...orden.splice(0, FUNDIDO))

// Se escribe aparte y se renombra al final: una falla no toca el GIF anterior.
const temporal = SALIDA + '.tmp'
const ffmpeg = spawn(process.env.MOTOR_FFMPEG || 'ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y',
  '-filter_complex_threads', '2', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${ANCHO}x${ALTO}`, '-r', String(FPS), '-i', 'pipe:0',
  '-filter_complex', `[0:v]split[a][b];[a]palettegen=max_colors=${COLORES}[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`,
  '-threads', '2', '-loop', '0', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-f', 'gif', temporal],
{ stdio: ['pipe', 'inherit', 'inherit'], windowsHide: true })
// Vacío si salió bien; si no, qué pasó.
let falla
const fin = new Promise(listo => {
  ffmpeg.on('error', e => listo(falla = e.code === 'ENOENT'
    ? SIN_FFMPEG : 'No se pudo iniciar FFmpeg: ' + e.message))
  ffmpeg.on('close', codigo => listo(falla ??= codigo === 0 ? '' : 'FFmpeg terminó con código ' + codigo))
})
// Si FFmpeg se cierra antes, lo informa su código de salida.
ffmpeg.stdin.on('error', () => {})
try {
  for (const cuadro of orden) {
    if (falla !== undefined) break
    if (!ffmpeg.stdin.write(Buffer.from(dibujar(...cuadro)))) await Promise.race([once(ffmpeg.stdin, 'drain').catch(() => fin), fin])
  }
  ffmpeg.stdin.end()
  if (await fin) {
    console.error(falla)
    process.exitCode = 1
  } else {
    renameSync(temporal, SALIDA)
    const gif = readFileSync(SALIDA)
    console.log(SALIDA, gif.length, 'bytes', orden.length / FPS, 's')
    console.log('sha256', hash(gif))
  }
} finally {
  // Con FFmpeg todavía abierto, Windows no deja borrar el temporal.
  if (falla === undefined) ffmpeg.kill()
  await fin
  rmSync(temporal, { force: true })
}
