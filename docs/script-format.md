# Script format (escenas.json)

The script requires `version` (always `1`), `fps`, `salidas` (outputs), `total` and `escenas` (scenes); `audio`, `idioma` and `estilo` are optional. `total` is the number of `CIERTO` or `FALSO` verdicts in the script (`?` does not count). See [`ejemplos/demo/escenas.json`](../ejemplos/demo/escenas.json) for a working one.

- `fps`: 24, 25, 30, 50 or 60.
- `idioma`: the language of the words the engine draws. `"en"` draws TRUE, FALSE and SCORE; `"es"` (default) draws CIERTO, FALSO and PUNTOS. `valor` is always `CIERTO`, `FALSO` or `?`.
- `audio.lufs`: target loudness, from -24 to -12 LUFS (default -14).
  The engine measures the normalized mix and leaves it untouched within 0.3 LU of the target.
  For larger differences it tries up to three gain adjustments with peak limiting.
  A mix still more than 1 LU off target stops the render before encoding.
  The encoded audio must still pass the final loudness and true peak checks.
- `audio.musica`: optional settings for the background music, which goes in `musica.wav`, `musica.m4a` or `musica.mp3` beside `escenas.json` (or `musica: "path"` in the API options).
  `volumen` is its level under speech, in dB relative to the voice (-40 to 0, default -13). `subida` is how many dB it rises in pauses of 1.5 s or more (0 to 12, default 5). `desde` is the second of the file where it starts (default 0). `entrada` is how many seconds it takes to come in at the start of the video (0 to 10, default 0.3; 0 starts it at once).
  A short file repeats with a crossfade and the music fades out at the end of the video. If the file ends with a fade-out, the repeats skip it and only the last one plays it.
  If the same music would repeat more often than every 4 s, you get the warning `MUSICA_REPITE_MUCHO`: use a longer file.
- `salidas[]`: `id`, `formato` (`horizontal` or `vertical`) and `zonas`, the margins in pixels (`arriba`, `derecha`, `abajo`, `izquierda`) that the app's buttons cover. The text stays inside the safe area and is centered on the frame: if one side margin is wider than the other, the text uses the room that is left on both sides of the middle. Only when that would cost more than a quarter of the width, as with a safe area pushed to one side, is the text centered in the safe area instead. Without `zonas` you get `ZONA_FALTA`.
- `escenas[]`: `id`, `anim` (`tarjeta`, `imagen`, `dato` or `cierre`), `parametros` (for `tarjeta`: `texto`, and optionally `rotulo`, a small label above it, and `destacado`), `voz`, and optionally `ventana` (fixed length in samples), `recortarVoz`, `subtitulos` and `veredicto`.
- `voz`: the takes of the scene, such as `"voz": [{"toma":"a","frase":"one","pausa":8000},{"toma":"b","frase":"two"}]`. Each take starts after the last word before it plus its `pausa`, in samples at 48 kHz. Take names use lowercase `a`–`z`, digits and hyphens. A silent scene is `"voz": []` with `ventana` and no subtitles.

