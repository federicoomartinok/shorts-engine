// Escribe assets/diagramas/recorrido.gif: el recorrido del motor para el README,
// con material real. Arma el proyecto de ejemplos/nasa, lo chequea, lo renderiza en
// los dos formatos y pasa al GIF los cuadros de esos MP4 y la salida de los comandos.
//
//   npm run gif -- <carpeta>            la carpeta con los dos archivos de MATERIAL
//   npm run gif -- <carpeta> --reusar   con el chequeo y los MP4 de la vez anterior
//
// Necesita FFmpeg, FFprobe y la fuente Cascadia Mono, que trae Windows 11. Después, copiar en assets.json el sha256 que imprime.
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { createCanvas, GlobalFonts, ImageData } from '@napi-rs/canvas'
import { voz, wav } from '../tests/voces.mjs'
import { hash } from './reglas.mjs'
import { settings } from '../src/files.mjs'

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
// Bajar la prioridad ayuda, no es un requisito. FFmpeg la hereda.
try { setPriority(10) } catch {}

const [origen, opcion] = process.argv.slice(2)
const salir = mensaje => { console.error(mensaje); process.exit(1) }
const SIN_FFMPEG = 'FFmpeg is missing. Install it or give its path in SHORTS_ENGINE_FFMPEG.'
if (!origen || (opcion && opcion !== '--reusar')) salir('Usage: npm run gif -- <folder with the two files> [--reusar]')
// Las mismas variables que el comando, con las mismas reglas.
let programa
try { programa = settings().ffmpeg } catch (e) { salir(e.ingles) }
if (!GlobalFonts.has('Cascadia Mono')) salir('The font Cascadia Mono is missing: https://github.com/microsoft/cascadia-code')
const base = resolve('build/gif'), proyecto = join(base, 'my-video')
const guion = JSON.parse(readFileSync('ejemplos/nasa/escenas.json', 'utf8'))

