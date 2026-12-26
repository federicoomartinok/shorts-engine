# Using the engine from code

The same package has an API. You can run this module from any directory.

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

Pass `grabacion` for one file or `voces` for separate files. Never pass both. `voces` is an object from take name to file path, such as `{ shape: 'my-video/voz/shape.wav' }`; then `palabras` is optional, but without it the caption highlight is approximate, so pass the word times if your voice tool gives them. The API never reads folders by itself.

Both calls copy `escenas`, `palabras` and `voces` before validating them. You can edit either as soon as the call returns a promise. Use plain JSON data. A function in either input causes an `ENTRADA_NO_COPIABLE` error with an English explanation in `ingles`.

Engine failures in `chequear`, `renderizar` and `entorno` reject with an Error. Cancellation uses `CANCELADO` and `AbortError`. Unexpected failures use `INESPERADO`. Both expose `cause`. Callback exceptions pass through unchanged except during cleanup. Keep process diagnostics (`detalle`) for troubleshooting. Use [the stable codes](../ERRORS.md) in `codigo` and show `ingles` to the reader. The original `message` stays intact. For multiple problems, inspect `errores` in order. Each entry includes `codigo`, `mensaje`, `ingles` and relevant fields. All warnings reach `alAvisar` as one object with `codigo`, `mensaje` and `ingles`. Timeline warnings in `linea.avisos` remain strings.

Both calls take `palabras`, `grabacion` or `voces`, optional `modulos`, an AbortSignal in `signal` and optional callbacks. Progress includes `etapa` and, where applicable, an output `id` or child `pid`. Rendering requires `trabajo` and defaults to a lock at `trabajo/render.lock`. Use `candado` to share a lock across projects. Pass executable names or paths as `ffmpeg` and `ffprobe` to `entorno`, `renderizar` or (FFmpeg only) `chequear`, and set `plazo` in milliseconds to override the 30 s inactivity timeout. The timeout stops when the child closes, even if the engine is still waiting for `alAvanzar`. Of the library and its entry points, only the demo and the command read the `MOTOR_*` settings.