- `estilo`: the look of the text in the whole video. See [Text style](#text-style).

**Animations and parameters.** Each scene picks its animation with `anim` and passes it `parametros`:

```json
{ "id": "answer", "anim": "tarjeta", "voz": [], "ventana": 48000,
  "parametros": { "rotulo": "02   /   ANSWER", "texto": "All equal." } }
```

For a still image, put a photo or drawing you own or have permission to use in `imagenes/` beside `escenas.json`. Use .png, .jpg, .jpeg or .webp (any extension case). Give `imagen` the filename without its extension. With the API, pass `imagenes: {octopus: "art/octopus.png"}` in the options to `chequear` or `renderizar`.

```json
{ "id": "one", "anim": "imagen", "voz": [], "ventana": 48000,
  "parametros": { "imagen": "octopus", "titulo": "Three hearts", "destacado": "hearts", "lugar": "arriba" } }
```

The whole image is shown and a blurred copy fills any gaps. When the image is lower than the frame, such as a 16:9 picture in a vertical video, the engine places it with the texts as one group: the image sits 60 px above the captions, with the title or the number right above it, or below it when there is no room above. A tall image carries the texts over it. No text is left across the edge of the image; if there is no place where that holds, you get `TEXTO_SOBRE_BORDE`. Without captions the image stays in the middle. Aim for 1080 × 1920 or larger in vertical and 1920 × 1080 or larger in horizontal. The title is optional. Place it at the top (`arriba`, default), middle (`centro`) or bottom (`abajo`). `destacado` colors part of the title: write those words as they appear in it, in capitals or not. A title takes up to three lines and shrinks to fit them. Not released yet (0.4.0 stops at three lines): in vertical, when that leaves it smaller than the captions, it takes up to five lines, at most at caption size, unless that would fail the check or drop a low picture below the captions.

The title comes in with the scene and leaves before the first caption, after 2 s at most. A title that also has what the voice says next stays until the last sentence break or pause it covers, if the voice gets there within twice that time, so a sentence is not shown half in the title and half in a caption. If the sentence being said ends earlier, and at least 1 s has passed, it leaves there. What the voice says while the title is on screen gets no caption if the title has the same words in the same order; numbers can be said in words, and a word counts if at least half of it is said before the title leaves. Otherwise the title leaves before the first word it does not have. If it would be on screen for less than 1 s, it stays, the captions are shown at the same time, and `VOZ_SIN_SUBTITULO` lists the words. `estilo.titulo` changes how long it stays.

To fill the frame, crop the image with `"modo": "llena"`:

```json
"parametros": {
  "imagen": "street", "titulo": "One house, one color",
  "modo": "llena",
  "proteger": { "x": 0.3, "y": 0.2, "ancho": 0.25, "alto": 0.4 },
  "horizontal": { "imagen": "street-wide", "modo": "entera" }
}
```

- `modo`: `entera` (default) shows the whole image. Use it for diagrams, text or anything that matters up to the edges. `llena` covers the frame without distortion. Use it when what matters is in one part of the image.
- `proteger`: the part that must stay visible, in fractions from 0 to 1 of the upright image (after EXIF rotation). Required with `llena`. The crop centers it in the free space between the texts. `check` fails if it leaves the safe area or a text covers it, in either mode.
- `movimiento`: slow, even motion for the whole shot, such as `{ "tipo": "acercar", "velocidad": 2 }`. Only for images, with `llena`. Without it the image stays still, which is often the right choice: move an image only if it helps.
  - `tipo`: `acercar` (zoom in) leads the eye to the protected part, `alejar` (zoom out) reveals what surrounds it. `izquierda`, `derecha`, `arriba` and `abajo` say where the view goes: use them to travel along a wide or tall image.
  - `velocidad`: percent per second, from 1 to 10 (default 2). Of the image size in a zoom, of the frame side in a travel. In a long or fast zoom, very thin stripes can still flicker at the start.
  - `proteger` must stay visible and free of text the whole time, so long or fast shots need a smaller region and a larger image.
- `vertical` and `horizontal` replace `imagen`, `modo`, `proteger` and `movimiento` in that format. With another `imagen`, the other three start over. Otherwise the format inherits what it does not name.

### Video clips and shots

Put video clips you own or have permission to use in `clips/` beside `escenas.json` (.mp4, .mov, .m4v, .webm or .mkv) and give `clip` the filename without its extension. With the API, pass `clips: {launch: "video/launch.mp4"}`. Clips need FFmpeg and FFprobe, also for `check`. Their sound is not used. HDR clips (BT.2020, PQ or HLG) are rejected with `CLIP_HDR`: export them as SDR first. A clip with non-square pixels is shown as a player shows it.

```json
{ "id": "launch", "anim": "imagen", "voz": [], "ventana": 144000,
  "parametros": { "clip": "launch", "inicio": 12.5, "velocidad": 0.5, "modo": "llena", "centro": { "x": 0.7 } } }
```

- `inicio`: where the shot starts in the clip, in seconds (default 0).
- `velocidad`: 1 is normal speed, 0.5 is half speed. From 0.1 to 4. No frames are invented: a slowed clip repeats frames.
- `final`: a shot that needs more than the clip has fails with `CLIP_CORTO`. Set `"final": "congelar"` to hold the last frame instead. The length of a clip is the length of its picture, even if its sound runs longer.
- `recorte`: the part of the picture to use, in fractions like `proteger`. Use it to cut out a logo, a caption or black bars.
- `centro`: with `llena`, the point of the picture to keep in the middle of the frame, as `x` and `y` from 0 to 1 (default 0.5). It also works for images, instead of `proteger`.
- `transicion`: `"golpe"` makes the shot enter slightly enlarged and settle in 0.3 s. During those 0.3 s the picture is up to 8 % larger than its framing, so the edge of a `proteger` region can be cut or covered by text for a moment.
- `modo`, `vertical` and `horizontal` work as for images. `proteger` is optional for a clip.

A scene can show several shots, one after another. Each shot is an image or a clip with its own framing:

```json
"parametros": { "titulo": "Two shots", "planos": [
  { "clip": "launch", "inicio": 3, "modo": "llena" },
  { "clip": "launch", "inicio": 20, "modo": "llena", "transicion": "golpe", "en": "@rocket" },
  { "imagen": "crew", "en": "fin-1.5" }
] }
```

The first shot starts with the scene. `en` says when each of the others starts: seconds from the start of the scene, `@word` or `fin-seconds`. Without any `en`, the shots share the scene in equal parts. Shots change with a hard cut.

Each image in `planos` can have its own `movimiento`, which lasts as long as its shot. Then the whole scene uses the frame order check for movement, also in its still shots.

The frame order check covers only part of a real clip: where the picture barely changes, repeats or is noisy, a freeze cannot be told apart from the clip itself. The same happens with images that move, above all in a scene that mixes a still shot with a moving one. A render with parts like these gives one `ORDEN_SIN_VERIFICAR` warning per output with the seconds that were not fully checked; the report lists each part.

### Facts and closings

`imagen`, `dato` and `cierre` take an optional `fuente`: a small, muted credit in up to two lines at the bottom of the safe area.

`dato` shows a label, a large value and an optional detail over a photo:

```json
"parametros": {
  "imagen": "probe", "etiqueta": "THE SHIELD", "valor": 930, "prefijo": "≈ ", "sufijo": " °C",
  "detalle": "carbon foam", "fuente": "Illustration: your source", "lugar": "arriba", "en": "@shield"
}
```

- `valor`: a text or a number. A number uses the separators of `idioma`. Use a text for years.
- `prefijo`, `sufijo` and `decimales` (0 to 3) go with numbers only.
- Without `decimales`, a number shows the decimals of its `valor`, up to 3: `3.8` shows as 3.8 and `930` as 930. With more than 3 you get `DECIMALES_DE_MAS`: round `valor` or set `decimales`. With `decimales`, the number shows that many, even if that rounds it. A count shows the same decimals at every step.
- `contar`: `true` makes a number count up to its value while the voice gets to it. If the voice says it too soon, it appears at its final value and you get `CUENTA_SIN_LUGAR`. The count starts 0.5 s before the voice says the number. Without `contar`, the number comes in at its final value.
- `dice`: the words the voice uses for the value, such as `"nine hundred thirty"`. The caption leaves out the number while it is on screen, and the engine finds most numbers by itself, in digits or in words. With a unit on screen, the voice must say that unit too. If the engine is not sure, the caption stays and you get `NUMERO_SIN_RECONOCER`: for example, the voice says no unit or another one, “five and a half”, “five to seven”, “five out of ten”, or the same value twice without a unit. Units are compared with their capital letters: `mW` is not `MW`. Write `dice` then. Those words must be said once while the number is on screen; if they are said more than once, the caption stays and you get `DICE_REPETIDO`. Every word the voice says is in a caption unless it is on screen at that moment; `dice` is the only exception.
- `lugar`: `arriba` (default), `centro` or `abajo`.
- `en`: when the block comes in. If missing, it comes in when the voice says the number, so the words before it are read in the captions first. If the engine cannot tell which words say the number, it comes in at the start of the scene.
- `dura`: `"escena"` keeps the block until the end of the scene. Without it, the block leaves when the voice starts the word after the number, and never before 0.6 s on screen, so the number and the next caption do not share the screen. If the next word comes sooner than that, both are seen for a moment and you get `NUMERO_CON_SUBTITULOS`. If nothing is said after the number, it stays until the end of the scene.

The background takes the same fields as `imagen`, with clips and shots.

`cierre` asks a question in up to two lines, with two options and a hint, both optional:

```json
"parametros": { "imagen": "probe", "pregunta": "WOULD YOU GO?", "opciones": ["Yes", "No"], "indicacion": "Pick one" }
```

The question comes in at `en` (the start of the scene if missing), and then each option and the hint, 0.4 s apart or closer in a short scene. It takes the background fields, `lugar` and `fuente` like `dato`, and `destacado` like a title. The captions skip what the voice says of the question when it starts a sentence with the first word of the question, follows it in order with no other words and reaches a closing question mark, with the question on screen from the first word. The end of a take does not end a sentence. Anything else is captioned.

### Text style

`estilo` changes the look of every scene. All its fields are optional; these are the defaults, except `letra`:

```json
"estilo": {
  "letra": "MyFont.ttf",
  "tamano": "normal",
  "lugar": 62,
  "titulo": { "dura": 2 },
  "entrada": "golpe",
  "resaltar": true,
  "colores": { "texto": "#FFFFFF", "contorno": "#0E0F13", "resaltado": "#4CC9FF", "fondo": "#16181D" }
}
```

- `letra`: your own .ttf or .otf file, up to 64 MB, next to `escenas.json`. Without it, the bundled Archivo SemiCondensed Black is used.
- `tamano`: `chico`, `normal` or `grande`, for titles and captions.
- `lugar`: the height of the middle of the captions, from 0 (top) to 100 (bottom), or `arriba`, `centro` or `abajo`. The default is 62 in vertical and 78 in horizontal. Captions stay at that height in the whole video, and the other texts and the photo move around them. If something still overlaps them, `check` fails and says what to change. A number that does not fit gives `LUGAR_FUERA` with the range that does.
- `titulo.dura`: the longest a title over an image or a clip stays, in seconds (0.5 to 60), or `"escena"` for the whole scene.
- `entrada`: how titles and values come in. `golpe` grows quickly into place; `suave` rises a little.
- `resaltar`: `false` stops coloring the word being said.
- `colores`: `texto`, `contorno` (the outline), `resaltado` (the highlight) and `fondo` (the background of `tarjeta`), as `#RRGGBB`. Text and highlight need enough contrast with the outline (`COLOR_SIN_CONTRASTE`) and must differ from each other (`COLOR_IGUAL`).

`src/modulos.mjs` exports the registry. A module is `{nombre, version, esquema, ejemplo, componer: {horizontal, vertical}, dibujar}`: to add one, create its file and add one line there. The JSON never loads code. The `esquema` (JSON Schema) needs `additionalProperties: false` at the root, and a field that is a point in time is marked with `ancla: true`, only inside `properties` and `items`. An optional `guiar` function says when the module's own text leaves and which spoken words need no caption, because the module already shows them. The module receives the absolute frame, already resolved; `linea.json` keeps those parameters and the module `version`.

Among the marked fields of one object, `en` is an instant inside the scene, `desde` and `hasta` bound an action, and `sale` is the frame from which it is no longer shown (the end of the scene if missing). After the action ends at `hasta`, what was drawn stays on screen until `sale`. Times out of order give `TIEMPOS_DESORDENADOS`.

With the demo margins and font, repeating "A blue house" without a score gives these approximate character counts, including spaces. Width depends on the letters.

- Horizontal: about 101 in `parametros.texto` and 163 in `parametros.rotulo`.
- Vertical: about 57 in `parametros.texto` and 78 in `parametros.rotulo`.

The score appears from the start if any verdict awards a point.

The four animations draw subtitles, score and stamp. A module without `dibujaCapas` rejects `veredicto` and `subtitulos` (`CAPA_SIN_DIBUJO`) and gets no automatic subtitles.

**Anchors.** An anchor is a number (seconds from the start of the scene), a word such as `@true`, `fin` or `fin-0.5`. `veredicto.en`, which says when the verdict appears, and the marked parameters take one. `@true` is the first time that word is said, `@true$` the last, `@true#2` the second. `@true#2+0.3` adds 0.3 s. Words with digits or signs go in single quotes: `@'C++'#2+0.3`, `@'C#'$`, `@'-2'`. A word with an apostrophe works with or without quotes (`@isn't`, `@'dogs''`), and `'` matches `’`. A leading `'` needs the quotes: `@''cause'`, `@''90s'`. To search one take: `@voice-32:true`. Matching ignores case, NFC/NFD form and punctuation at the edges, so `True?` matches `true`.

**Subtitles.** Without `subtitulos`, captions show two or three words on one line and color the one being said. A fourth word joins when that keeps an article or a preposition with what follows. A word that would be left alone joins the caption next to it, on up to two lines at the same size, unless there is a pause between them or the two lines would collide with another text or with the picture.

`"subtitulos": {"palabras": 3, "enfasis": ["square"]}` groups up to three words and breaks at a pause (`pausa`, default 19 200 samples = 0.4 s). `enfasis` colors only the words you list, while they are said. Automatic grouping favors breaks after punctuation and avoids ending on articles, prepositions and other words that need the next one, or showing a word too briefly. A group that does not fit is split into fewer words. `renglones` sets one to four lines (default two). For hand-set timing use `"subtitulos": {"bloques": [{"texto": "A square", "inicio": 40000, "fin": 120000}]}`, with times in samples from the start of the scene. The text must match the spoken words, in order. A block far from its voice shows `BLOQUE_LEJOS_DE_LA_VOZ` in the console and in `linea.avisos`.
