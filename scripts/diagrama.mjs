// Escribe assets/diagrams/how-it-works.svg: el recorrido del motor, animado solo
// con CSS para que funcione dentro del README. Tarjeta oscura propia: se ve igual
// en tema claro y oscuro. Sin dependencias.
//
//   npm run diagram
//
// Después, copiar en assets.json el sha256 que imprime.
import { mkdirSync, writeFileSync } from 'node:fs'
import { hash } from './reglas.mjs'

const ANCHO = 720, ALTO = 868, CICLO = 15
// Dos colores: azul para el recorrido y ámbar para los controles que frenan.
const azul = '#4f93e6', claro = '#6aaaf5', ambar = '#e0a82e'
const fondo = '#0b111c', panel = '#121b2a', borde = '#2b4566'
const texto = '#e6edf6', tenue = '#95a5bb'

// La misma que el alt de docs/how-a-render-works.md.
const descripcion = 'The demo uses escenas.json and the word timings of palabras.json. Both outputs are checked before ' +
  'rendering. For each one, horizontal 16:9 first and then vertical 9:16, the audio is mixed ' +
  'at the project\'s volume, the frames are drawn, encoded, and the mp4 is verified. Only if both pass are both ' +
  'approved. A single aprobado.json names, for each output, the run in corridas/{id}/salida.mp4. ' +
  'If a check fails, nothing is published and the previous runs are kept.'

const redondo = n => +n.toFixed(2)
const t = (x, y, clase, contenido) => `<text x="${x}" y="${y}" class="${clase}">${contenido}</text>`
const caja = (x, y, w, h, clase, rx = 10) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" class="${clase}"/>`
const icono = (nombre, x, y, clase = 'i') =>
  `<use href="#${nombre}" x="${x}" y="${y}" width="24" height="24" class="${clase}"/>`

const ICONOS = {
  archivo: '<path d="M6 2h9l5 5v15H6zM15 2v5h5M9 12h8M9 16h8"/>',
  lista: '<path d="M3 6l2 2 3-4M3 17l2 2 3-4M11 6h10M11 17h10"/>',
  onda: '<path d="M3 10v4M7 6v12M11 3v18M15 8v8M19 5v14M22 10v4"/>',
  cuadros: '<rect x="3" y="7" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/>',
  lupa: '<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M7 10l2 2 4-4"/>'
}

// Cuándo se enciende cada paso, en segundos. El orden es el de src/trabajo.mjs:
// se chequean todas, se prepara cada salida por turno y al final se aprueba el lote.
const PASOS = { proyecto: 0.3, chequeos: 1.6, h: [3, 4.2, 5.4, 12], v: [8.4, 9.6, 10.8, 12] }
const APAGADO = CICLO - 0.7

const estilos = []
const pct = s => redondo(s / CICLO * 100) + '%'
function clave(nombre, cuadros) {
  estilos.push(`@keyframes ${nombre}{${cuadros.map(([s, css]) => `${pct(s)}{${css}}`).join('')}}`,
    `.${nombre}{animation:${nombre} ${CICLO}s linear infinite}`)
  return nombre
}
// La tarjeta queda siempre visible; al llegar el turno se enciende su borde.
let luces = 0
function paso(x, y, w, h, cuando, frena = false) {
  const nombre = clave('l' + luces++, [[0, 'opacity:0'], [cuando, 'opacity:0'],
    [cuando + 0.25, 'opacity:1'], [APAGADO, 'opacity:1'], [APAGADO + 0.4, 'opacity:0'], [CICLO, 'opacity:0']])
  return caja(x, y, w, h, frena ? 'freno' : 'caja') +
    `<g class="${nombre}" opacity="0">${caja(x, y, w, h, frena ? 'freno-on' : 'on')}</g>`
}

