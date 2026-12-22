# Your own project

A project is one folder with a script and your recordings. You do not need to write any code. Use your own voice, or one you have permission to use.

You need [Node.js](https://nodejs.org) 22+ and [FFmpeg with libx264](install-and-run.md#get-ffmpeg).

Install the package first. Version 0.2.0 is not released yet; its release will have a file ready to install. Until then, install from the repository, which also needs [Git](https://git-scm.com). In your own folder, run:

```sh
npm install github:federicoomartinok/shorts-engine
```

That installs the `shorts-engine` command.


## Example files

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

`"idioma": "en"` is for a video in English. Word times are optional. This is the format of `my-video/palabras.json`:

```json
{
  "shape": [
    {"palabra": "A", "inicio": 24000, "fin": 36000},
    {"palabra": "square", "inicio": 43200, "fin": 72000}
  ]
}
```


**Record the whole script once.** Say "A square" for this example. For a longer script, read each `frase` in order. If you reuse a take name in another scene, say it only the first time. Pause for one second between phrases. For more than 10 phrases, pause for a second and a half instead. Avoid long pauses inside a phrase. If you make a mistake, cut out the extra speech or switch to separate files so you can record just that phrase again.

Save **one** file named `voz.wav`, `voz.m4a` or `voz.mp3` next to `escenas.json`. Remove any old `voz/` folder and `palabras.json` from the project first. A phone or computer recorder works. Choose a quiet place without music. The engine converts your audio to mono at 48 kHz.

**Or record one file per take.** Move the full recording out of the project. Create `my-video/voz/` and save each phrase under its `toma` name, for example `my-video/voz/shape.wav`. You can also use `.m4a` or `.mp3`. Start and stop close to your words.

**Optional word times.** The engine estimates them for you. Only if you use separate files or want to try the engine without recording, you can add `my-video/palabras.json`:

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

`check` reads the project in stages and reports what it finds in the first stage that fails. Fix it and run `check` again until it passes. It writes nothing. With recordings it decodes them, so it needs FFmpeg; without them it starts no other program. `render` checks, renders and leaves everything in `my-video/build`, or in the folder given with `--out`. It prints one line per video, with its id and the path of the MP4. Progress, warnings and errors go to stderr. Each error is one line with its [code](../ERRORS.md). The exit codes and the `MOTOR_FFMPEG`, `MOTOR_FFPROBE` and `MOTOR_PLAZO_MS` variables are those of the demo (see [Install and run](install-and-run.md)). Ctrl+C cancels and releases the lock. Run `npx --no-install shorts-engine --help` for the usage.
