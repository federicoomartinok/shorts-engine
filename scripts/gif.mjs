// Escribe assets/diagramas/recorrido.gif: el recorrido del motor para el README,
// con material real. El guion sale de ejemplos/demo, el chequeo se corre en el
// momento y los cuadros son los de tests/oro. No renderiza la demo.
//
//   npm run gif
//
// Necesita FFmpeg. Después, copiar en assets.json el sha256 que imprime.
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { setPriority, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas'
import { colores } from '../src/formatos.mjs'
import { hash } from './reglas.mjs'

const SALIDA = 'assets/diagramas/recorrido.gif'
const ANCHO = 800, ALTO = 600, FPS = 20, MARGEN = 56, FUNDIDO = 4
// Papel claro y la tinta de la demo: sus cuadros se destacan, y el único color es el de ellos.
const papel = '#F3F4F6', tinta = colores.fondo

// Bajar la prioridad ayuda, no es un requisito. FFmpeg la hereda.
try { setPriority(10) } catch {}
if (!GlobalFonts.registerFromPath('assets/archivo/ArchivoSemiCondensed-Black.ttf', 'Recorrido'))
  throw Error('No se pudo cargar la fuente')

// Los textos salen del guion. Los campos del formato están en español: acá van en inglés.
const [escena] = JSON.parse(readFileSync('ejemplos/demo/escenas.json', 'utf8')).escenas
const lineasGuion = [`On screen: "${escena.parametros.texto}"`, `Spoken: "${escena.voz[0].frase}"`]

// El comando que se muestra es el que se corre, sobre una copia de la demo.
const copia = mkdtempSync(join(tmpdir(), 'gif-'))
let chequeo
try {
  cpSync('ejemplos/demo', join(copia, 'my-video'), { recursive: true })
  chequeo = spawnSync(process.execPath, [resolve('src/comando.mjs'), 'check', 'my-video'],
    { cwd: copia, encoding: 'utf8', windowsHide: true })
} finally { rmSync(copia, { recursive: true, force: true }) }
if (chequeo.status !== 0) throw Error('El chequeo falló: ' + chequeo.stderr)
const lineasChequeo = (chequeo.stderr + chequeo.stdout).trim().split(/\r?\n/)

const cuadros = carpeta => Promise.all([30, 329, 330].map(n => loadImage(`tests/oro/win32-x64/${carpeta}${n}.png`)))
const horizontal = { imagenes: await cuadros(''), x: MARGEN, y: 140, w: 440, h: 247.5 }
const vertical = { imagenes: await cuadros('vertical/'), x: 519, y: 140, w: 225, h: 400 }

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
// Sin imagen todavía, queda el contorno.
function video({ imagenes, x, y, w, h }, n) {
  if (n >= 0) return ctx.drawImage(imagenes[Math.min(n, 2)], x, y, w, h)
  ctx.strokeStyle = tinta
  ctx.lineWidth = 2
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2)
}

// El orden es el de src/trabajo.mjs: se chequea todo, cada formato se renderiza y
// se controla, y recién al final se aprueban los dos. s: segundos dentro del paso.
const CUADRO = 0.7
const PASOS = [
  { titulo: 'Your script and voice', dura: 3, dibujar() {
    texto('Script', MARGEN, 176, 34)
    panel(196, 176)
    lineasGuion.forEach((linea, i) => texto(linea, MARGEN + 28, 268 + i * 60, 36, papel))
    texto('+ your recording', MARGEN, 428, 34)
  } },
  { titulo: 'Check before rendering', dura: 3.2, dibujar(s) {
    panel(140, 340)
    texto('$ shorts-engine check my-video', MARGEN + 28, 208, 36, papel)
    lineasChequeo.slice(0, Math.floor(s / 0.3)).forEach((linea, i) =>
      texto(linea, MARGEN + 28, 280 + i * 60, 36, papel))
  } },
  { titulo: 'Render each format', dura: 6 * CUADRO + 0.4, videos: s => Math.floor(s / CUADRO), dibujar(s) {
    texto('16:9', MARGEN, 462, 52)
    if (s >= 3 * CUADRO) texto('9:16', MARGEN, 526, 52)
  } },
  { titulo: 'Check each video', dura: 3, videos: () => 5, dibujar(s) {
    ['Picture', 'Sound', 'Sync', 'Loudness'].forEach((nombre, i) => {
      const x = MARGEN + (i % 2) * 210, y = 456 + (i >> 1) * 64
      if (s >= 0.3 + i * 0.25) tilde(x, y, 28)
      texto(nombre, x + 42, y, 38)
    })
  } },
  { titulo: 'Two approved videos', dura: 3, videos: () => 5, dibujar() {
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
  if (paso.videos) {
    // Los videos quedan quietos mientras el paso vecino también los muestra.
    ctx.globalAlpha = Math.min(PASOS[indice - 1]?.videos ? 1 : entra, PASOS[indice + 1]?.videos ? 1 : sale)
    const v = paso.videos(s)
    video(horizontal, v)
    video(vertical, v - 3)
  }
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
  '-filter_complex', '[0:v]split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
  '-threads', '2', '-loop', '0', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-f', 'gif', temporal],
{ stdio: ['pipe', 'inherit', 'inherit'], windowsHide: true })
// Vacío si salió bien; si no, qué pasó.
let falla
const fin = new Promise(listo => {
  ffmpeg.on('error', e => listo(falla = e.code === 'ENOENT'
    ? 'Falta FFmpeg. Instalalo o indicá su ruta con MOTOR_FFMPEG.' : 'No se pudo iniciar FFmpeg: ' + e.message))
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