const lineas = [], puntos = []
let tramos = 0
function linea(vertices, { flecha = true, clase = 'e' } = {}) {
  const d = vertices.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('')
  lineas.push(`<path d="${d}" class="${clase}"/>`)
  if (!flecha) return
  const [[ax, ay], [bx, by]] = vertices.slice(-2)
  const angulo = Math.round(Math.atan2(by - ay, bx - ax) * 180 / Math.PI)
  lineas.push(`<path d="M0 0-8-4.5-8 4.5Z" class="${clase === 'e' ? 'a' : 'af'}" ` +
    `transform="translate(${bx} ${by})rotate(${angulo})"/>`)
}
// El punto recorre los vértices y termina justo cuando se enciende el destino.
function punto(vertices, llegada, dura = 0.7) {
  const largos = vertices.slice(1).map(([x, y], i) => Math.hypot(x - vertices[i][0], y - vertices[i][1]))
  const total = largos.reduce((a, b) => a + b, 0), salida = llegada - dura
  let recorrido = 0
  const paradas = vertices.map(([x, y], i) => {
    if (i) recorrido += largos[i - 1]
    return [redondo(salida + dura * recorrido / total), `transform:translate(${x}px,${y}px)`]
  })
  const oculto = `opacity:0;transform:translate(${vertices[0][0]}px,${vertices[0][1]}px)`
  const nombre = clave('p' + tramos++, [[0, oculto], [redondo(salida - 0.01), oculto],
    ...paradas.map(([s, css]) => [s, 'opacity:1;' + css]),
    [redondo(llegada + 0.1), `opacity:0;${paradas.at(-1)[1]}`], [CICLO, oculto]])
  puntos.push(`<g class="${nombre}" opacity="0"><circle r="8" fill="${claro}" opacity=".25"/>` +
    `<circle r="4" fill="${claro}"/></g>`)
}

const nodos = []

// Un solo archivo.
nodos.push(paso(190, 62, 340, 92, PASOS.proyecto), icono('archivo', 210, 78),
  t(360, 96, 't', 'escenas.json'),
  t(360, 119, 's', 'one file: script and outputs'),
  t(360, 141, 'm', '+ palabras.json (timings)'))

// Chequeos, antes del primer render.
linea([[360, 154], [360, 184]])
punto([[360, 154], [360, 184]], PASOS.chequeos)
nodos.push(paso(150, 184, 420, 92, PASOS.chequeos, true), icono('lista', 170, 200, 'i ia'),
  t(360, 213, 't', 'Checks before rendering'),
  t(360, 237, 's', 'data · voice · text in the safe area'),
  t(360, 261, 's ambar', 'if anything fails, nothing is rendered'))

// Dos salidas. Los carriles se recorren uno después del otro.
const CARRILES = [
  { x: 24, turno: PASOS.h, titulo: 'Horizontal · 16:9', marco: [64, 36], orden: 'first' },
  { x: 464, turno: PASOS.v, titulo: 'Vertical · 9:16', marco: [28, 50], orden: 'then' }
]
for (const { x, turno, titulo, marco: [mw, mh], orden } of CARRILES) {
  const cx = x + 116
  const bajada = [[360, 276], [360, 302], [cx, 302], [cx, 362]]
  linea(bajada)
  punto(bajada, turno[0], 1)
  nodos.push(caja(cx - 90, 314, 180, 30, 'chip', 15), t(cx, 334, 'g', titulo))

  nodos.push(paso(x, 362, 232, 96, turno[0]), icono('onda', cx - 12, 374),
    t(cx, 421, 't', 'Audio mix'), t(cx, 443, 's', 'volume of the project'))

  linea([[cx, 458], [cx, 484]])
  punto([[cx, 458], [cx, 484]], turno[1])
  nodos.push(paso(x, 484, 232, 96, turno[1]), icono('cuadros', cx - 12, 496),
    t(cx, 543, 't', 'Drawing and encoding'), t(cx, 565, 's', 'frame by frame, to mp4'))

  linea([[cx, 580], [cx, 606]])
  punto([[cx, 580], [cx, 606]], turno[2])
  nodos.push(paso(x, 606, 232, 112, turno[2], true), icono('lupa', cx - 12, 618, 'i ia'),
    t(cx, 665, 't', 'Check of the mp4'),
    t(cx, 687, 's', 'tracks, loudness,'), t(cx, 705, 's', 'picture and sound'))

  linea([[cx, 718], [cx, 750]])
  punto([[cx, 718], [cx, 750]], turno[3])
  // El marco tiene la proporción real del formato.
  nodos.push(paso(x, 750, 232, 96, turno[3]),
    caja(x + 46 - mw / 2, 798 - mh / 2, mw, mh, 'marco', 3),
    `<path d="M${x + 42} 792l10 6-10 6z" class="a"/>`,
    t(x + 154, 784, 't', 'Final video'), t(x + 154, 807, 's', 'corridas/{id}/'),
    t(x + 154, 827, 'm', 'salida.mp4'))
  nodos.push(t(cx + 12, 738, 'n l', 'both pass'))
  // Orden real de las salidas, en el hueco del medio.
  nodos.push(t(cx, 294, 'n', orden))
}

