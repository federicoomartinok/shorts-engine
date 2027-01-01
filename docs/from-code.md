# Using the engine from code

The same package has an API. You can run this module from any directory.

Not released yet (0.4.0 does not have it): an entry with [English names](english-names.md#from-a-program), `shorts-engine/api`. This one does not change.

```js
import { chequear, renderizar, entorno, VERSION } from 'shorts-engine'
import escenas from './escenas.json' with { type: 'json' }
const grabacion = './voz.wav'

await entorno({})
const lineas = await chequear(escenas, { grabacion })
const { version, salidas } = await renderizar(escenas, {
  grabacion, trabajo: 'build/my-project',
  alAvanzar: evento => console.log(evento),
  alAvisar: ({codigo, ingles}) => console.warn(codigo, ingles)
})
```

`chequear` draws in memory and returns one timeline per output without writing files. It runs FFmpeg only when you supply recordings. `renderizar` repeats these checks, checks the tools and returns `version` (equal to `VERSION`) and one `{ id, mp4, sha256, informe }` per approved output. The hash covers the MP4. Relative output paths start at the caller's working directory. The approval record is `trabajo/aprobado.json`.

Each timeline returned by `chequear` has `composicion`, and so does each `informe` of `renderizar`. It says where everything ended up, so you can measure a layout without looking at the video:

- `version` (1), `cuadro` (`ancho`, `alto`, `fps`, `cuadros`), `zona` (the safe area: `x0`, `y0`, `x1`, `y1`) and `colores` (`texto`, `resaltado`, `contorno`).
- `escenas[]`: `id`, `desde`, `hasta`, `textos[]` and `imagenes[]`. Times are frames of the whole video; `hasta` is the first frame where the item is gone.
- Each text: `id`, `clase` (`titulo`, `numero`, `etiqueta`, `detalle`, `subtitulo`, `credito`, `marcador`, `sello` or `texto`), `bloque` (`principal` for the scene's own block, otherwise the class), `texto` (lines joined by a line break), `desde`, `hasta`, `quieto` (the first frame after its entrance), `letra` (font size in px), `renglones` (number of lines), `contorno` (outline in px) and `caja` (`x`, `y`, `ancho`, `alto`: whole pixels, at rest, with the outline).
- Each image or clip: `fuente`, `tipo` (`imagen` or `clip`), `modo`, `desde`, `hasta`, `velocidad` (clips only), `relleno` (`true` when it does not cover the frame and the blurred copy shows) and `caja`, the part of the frame it covers.
- `avisos[]`: the warnings of this output, each with `codigo`, `mensaje`, `ingles` and, when it belongs to one, `escena`.
- Only in `informe`: `etapas[]`, with `nombre` (`chequeo`, `render`, `verificacion`) and `ms`.

`composicion` is not written to `linea.json` and is left out when you serialize the timeline with `JSON.stringify`.

An error while reading a clip (`PROCESO_FALLIDO`, `PLAZO_VENCIDO` or `PROGRAMA_AUSENTE`) names the `clip` and the `escena`.

Pass `grabacion` for one file or `voces` for separate files. Never pass both. `voces` is an object from take name to file path, such as `{ shape: 'my-video/voz/shape.wav' }`; then `palabras` is optional, but without it the caption highlight is approximate, so pass the word times if your voice tool gives them. The API never reads folders by itself.

Both calls copy `escenas`, `palabras` and `voces` before validating them. You can edit either as soon as the call returns a promise. Use plain JSON data. A function in either input causes an `ENTRADA_NO_COPIABLE` error with an English explanation in `ingles`.

Engine failures in `chequear`, `renderizar` and `entorno` reject with an Error. Cancellation uses `CANCELADO` and `AbortError`. Unexpected failures use `INESPERADO`. Both expose `cause`. Callback exceptions pass through unchanged except during cleanup. Keep process diagnostics (`detalle`) for troubleshooting. Use [the stable codes](../ERRORS.md) in `codigo` and show `ingles` to the reader. The original `message` stays intact. For multiple problems, inspect `errores` in order. Each entry includes `codigo`, `mensaje`, `ingles` and relevant fields. All warnings reach `alAvisar` as one object with `codigo`, `mensaje` and `ingles`. Timeline warnings in `linea.avisos` remain strings.

Both calls take `palabras`, `grabacion` or `voces`, optional `modulos`, an AbortSignal in `signal` and optional callbacks. Progress includes `etapa` and, where applicable, an output `id` or child `pid`. Rendering requires `trabajo` and defaults to a lock at `trabajo/render.lock`. Use `candado` to share a lock across projects. Pass executable names or paths as `ffmpeg` and `ffprobe` to `entorno`, `renderizar` or (FFmpeg only) `chequear`, and set `plazo` in milliseconds to override the 30 s inactivity timeout. The timeout stops when the child closes, even if the engine is still waiting for `alAvanzar`. Of the library and its entry points, only the demo and the command read the `MOTOR_*` settings.