// El proyecto completo. La voz es la de las pruebas: tonos con los tiempos de cada palabra.
function armar(carpeta, datos) {
  for (const sub of ['clips', 'imagenes', 'voz']) mkdirSync(join(carpeta, sub), { recursive: true })
  for (const { archivo, destino, sha256 } of MATERIAL) {
    const ruta = join(origen, archivo)
    if (!existsSync(ruta)) salir(ruta + ' is missing. The page to download it from is in scripts/gif.mjs.')
    if (hash(readFileSync(ruta)) !== sha256) salir('This is not the expected file: ' + archivo)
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

const comando = resolve('src/comando.mjs')
async function correr(orden) {
  const p = spawn(process.execPath, [comando, orden, 'my-video'], { cwd: base, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
  let texto = ''
  for (const s of [p.stderr, p.stdout]) s.setEncoding('utf8').on('data', t => { texto += t })
  const [codigo] = await once(p, 'close')
  if (codigo !== 0) salir(orden + ' failed\n' + texto)
  writeFileSync(join(base, orden + '.txt'), texto)
}
if (!opcion) await Promise.all(['check', 'render'].map(correr))
// Lo que dijo cada comando. De render se muestran solo las etapas de codificar y verificar.
const dijo = orden => readFileSync(join(base, orden + '.txt'), 'utf8').trim().split(/\r?\n/)
const chequeo = dijo('check'), etapas = dijo('render').filter(l => /: (encoding|verifying) video$/.test(l))

const { salidas } = JSON.parse(readFileSync(join(proyecto, 'build/aprobado.json')))
const [mp4H, mp4V] = ['horizontal', 'vertical'].map(formato => {
  const { id, corrida } = salidas.find(s => s.id === formato)
  return join(proyecto, 'build', id, 'corridas', corrida, 'salida.mp4')
})
const { fps, escenas } = JSON.parse(readFileSync(join(dirname(mp4H), 'linea.json')))
const segundo = id => escenas.find(e => e.id === id).inicio / fps

const FPS = 12.5, ESCALA = 1.4, ANCHO = Math.round(700 * ESCALA), ALTO = Math.round(210 * ESCALA)
// El video sin los créditos, que van en el README, y sin el final de la escena del número.
const DURA = segundo('credits') - 1.8
const px = n => 2 * Math.round(n * ESCALA / 2)

// Un píxel casi igual al de su izquierda toma ese color, y el GIF pesa la mitad. Nunca se
// copia del cuadro anterior: dejaba marcado lo que ya se había ido.
const TOLERANCIA = 6, COLORES = 256
function alisar(datos, w) {
  for (let i = 4; i < datos.length; i += 4) {
    if (i % (w * 4) === 0) continue
    const j = i - 4
    if ([0, 1, 2].every(k => Math.abs(datos[i + k] - datos[j + k]) <= TOLERANCIA)) datos.copyWithin(i, j, j + 3)
  }
}

// El comienzo del MP4, achicado.
function tramo(mp4, w, h) {
  const r = spawnSync(programa, ['-v', 'error', '-threads', '2', '-i', mp4,
    '-t', String(DURA), '-vf', `fps=${FPS},scale=${w}:${h}:flags=lanczos`, '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'],
  { maxBuffer: 2 ** 30, windowsHide: true })
  if (r.error?.code === 'ENOENT') salir(SIN_FFMPEG)
  if (r.status !== 0) throw Error('Could not read ' + mp4 + ': ' + (r.error?.message ?? r.stderr))
  const largo = w * h * 4
  alisar(r.stdout, w)
  return Array.from({ length: r.stdout.length / largo }, (_, i) => {
    const cuadro = createCanvas(w, h)
    cuadro.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.stdout.subarray(i * largo, (i + 1) * largo)), w, h), 0, 0)
    return cuadro
  })
}

// Una ventana oscura que se distingue sobre GitHub claro y oscuro.
const FONDO = '#0F141B', BORDE = '#30363D', CLARO = '#E6EDF3', GRIS = '#9DA7B3', VERDE = '#3FB950'
const lienzo = createCanvas(ANCHO, ALTO), ctx = lienzo.getContext('2d')
ctx.scale(ESCALA, ESCALA)
function caja(x, y, w, h, radio, relleno, borde) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radio)
  if (relleno) { ctx.fillStyle = relleno; ctx.fill() }
  if (borde) { ctx.strokeStyle = borde; ctx.lineWidth = 1; ctx.stroke() }
}
function texto(contenido, x, y, cuerpo, color, alineado = 'left') {
  ctx.font = cuerpo + 'px "Cascadia Mono"'
  ctx.textAlign = alineado
  ctx.fillStyle = color
  ctx.fillText(contenido, x, y)
}
function video(cuadros, n, { x, y, w, h }) {
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 4)
  ctx.clip()
  ctx.drawImage(cuadros[Math.min(n, cuadros.length - 1)], x, y, w, h)
  ctx.restore()
}

// A la izquierda, la terminal; a la derecha, los dos videos, que corren a la vez.
const TERMINAL = 237, H = { x: 251, y: 15, w: 320, h: 180 }, V = { x: 585, y: 15, w: 101, h: 180 }
const LETRA = 11.5, RENGLON = 16.5
const cuadrosH = tramo(mp4H, px(H.w), px(H.h)), cuadrosV = tramo(mp4V, px(V.w), px(V.h))

