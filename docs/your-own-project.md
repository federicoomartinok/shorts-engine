# Your own project

A project is one folder with a script and your recordings. You do not need to write any code. Use your own voice, or one you have permission to use.

Not released yet (0.4.0 does not have them): the files and the script can have [English names](english-names.md).

You need [Node.js](https://nodejs.org) 22+ and [FFmpeg with libx264](install-and-run.md#get-ffmpeg).

## 1. Install

Make a folder for your work and open a terminal in it. **Run every command on this page from that folder.**

```sh
npm install https://github.com/federicoomartinok/shorts-engine/releases/download/v0.4.0/shorts-engine-0.4.0.tgz
```

That installs the `shorts-engine` command.

## 2. Create the project folder

In that same folder, create `my-video`. Save your script in it as `escenas.json`. This example is a video in English, so it has `"idioma": "en"`.

`my-video/escenas.json`:

```json
{
  "version": 1,
  "fps": 30,
  "idioma": "en",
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

## 3. Record your voice

**Record the whole script once.** Say "A square" for this example. For a longer script, read each `frase` in order. If you reuse a take name in another scene, say it only the first time. Pause for one second between phrases. For more than 10 phrases, pause for a second and a half instead. Avoid long pauses inside a phrase. If you make a mistake, cut out the extra speech or switch to separate files so you can record just that phrase again.

Save **one** file named `voz.wav`, `voz.m4a` or `voz.mp3` next to `escenas.json`. Remove any old `voz/` folder and `palabras.json` from the project first. A phone or computer recorder works. Choose a quiet place without music. The engine converts your audio to mono at 48 kHz.

**Or record one file per take.** Move the full recording out of the project. Create `my-video/voz/` and save each phrase under its `toma` name, for example `my-video/voz/shape.wav`. You can also use `.m4a` or `.mp3`. Start and stop close to your words.

**Warnings.** `RITMO_DUDOSO` means the `frase` has fewer than 4 or more than 28 letters per second of speech, so the file may hold something else. `GRABACION_SIN_USO` names a file in `voz` that no take uses.

To try the engine without recording, add [word times](#word-times) instead.

## 4. Check

```sh
npx --no-install shorts-engine check my-video
```

`check` reads the project in stages and reports what it finds in the first stage that fails. Fix it and run `check` again until it passes. It writes nothing. With recordings it decodes them, so it needs FFmpeg; without them it starts no other program.

Outside the folder from step 1, `npx` would look for `shorts-engine` in the public npm registry, where this package is not published, and could offer someone else's. `--no-install` keeps it from installing anything.

## 5. Render

```sh
npx --no-install shorts-engine render my-video
```

`render` checks, renders and leaves everything in `my-video/build`, or in the folder given with `--out`. It prints one line per video, with its id and the path of the MP4. Progress, warnings and errors go to stderr. Each error is one line with its [code](../ERRORS.md). The exit codes and the `MOTOR_FFMPEG`, `MOTOR_FFPROBE` and `MOTOR_PLAZO_MS` variables are those of the demo (see [Install and run](install-and-run.md)). Ctrl+C cancels and releases the lock. Run `npx --no-install shorts-engine --help` for the usage.

## How the cuts work

The engine listens for pauses and compares speech rates. It cannot recognize words. If you swap two phrases of similar length, it will miss the swap. If a cut is unclear, check the phrase and time in the error message or use separate files. Each take starts up to 0.2 seconds before speech in a full recording, or at the start of a separate file. It ends at the last word. Use `pausa` to set the gap in the video. The long recording pauses are removed.

We tested 167 recordings of 5 to 9 phrases made with synthetic voices. With pauses of about 1 second (0.8 to 1.2 seconds), the engine split 165 and rejected 2. With pauses of about 1.5 seconds, it split all 167. None of the correctly recorded scripts had a wrong cut. Pauses of 0.6 seconds usually led to rejection.

For more than 10 phrases, pause for 1.5 seconds. With 40 phrases, the engine split 19 of 24 recordings with 1-second pauses and all 24 with 1.5-second pauses.

**Check the captions before you publish.** In 167 recordings, two phrases were spoken without a pause between them. Six passed with wrong cuts because another phrase already had a long pause in the middle. We have no measurements for human voices.

A scene without `ventana` lasts as long as its takes and pauses. With `ventana`, the takes must fit. Use `recortarVoz` to trim on purpose. The engine never edits your files. Without recordings, you need `palabras.json` and the sound is test tones.

**Estimated times are approximate.** The engine finds the pauses, shares the spoken time by the letters of each word and gives each punctuation mark of the `frase` the closest pause, so punctuate as you speak. Measured on 1163 synthetic narrations of one sentence with known times, the typical error was 0.10 s, 90 % were below 0.27 s and 2.3 % were above 0.5 s. With one recording for the whole script, the median word timing error was 0.10 s, 90% of errors were below 0.27 s and 2.4% were above 0.5 s. With separate files, you can override estimates per take in `palabras.json`, which is more precise if your voice tool gives the times. Delete or correct any entry that cuts off speech or goes past the file.

**Numbers in the `frase`.** A number written in digits is timed as the words it is read as, in the language of `idioma`: 930 counts as “novecientos treinta” or “nine hundred thirty”. So are units and symbols next to a number, such as `%`, `$`, `°C` or `km`. A number can be read in several ways and the engine always assumes one: the whole amount, with decimals digit by digit. In English, four digits together are read like a year (“twenty twenty-four”). A number that starts with 0 is read digit by digit. If you say it another way, as with a code, write it in words.

## Word times

**Word times are optional.** The engine estimates them for you. Add `my-video/palabras.json` only if you use separate files or want to try the engine without recording. Without word times, the caption highlight is approximate. If your voice tool knows when it says each word, save one file per take and add those times.

This is the format of `my-video/palabras.json`:

```json
{
  "shape": [
    {"palabra": "A", "inicio": 24000, "fin": 36000},
    {"palabra": "square", "inicio": 43200, "fin": 72000}
  ]
}
```

`palabras.json` maps a take name to its words, in order and without overlap. `inicio` and `fin` are whole numbers of samples at 48 kHz, counted from the start of the take, and the words joined must match the `frase` of that take.

**Times you give are checked against the recording.** Tools that align words with a voice tend to place the word after a pause late. When the start you give is up to 0.3 s after the voice comes back, or inside the pause, the engine moves it to where the voice comes back, and ends the word before it where the voice stops. Differences of up to 0.05 s after the voice comes back or 0.15 s before it are left alone, and so are all the other words: if a time is wrong away from a pause, correct it yourself. Your files do not change.
