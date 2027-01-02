# A project with English names

**Not released yet: version 0.4.0 does not have this.** To try it now, [run from a clone](install-and-run.md#run-from-a-clone) and use the commands below in the folder of the clone.

The files and the script of a project can have English names. The video is the same. **If you already have a project, you do not have to change anything:** a project with `escenas.json` works as before.

You need [Node.js](https://nodejs.org) 22+ and [FFmpeg with libx264](install-and-run.md#get-ffmpeg). `check` can pass without FFmpeg, but `render` needs it.

## Start from an example

**Not released yet.** `init` writes a short example project, ready to check and render, in a new or empty folder:

```sh
npx --no-install shorts-engine init my-video
```

It says what to run next, and `my-video/README.txt` says how to add your voice.

## Make one

Create a folder named `first-video` with these two files. You can copy them as they are.

`first-video/script.json`:

```json
{
  "version": 1,
  "fps": 30,
  "language": "en",
  "total": 0,
  "outputs": [
    {"id": "wide", "format": "horizontal", "margins": [
      {"name": "all", "top": 54, "right": 96, "bottom": 54, "left": 96}
    ]},
    {"id": "tall", "format": "vertical", "margins": [
      {"name": "all", "top": 200, "right": 140, "bottom": 400, "left": 60}
    ]}
  ],
  "scenes": [
    {"id": "intro", "anim": "card",
      "params": {"label": "01", "text": "A square"},
      "voice": [{"take": "shape", "phrase": "A square"}]}
  ]
}
```

`first-video/words.json` says when each word is heard. It lets you try the engine without recording, and then the sound is test tones:

```json
{
  "shape": [
    {"word": "A", "start": 24000, "end": 36000},
    {"word": "square", "start": 43200, "end": 72000}
  ]
}
```

Look for mistakes. This makes no video:

```sh
npx --no-install shorts-engine check first-video
```

If all is well, the last line is `Check passed.` Then make the videos:

```sh
npx --no-install shorts-engine render first-video
```

It ends with one line per video, with its `id` and where it is.

**To use your voice,** delete `words.json`, record the whole script once and save it in `first-video` as `voice.wav`, `voice.m4a` or `voice.mp3`. How to record is in [Your own project](your-own-project.md#3-record-your-voice).

## The names of the files

What you put in the folder:

<!-- table: files -->

| English | Old |
|---|---|
| `script.json` | `escenas.json` |
| `words.json` | `palabras.json` |
| `voice.wav` | `voz.wav` |
| `voice.m4a` | `voz.m4a` |
| `voice.mp3` | `voz.mp3` |
| `voice/` | `voz/` |
| `music.wav` | `musica.wav` |
| `music.m4a` | `musica.m4a` |
| `music.mp3` | `musica.mp3` |
| `images/` | `imagenes/` |

`clips/`, and the files with your own names inside each folder, are the same in both.

What the engine writes, in `build/`:

<!-- table: outputs -->

| English | Old |
|---|---|
| `approved.json` | `aprobado.json` |
| `runs/` | `corridas/` |
| `video.mp4` | `salida.mp4` |
| `timeline.json` | `linea.json` |
| `signatures.bin` | `firmas.bin` |
| `mix.wav` | `mezcla.wav` |
| `video.part.mp4` | `salida.part.mp4` |

- `approved.json` says which run is the good one. Each render goes in its own folder inside `runs/`, and the video is `build/<id>/runs/<run>/video.mp4`.
- `video.part.mp4` is there only after a video that did not pass the check. Do not publish it.

What goes inside the script is in [the tables of names](name-tables.md). [Script format](script-format.md) explains what each thing does, with the old names.

If you set the path of FFmpeg or the time limit with variables, they have English names too. Both work in every project:

<!-- table: variables -->

| English | Old |
|---|---|
| `SHORTS_ENGINE_FFMPEG` | `MOTOR_FFMPEG` |
| `SHORTS_ENGINE_FFPROBE` | `MOTOR_FFPROBE` |
| `SHORTS_ENGINE_TIMEOUT_MS` | `MOTOR_PLAZO_MS` |

## Change an old project to English names

You can stop after any step: the project works at each one.

1. Copy the folder of the project, to have the old one if you need it.
2. Rename `escenas.json` to `script.json`. Nothing else is needed. From now on, messages and [codes](error-codes.md) are in English.
3. If you want, rename the other files, one at a time. Rename them; do not copy them, because two files for the same thing are an error.
4. If you want, change the names inside the script, with [the tables](name-tables.md). Old and English names can be mixed.
5. Run `check` after each change.

To go back, rename `script.json` to `escenas.json` and give the other files their old names. The script can keep its English names.

**What changes in `build/`:**

- The first render that ends well writes `approved.json` and then removes `aprobado.json`. If a render fails or you cancel it, `aprobado.json` stays.
- The video that `aprobado.json` named stays until the next render, which deletes it even if that render then fails. **If you want to keep an old video, copy it out of `build/` before you render again.**
- If you go back to `escenas.json`, the first render that ends well writes `aprobado.json` and removes `approved.json`, and the next one deletes the English video.
- **Keep your own files outside `build/`.** With `script.json`, a folder of a render that has a file of yours inside is not deleted. With `escenas.json` it is: a render deletes the folders in `corridas/` that are not approved, with everything in them, also your files.
- If the engine cannot tell which videos are approved, it does not delete the old ones.
- If there was an `approved.json` that the engine did not write, it is renamed to `approved.json.kept-` and an identifier. While that file is there, the runs it names are not deleted, or none in `runs/` if it cannot be read. When you do not need it or those runs, delete it.
- **Version 0.4.0 and the ones before it do not see the English files.** They do not read `script.json`, and they leave `approved.json` and `runs/` as they are. If you need to go back to one of them, use the copy of step 1.

## When two names meet

**The same setting with both names.** With the same value it works. With different values, `check` says which ones:

```text
NAME_CONFLICT: Scene intro, Field scenes/0/voice/0/frase — frase and phrase are two names for the same setting and have different values. Keep only one.
```

**Two files for the same thing**, such as `words.json` and `palabras.json` in a project with `script.json`. It is an error even if they are equal. The same happens with `script.json` and `escenas.json` together, when both are scripts of this engine. The message has the full path of your folder:

```text
NAME_CONFLICT: Folder /projects/first-video — palabras.json, words.json are two names for the same thing. Keep only one.
```

With two recordings the code is `VOICE_SOURCES_CONFLICT`, and with two music files it is `MUSIC_DUPLICATE`.

**English files in a project with `escenas.json`.** That project reads only the old file names, so the others are not used, and you get a warning:

```text
Warning FILES_NOT_USED: These are not used: words.json. Their names are for projects with a script.json, and this one has escenas.json. Rename escenas.json to script.json to use them, or remove them.
```

## From a program

`shorts-engine/api` takes and gives back English names. This uses the files of the example:

```js
import { check, render } from 'shorts-engine/api'
import script from './first-video/script.json' with { type: 'json' }
import words from './first-video/words.json' with { type: 'json' }

const timelines = await check(script, { words })
for (const { output, frames } of timelines) console.log(output, frames)

const { outputs } = await render(script, {
  words, outDir: 'first-video/build',
  onWarning: ({ code, message }) => console.warn(code, message)
})
for (const { id, mp4 } of outputs) console.log(id, mp4)
```

There is also `checkTools`, which looks for FFmpeg, and `VERSION`. An error has `code`, `message` and the list `errors`: see [Error codes](error-codes.md). Every option, event and result is in [the tables](name-tables.md). What each one is for is in [Using the engine from code](from-code.md).

- **The current entry, `shorts-engine`, does not change.** It gives the same names, codes and files as always. It also takes scripts with English names, and its `campo` still gives the Spanish name.
- **Your own animations do not change.** A module that you pass in `modules` keeps the names it has today, with its own parameters and the values it receives.