// Los renglones con el momento en que aparece cada uno, en segundos.
const renglones = []
let reloj = 0.3
function orden(nombre, dichas, cada) {
  renglones.push({ texto: '$ shorts-engine ' + nombre + ' my-video', color: CLARO, desde: reloj, hasta: reloj + 0.7 })
  reloj += 1
  for (const linea of dichas) {
    renglones.push({ texto: linea, color: linea === 'Check passed.' ? VERDE : GRIS, desde: reloj, hasta: reloj })
    reloj += cada
  }
}
orden('check', chequeo, 0.16)
renglones.push({ texto: '', desde: reloj, hasta: reloj })
reloj += 0.4
orden('render', etapas, 0.45)
const TOTAL = Math.round((DURA + reloj) * FPS)
// Cada video aparece cuando termina su control.
const listo = formato => renglones.findIndex(r => r.texto.startsWith(formato + ': verifying')) + 1
const aparece = formato => renglones[listo(formato)]?.desde ?? reloj

function dibujar(n) {
  // El ciclo empieza con todo hecho y los videos andando; después se escribe de nuevo.
  const s = n / FPS, escribe = s >= DURA, t = escribe ? s - DURA : Infinity
  // Esquinas rectas: con transparencia, cada cuadro del GIF se guarda entero.
  caja(0, 0, 700, 210, 0, FONDO)
  caja(0.5, 0.5, 699, 209, 0, '', BORDE)
  ctx.fillStyle = BORDE
  ctx.fillRect(TERMINAL, 0, 1, 210)
  renglones.forEach(({ texto: linea, color, desde, hasta }, i) => {
    if (t < desde) return
    const visto = t >= hasta ? linea.length : Math.floor(linea.length * (t - desde) / (hasta - desde))
    texto(linea.slice(0, visto), 14, 26 + i * RENGLON, LETRA, color)
  })
  // Mientras se escribe queda el final de la vuelta anterior, atenuado.
  for (const [formato, cuadros, lugar] of [['horizontal', cuadrosH, H], ['vertical', cuadrosV, V]]) {
    const nuevo = t >= aparece(formato)
    video(cuadros, escribe && nuevo ? 0 : n, lugar)
    if (!nuevo) caja(lugar.x, lugar.y, lugar.w, lugar.h, 4, FONDO + 'A6')
  }
  return lienzo.data()
}

// Se escribe aparte y se renombra al final: una falla no toca el GIF anterior.
const temporal = SALIDA + '.tmp'
const ffmpeg = spawn(programa, ['-hide_banner', '-loglevel', 'error', '-y',
  '-filter_complex_threads', '2', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${ANCHO}x${ALTO}`, '-r', String(FPS), '-i', 'pipe:0',
  '-filter_complex', `[0:v]split[a][b];[a]palettegen=max_colors=${COLORES}[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`,
  '-threads', '2', '-loop', '0', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-f', 'gif', temporal],
{ stdio: ['pipe', 'inherit', 'inherit'], windowsHide: true })
// Vacío si salió bien; si no, qué pasó.
let falla
const fin = new Promise(listo => {
  ffmpeg.on('error', e => listo(falla = e.code === 'ENOENT'
    ? SIN_FFMPEG : 'Could not start FFmpeg: ' + e.message))
  ffmpeg.on('close', codigo => listo(falla ??= codigo === 0 ? '' : 'FFmpeg ended with code ' + codigo))
})
// Si FFmpeg se cierra antes, lo informa su código de salida.
ffmpeg.stdin.on('error', () => {})
try {
  for (let n = 0; n < TOTAL; n++) {
    if (falla !== undefined) break
    if (!ffmpeg.stdin.write(Buffer.from(dibujar(n)))) await Promise.race([once(ffmpeg.stdin, 'drain').catch(() => fin), fin])
  }
  ffmpeg.stdin.end()
  if (await fin) {
    console.error(falla)
    process.exitCode = 1
  } else {
    renameSync(temporal, SALIDA)
    const gif = readFileSync(SALIDA)
    console.log(SALIDA, gif.length, 'bytes', TOTAL / FPS, 's')
    console.log('sha256', hash(gif))
  }
} finally {
  // Con FFmpeg todavía abierto, Windows no deja borrar el temporal.
  if (falla === undefined) ffmpeg.kill()
  await fin
  rmSync(temporal, { force: true })
}