// Lo que pasa cuando la verificación falla.
linea([[256, 662], [280, 662]], { clase: 'f' })
linea([[464, 662], [440, 662]], { clase: 'f' })
nodos.push(caja(280, 606, 160, 112, 'falla'),
  `<path d="M352 620l16 16M368 620l-16 16" class="i ia"/>`,
  t(360, 665, 't ambar', 'If it fails'), t(360, 687, 's', 'nothing is published'),
  t(360, 705, 's', 'previous runs stay'))
nodos.push(t(360, 400, 's', 'One output'), t(360, 420, 's', 'at a time'))

const css = [
  `text{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;` +
    `fill:${texto};text-anchor:middle}`,
  `.h{font-size:22px;font-weight:700}.t{font-size:17px;font-weight:600}.s{font-size:14px;fill:${tenue}}`,
  `.m{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px;fill:${claro}}`,
  `.g{font-size:15px;font-weight:600;fill:${claro}}.n{font-size:13px;fill:${tenue}}.l{text-anchor:start}`,
  `.ambar{fill:${ambar}}`,
  `.caja{fill:${panel};stroke:${borde};stroke-width:1.2}.on{fill:none;stroke:${claro};stroke-width:1.8}`,
  `.freno{fill:${panel};stroke:${ambar};stroke-opacity:.45;stroke-width:1.2}`,
  `.freno-on{fill:none;stroke:${ambar};stroke-width:2}`,
  `.falla{fill:#2a2110;stroke:${ambar};stroke-width:1.4;stroke-dasharray:6 4}`,
  `.chip{fill:${fondo};stroke:${borde};stroke-width:1.2}.marco{fill:none;stroke:${claro};stroke-width:1.6}`,
  `.i{fill:none;stroke:${claro};stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}.ia{stroke:${ambar}}`,
  `.e,.f{fill:none;stroke:${azul};stroke-width:1.3;stroke-dasharray:5 5;animation:paso 1s linear infinite}`,
  `.f{stroke:${ambar}}.a{fill:${azul}}.af{fill:${ambar}}`,
  '@keyframes paso{to{stroke-dashoffset:-10}}'
].join('')

const svg = [
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ANCHO} ${ALTO}" width="${ANCHO}" ` +
    `height="${ALTO}" role="img" aria-label="${descripcion}">`,
  '<title>From project to video</title>',
  `<style>${css}${estilos.join('')}</style>`,
  `<defs>${Object.entries(ICONOS).map(([id, d]) => `<symbol id="${id}" viewBox="0 0 24 24">${d}</symbol>`).join('')}</defs>`,
  `<rect width="${ANCHO}" height="${ALTO}" rx="12" fill="${fondo}"/>`,
  t(360, 38, 'h', 'From project to video'),
  ...lineas, ...nodos, ...puntos,
  '</svg>',
  ''
].join('\n')

mkdirSync('assets/diagrams', { recursive: true })
writeFileSync('assets/diagrams/how-it-works.svg', svg)
console.log('assets/diagrams/how-it-works.svg', Buffer.byteLength(svg), 'bytes')
console.log('sha256', hash(svg))
