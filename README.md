# shorts-engine

A programmatic video render engine for Shorts and long videos: one script, rendered as 16:9 and 9:16, checked before anything is published.

[![CI](../../actions/workflows/ci.yml/badge.svg?branch=main)](../../actions/workflows/ci.yml?query=branch%3Amain)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

- **What it does:** reads a script (`escenas.json`) and your voice recordings (or the timing of each spoken word, `palabras.json`), and renders one MP4 per output, for example horizontal 1920×1080 and vertical 1080×1920. It was built for long videos, so it is not only for Shorts.
- **Who it is for:** programs and people that need a repeatable video render. It is meant to be used by [ShortForge](https://github.com/federicoomartinok/shortforge) later on; ShortForge does not depend on it yet.
- **Checked, not trusted:** each candidate video is decoded and compared with what the engine composed. Nothing is published unless every output passes.
- **Tested on:** Windows x64 and Linux x64. No graphics card is needed. Encoding is done in software (`libx264`).

> **Early:** to make a video with your own voice, see [Your own project](#your-own-project). Without recordings, the sound is test tones made from the word timings.

<img src="assets/diagramas/recorrido.svg" alt="The demo uses escenas.json and the word timings of palabras.json. Both outputs are checked before rendering. For each one, horizontal 16:9 first and then vertical 9:16, the audio is mixed at the project's volume, the frames are drawn, encoded, and the mp4 is verified. Only if both pass are both approved. A single aprobado.json names, for each output, the run in corridas/{id}/salida.mp4. If a check fails, nothing is published and the previous runs are kept." width="720">

Words in the picture: **escenas.json** is the script, **palabras.json** holds the word timings, and **aprobado.json** is the single file that says which render is the approved one. The labels inside the diagram are in Spanish.

## See it in action

The bundled demo is two cards (`ejemplos/demo/`) rendered in both formats: 12 s, 1080p, 30 fps.

![Second card of the demo](tests/oro/win32-x64/330.png)

## Making a video with someone

- Ask in one message for any missing details about the idea, audience, tone, duration and platforms.
- Show the script in chat and wait for approval before asking for a recording. Cite sources for factual claims.
- For each scene, ask for a photo or drawing, or offer to draw it in code.
- Ask where their images are and copy them into `imagenes/`. Before downloading an image, ask permission with its name, source, license and size.
- Ask where they left the audio, under any name. Copy WAV, M4A or MP3 into the project as `voz` with the same extension. Convert other formats to `voz.wav` with FFmpeg. Always keep the original and handle all commands yourself.
- Explain errors in their language and give the phrase number.
- Inspect video frames before delivery. Check that cards move on in time and viewers can see what the voice points out.
- Deliver both formats unless they request one. Report the actual duration, usually shorter than requested because the engine trims pauses.
- For the full workflow, use [ShortForge](https://github.com/federicoomartinok/shortforge).

## Quick start

Needs [Node.js](https://nodejs.org) 22+, plus FFmpeg with `libx264` and FFprobe, on your `PATH` or named in `MOTOR_FFMPEG` and `MOTOR_FFPROBE`. It is tested with FFmpeg 9.1 on Windows x64 and Linux x64 (CI runs both). The audio is AAC at 192 kbit/s in ABR mode (`-aac_rc abr`). In FFmpeg 9.1 the default mode can hang after digital silence in mono audio, and the fast coder clips loud low voices; ABR did neither in our measurements. If your FFmpeg does not list `aac_rc`, the engine uses its normal AAC coder; those versions were not measured, and the verification and the timeout still apply. The engine does not ship or install FFmpeg.

```sh
git clone https://github.com/federicoomartinok/shorts-engine
cd shorts-engine
npm ci
npm test
npm run demo
```

| Script | What it does |
|---|---|
| `npm run demo` | renders and verifies the demo, then prints the approved MP4 paths |
| `npm test` | runs the whole test suite (one file at a time) |
| `npm run check` | repository rules: privacy, file sizes, licenses, asset hashes, commit messages |
| `npm run diagrama` | rebuilds the diagram above from `scripts/diagrama.mjs` |

During the initial checks, Ctrl+C stops the demo immediately, before it holds a lock. After the checks, the demo cancels work, releases its lock and exits with code 130. CI sends SIGINT on Linux. On Windows, Node cannot send a console Ctrl+C with `process.kill`, so the test emits the SIGINT event in the demo process.

Each process has an inactivity timeout of 30 s; change it in milliseconds with `MOTOR_PLAZO_MS`. The render runs at low priority and needs about 1 GB of free memory. If the demo or the `shorts-engine` command stops, the exit code says why: `2` for a missing FFmpeg or encoder (`ENTORNO`, `CODIFICADOR`), `3` for a PC problem such as low memory, `130` for cancellation, `1` for anything else.

## How a render works

1. The script and timings are validated, and every output is compiled to a timeline before any frame is drawn.
2. Outputs are rendered one at a time, each in its own folder. Audio is mixed to the project's volume.
3. Each candidate MP4 is decoded and verified against references from the same run: frames, audio, sync marks, format and loudness. Details and measured limits are in [VERIFICACION.md](VERIFICACION.md).
4. Only when all outputs pass, `aprobado.json` is replaced in one step. If anything fails, it keeps naming the previous runs.

**Where the video ends up.** After `npm run demo`, read `build/demo/aprobado.json`. Its list `salidas` has, for each output, an `id` and a `corrida` (run). The video is `build/demo/<id>/corridas/<corrida>/salida.mp4`, next to `linea.json` (the timeline), `firmas.bin` (reference signatures) and `mezcla.wav` (the audio mix). `sha256` is the fingerprint of those four files. Only runs not named by `aprobado.json` are deleted, and none if it cannot be read. To keep an older version, copy it before rendering again.

## Configuration (`escenas.json`)

The script requires `version` (always `1`), `fps`, `salidas` (outputs), `total` and `escenas` (scenes); `audio` is optional. `total` is the number of `CIERTO` or `FALSO` verdicts in the script (`?` does not count). See [`ejemplos/demo/escenas.json`](ejemplos/demo/escenas.json) for a working one.

- `fps`: 24, 25, 30, 50 or 60.
- `audio.lufs`: target loudness, from -24 to -12 LUFS (default -14).
  The engine measures the normalized mix and leaves it untouched within 0.3 LU of the target.
  For larger differences it tries up to three gain adjustments with peak limiting.
  A mix still more than 1 LU off target stops the render before encoding.
  The encoded audio must still pass the final loudness and true peak checks.
- `salidas[]`: `id`, `formato` (`horizontal` or `vertical`) and `zonas`, the margins in pixels (`arriba`, `derecha`, `abajo`, `izquierda`) that the app's buttons cover. The text stays inside the safe area; without `zonas` you get `ZONA_FALTA`.
- `escenas[]`: `id`, `anim` (`tarjeta` or `imagen`), `parametros` (for `tarjeta`: `rotulo`, the label, and `texto`), `voz`, and optionally `ventana` (fixed length in samples), `recortarVoz`, `subtitulos` and `veredicto`.
- `voz`: the takes of the scene, such as `"voz": [{"toma":"a","frase":"uno","pausa":8000},{"toma":"b","frase":"dos"}]`. Each take starts after the last word before it plus its `pausa`, in samples at 48 kHz. Take names use lowercase `a`–`z`, digits and hyphens. A silent scene is `"voz": []` with `ventana` and no subtitles.

**Animations and parameters.** Each scene picks its animation with `anim` and passes it `parametros`:

```json
{ "id": "respuesta", "anim": "tarjeta", "voz": [], "ventana": 48000,
  "parametros": { "rotulo": "02   /   RESPUESTA", "texto": "Cuatro iguales." } }
```

For a still image, put a photo or drawing you own or have permission to use in `imagenes/` beside `escenas.json`. Use .png, .jpg, .jpeg or .webp (any extension case). Give `imagen` the filename without its extension. With the API, pass `imagenes: {pulpo: "art/pulpo.png"}` in the options to `chequear` or `renderizar`.

```json
{ "id": "uno", "anim": "imagen", "voz": [], "ventana": 48000,
  "parametros": { "imagen": "pulpo", "titulo": "Tres corazones", "lugar": "arriba", "placa": true } }
```

The whole image stays centered. A blurred copy fills any gaps. Aim for 1080 × 1920 or larger in vertical and 1920 × 1080 or larger in horizontal. The title is optional. Place it at the top (`arriba`, default), middle (`centro`) or bottom (`abajo`). Set `placa` to `false` to remove the dark backing behind the title, score and subtitles.

`src/modulos.mjs` exports the registry. A module is `{nombre, version, esquema, ejemplo, componer: {horizontal, vertical}, dibujar}`: to add one, create its file and add one line there. The JSON never loads code. The `esquema` (JSON Schema) needs `additionalProperties: false` at the root, and a field that is a point in time is marked with `ancla: true`, only inside `properties` and `items`. The module receives the absolute frame, already resolved; `linea.json` keeps those parameters and the module `version`.

Among the marked fields of one object, `en` is an instant inside the scene, `desde` and `hasta` bound an action, and `sale` is the frame from which it is no longer shown (the end of the scene if missing). After the action ends at `hasta`, what was drawn stays on screen until `sale`. Times out of order give `TIEMPOS_DESORDENADOS`.

With the demo margins and font, repeating "Una casa azul" without a score gives these approximate character counts, including spaces. Width depends on the letters.

- Horizontal: about 58 in `parametros.texto` (up to two lines) and 111 in `parametros.rotulo`.
- Vertical: about 58 in `parametros.texto` and 50 in `parametros.rotulo`.

The score appears from the start if any verdict awards a point.

Both `tarjeta` and `imagen` draw subtitles, score and stamp. A module without `dibujaCapas` rejects `veredicto` and `subtitulos` (`CAPA_SIN_DIBUJO`) and gets no automatic subtitles.

**Anchors.** An anchor is a number (seconds from the start of the scene), a word such as `@cierto`, `fin` or `fin-0.5`. `veredicto.en`, which says when the verdict appears, and the marked parameters take one. `@cierto` is the first time that word is said, `@cierto$` the last, `@cierto#2` the second. `@cierto#2+0.3` adds 0.3 s. Words with digits or signs go in single quotes: `@'C++'#2+0.3`, `@'C#'$`, `@'-2'`. To search one take: `@voz-32:cierto`. Matching ignores case, NFC/NFD form and punctuation at the edges, so `¿Cierto?` matches `cierto`.

**Subtitles.** `"subtitulos": {"palabras": 3, "enfasis": ["cuadrado"]}` groups up to three words and breaks at a pause (`pausa`, default 19 200 samples = 0.4 s). Automatic grouping favors breaks after punctuation and avoids ending blocks on words of up to three letters. Longer first blocks win ties. `renglones` sets one to four lines (default two). For hand-set timing use `"subtitulos": {"bloques": [{"texto": "Un cuadrado", "inicio": 40000, "fin": 120000}]}`, with times in samples from the start of the scene. The text must match the spoken words, in order. A block far from its voice shows `BLOQUE_LEJOS_DE_LA_VOZ` in the console and in `linea.avisos`.

### Your own project

A project is one folder with a script and your recordings. You do not need to write any code. Use your own voice, or one you have permission to use.

The package is private and has not been published. Run `npm pack --ignore-scripts` in the repository, then install the resulting tarball in your own folder with `npm install --ignore-scripts /path/to/shorts-engine-0.1.0.tgz`. That installs the `shorts-engine` command.

`my-video/escenas.json`:

```json
{
  "version": 1,
  "fps": 30,
  "total": 0,
  "salidas": [
    {"id": "horizontal", "formato": "horizontal", "zonas": [
      {"nombre": "general", "arriba": 54, "derecha": 96, "abajo": 54, "izquierda": 96}
    ]},
    {"id": "vertical", "formato": "vertical", "zonas": [
      {"nombre": "general", "arriba": 200, "derecha": 140, "abajo": 400, "izquierda": 60}
    ]}
  ],
  "escenas": [
    {"id": "intro", "anim": "tarjeta",
      "parametros": {"rotulo": "01", "texto": "A square"},
      "voz": [{"toma": "shape", "frase": "A square"}]}
  ]
}
```

**Record the whole script once.** Say "A square" for this example. For a longer script, read each `frase` in order. If you reuse a take name in another scene, say it only the first time. Pause for one second between phrases. For more than 10 phrases, pause for a second and a half instead. Avoid long pauses inside a phrase. If you make a mistake, cut out the extra speech or switch to separate files so you can record just that phrase again.

Save **one** file named `voz.wav`, `voz.m4a` or `voz.mp3` next to `escenas.json`. Remove any old `voz/` folder and `palabras.json` from the project first. A phone or computer recorder works. Choose a quiet place without music. The engine converts your audio to mono at 48 kHz.

**Or record one file per take.** Move the full recording out of the project. Create `my-video/voz/` and save each phrase under its `toma` name, for example `my-video/voz/shape.wav`. You can also use `.m4a` or `.mp3`. Start and stop close to your words.

**Optional word times.** The engine estimates them for you. Only if you use separate files or want to try the engine without recording, you can add `my-video/palabras.json`:

```json
{
  "shape": [
    {"palabra": "A", "inicio": 24000, "fin": 36000},
    {"palabra": "square", "inicio": 43200, "fin": 72000}
  ]
}
```

Create `my-video` inside the folder where you installed the package, and run these commands from that folder. Outside it, `npx` would look for `shorts-engine` in the public npm registry, where this package is not published, and could offer someone else's. `--no-install` keeps it from installing anything.

```sh
npx --no-install shorts-engine check my-video
npx --no-install shorts-engine render my-video
```

**How the cuts work.** The engine listens for pauses and compares speech rates. It cannot recognize words. If you swap two phrases of similar length, it will miss the swap. If a cut is unclear, check the phrase and time in the error message or use separate files. Each take starts up to 0.2 seconds before speech in a full recording, or at the start of a separate file. It ends at the last word. Use `pausa` to set the gap in the video. The long recording pauses are removed.

We tested 167 recordings of 5 to 9 phrases made with synthetic voices. With pauses of about 1 second (0.8 to 1.2 seconds), the engine split 165 and rejected 2. With pauses of about 1.5 seconds, it split all 167. None of the correctly recorded scripts had a wrong cut. Pauses of 0.6 seconds usually led to rejection.

For more than 10 phrases, pause for 1.5 seconds. With 40 phrases, the engine split 19 of 24 recordings with 1-second pauses and all 24 with 1.5-second pauses.

**Check the captions before you publish.** In 167 recordings, two phrases were spoken without a pause between them. Six passed with wrong cuts because another phrase already had a long pause in the middle. We have no measurements for human voices.

A scene without `ventana` lasts as long as its takes and pauses. With `ventana`, the takes must fit. Use `recortarVoz` to trim on purpose. The engine never edits your files. Without recordings, you need `palabras.json` and the sound is test tones.

**Estimated times are approximate.** The engine finds the pauses, shares the spoken time by the letters of each word and gives each punctuation mark of the `frase` the closest pause, so punctuate as you speak. Measured on 1163 synthetic narrations of one sentence with known times, the typical error was 0.10 s, 90 % were below 0.27 s and 2.3 % were above 0.5 s. With one recording for the whole script, the median word timing error was 0.10 s, 90% of errors were below 0.27 s and 2.4% were above 0.5 s. With separate files, you can override estimates per take in `palabras.json`. Delete or correct any entry that cuts off speech or goes past the file.

`palabras.json` maps a take name to its words, in order and without overlap. `inicio` and `fin` are whole numbers of samples at 48 kHz, counted from the start of the take, and the words joined must match the `frase` of that take.

**Warnings.** `RITMO_DUDOSO` means the `frase` has fewer than 4 or more than 28 letters per second of speech, so the file may hold something else. `GRABACION_SIN_USO` names a file in `voz` that no take uses.

`check` reads the project and reports every problem it finds. It writes nothing. With recordings it decodes them, so it needs FFmpeg; without them it starts no other program. `render` checks, renders and leaves everything in `my-video/build`, or in the folder given with `--out`. It prints one line per video, with its id and the path of the MP4. Progress, warnings and errors go to stderr. Each error is one line with its [code](ERRORS.md). The exit codes and the `MOTOR_FFMPEG`, `MOTOR_FFPROBE` and `MOTOR_PLAZO_MS` variables are those of the demo (see [Quick start](#quick-start)). Ctrl+C cancels and releases the lock. Run `npx --no-install shorts-engine --help` for the usage.

### From code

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

Pass `grabacion` for one file or `voces` for separate files. Never pass both. `voces` is an object from take name to file path, such as `{ shape: 'my-video/voz/shape.wav' }`; then `palabras` is optional. The API never reads folders by itself.

Both calls copy `escenas`, `palabras` and `voces` before validating them. You can edit either as soon as the call returns a promise. Use plain JSON data. A function in either input causes an `ENTRADA_NO_COPIABLE` error with an English explanation in `ingles`.

Engine failures in `chequear`, `renderizar` and `entorno` reject with an Error. Cancellation uses `CANCELADO` and `AbortError`. Unexpected failures use `INESPERADO`. Both expose `cause`. Callback exceptions pass through unchanged except during cleanup. Keep process diagnostics (`detalle`) for troubleshooting. Use [the stable codes](ERRORS.md) in `codigo` and show `ingles` to the reader. The original `message` stays intact. For multiple problems, inspect `errores` in order. Each entry includes `codigo`, `mensaje`, `ingles` and relevant fields. All warnings reach `alAvisar` as one object with `codigo`, `mensaje` and `ingles`. Timeline warnings in `linea.avisos` remain strings.

Both calls take `palabras`, `grabacion` or `voces`, optional `modulos`, an AbortSignal in `signal` and optional callbacks. Progress includes `etapa` and, where applicable, an output `id` or child `pid`. Rendering requires `trabajo` and defaults to a lock at `trabajo/render.lock`. Use `candado` to share a lock across projects. Pass executable names or paths as `ffmpeg` and `ffprobe` to `entorno`, `renderizar` or (FFmpeg only) `chequear`, and set `plazo` in milliseconds to override the 30 s inactivity timeout. The timeout stops when the child closes, even if the engine is still waiting for `alAvanzar`. Of the library and its entry points, only the demo and the command read the `MOTOR_*` settings.

## What is checked before a render

- **The script:** schema, repeated ids, words that do not match their `frase`, a voice that does not fit the scene (`VOZ_NO_ENTRA`), a scene without voice and without `ventana` (`VENTANA_FALTA`), and a repeated take (`TOMA_REPETIDA`).
- **The font:** every character of every text must exist in the bundled font, or you get `GLIFO_FALTA`.
- **The drawing:** all text goes through one function. The engine checks that what is drawn is what the script declares, at the same scale on both axes, and that each text is visible in the composed image (`TEXTO_NO_SE_VE`). It samples visibility after entry, at 25 %, 50 % and 75 %, on the last visible frame and when other layers change. A change between samples can go unnoticed.
- **Modules are trusted code.** The check intercepts text calls, even on another canvas. If a module pastes already-drawn text as an image from a canvas outside that control, the engine does not detect it.

## Compatibility

| System | Status |
|---|---|
| Windows x64 | tested in CI, FFmpeg 9.1 |
| Linux x64 | tested in CI, FFmpeg 9.1 |
| Graphics card | not needed: software encoding with `libx264` |

Node 22 or newer; CI uses 26. The engine is tested with FFmpeg and FFprobe 9.1. For other or unreadable versions, `entorno` and `renderizar` send `VERSION_NO_PROBADA` to `alAvisar` and continue.

## How changes are made

A change is prepared on a **branch** and proposed as a **pull request**. **CI** runs the tests on Linux and Windows, compares the two results, and runs `npm run check`. After review, it is merged into `main`. Run `npm run check`, `npm test` and `npm run demo` before sending a change, and explain any update to the visual references in `tests/oro/`. See [CONTRIBUTING.md](CONTRIBUTING.md). If you change the diagram, run `npm run diagrama` and copy the `sha256` it prints into `assets.json`.

## Learn more

- [VERIFICACION.md](VERIFICACION.md): what is compared before publishing, and the measured limits.
- [CONTRIBUTING.md](CONTRIBUTING.md): how to contribute.
- [CHANGELOG.md](CHANGELOG.md): what changed.
- [SECURITY.md](SECURITY.md): reporting a problem.
- [License](LICENSE), [third-party notices](THIRD_PARTY_NOTICES.md).
