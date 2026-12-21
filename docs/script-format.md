# Script format (escenas.json)

The script requires `version` (always `1`), `fps`, `salidas` (outputs), `total` and `escenas` (scenes); `audio` is optional. `total` is the number of `CIERTO` or `FALSO` verdicts in the script (`?` does not count). See [`ejemplos/demo/escenas.json`](../ejemplos/demo/escenas.json) for a working one.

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

To fill the frame, crop the image with `"modo": "llena"`:

```json
"parametros": {
  "imagen": "calle", "titulo": "Una casa, un color",
  "modo": "llena",
  "proteger": { "x": 0.3, "y": 0.2, "ancho": 0.25, "alto": 0.4 },
  "horizontal": { "imagen": "calle-ancha", "modo": "entera" }
}
```

- `modo`: `entera` (default) shows the whole image. Use it for diagrams, text or anything that matters up to the edges. `llena` covers the frame without distortion. Use it when what matters is in one part of the image.
- `proteger`: the part that must stay visible, in fractions from 0 to 1 of the upright image (after EXIF rotation). Required with `llena`. The crop centers it in the free space between the texts. `check` fails if it leaves the safe area or a text covers it, in either mode.
- `movimiento`: slow, even motion for the whole scene, such as `{ "tipo": "acercar", "velocidad": 2 }`. Needs `llena`. Without it the image stays still, which is often the right choice: move an image only if it helps.
  - `tipo`: `acercar` (zoom in) leads the eye to the protected part, `alejar` (zoom out) reveals what surrounds it. `izquierda`, `derecha`, `arriba` and `abajo` say where the view goes: use them to travel along a wide or tall image.
  - `velocidad`: percent per second, from 1 to 10 (default 2). Of the image size in a zoom, of the frame side in a travel.
  - `proteger` must stay visible and free of text the whole time, so long or fast scenes need a smaller region and a larger image.
- `vertical` and `horizontal` replace `imagen`, `modo`, `proteger` and `movimiento` in that format. With another `imagen`, the other three start over. Otherwise the format inherits what it does not name.

`src/modulos.mjs` exports the registry. A module is `{nombre, version, esquema, ejemplo, componer: {horizontal, vertical}, dibujar}`: to add one, create its file and add one line there. The JSON never loads code. The `esquema` (JSON Schema) needs `additionalProperties: false` at the root, and a field that is a point in time is marked with `ancla: true`, only inside `properties` and `items`. The module receives the absolute frame, already resolved; `linea.json` keeps those parameters and the module `version`.

Among the marked fields of one object, `en` is an instant inside the scene, `desde` and `hasta` bound an action, and `sale` is the frame from which it is no longer shown (the end of the scene if missing). After the action ends at `hasta`, what was drawn stays on screen until `sale`. Times out of order give `TIEMPOS_DESORDENADOS`.

With the demo margins and font, repeating "Una casa azul" without a score gives these approximate character counts, including spaces. Width depends on the letters.

- Horizontal: about 58 in `parametros.texto` (up to two lines) and 111 in `parametros.rotulo`.
- Vertical: about 58 in `parametros.texto` and 50 in `parametros.rotulo`.

The score appears from the start if any verdict awards a point.

Both `tarjeta` and `imagen` draw subtitles, score and stamp. A module without `dibujaCapas` rejects `veredicto` and `subtitulos` (`CAPA_SIN_DIBUJO`) and gets no automatic subtitles.

**Anchors.** An anchor is a number (seconds from the start of the scene), a word such as `@cierto`, `fin` or `fin-0.5`. `veredicto.en`, which says when the verdict appears, and the marked parameters take one. `@cierto` is the first time that word is said, `@cierto$` the last, `@cierto#2` the second. `@cierto#2+0.3` adds 0.3 s. Words with digits or signs go in single quotes: `@'C++'#2+0.3`, `@'C#'$`, `@'-2'`. A word with an apostrophe works with or without quotes (`@isn't`, `@'dogs''`), and `'` matches `’`. A leading `'` needs the quotes: `@''cause'`, `@''90s'`. To search one take: `@voz-32:cierto`. Matching ignores case, NFC/NFD form and punctuation at the edges, so `¿Cierto?` matches `cierto`.

**Subtitles.** `"subtitulos": {"palabras": 3, "enfasis": ["cuadrado"]}` groups up to three words and breaks at a pause (`pausa`, default 19 200 samples = 0.4 s). Automatic grouping favors breaks after punctuation and avoids ending blocks on words of up to three letters. Longer first blocks win ties. `renglones` sets one to four lines (default two). For hand-set timing use `"subtitulos": {"bloques": [{"texto": "Un cuadrado", "inicio": 40000, "fin": 120000}]}`, with times in samples from the start of the scene. The text must match the spoken words, in order. A block far from its voice shows `BLOQUE_LEJOS_DE_LA_VOZ` in the console and in `linea.avisos`.
