# Names in English and old names

**Not released yet: version 0.4.0 does not have the English names.** [A project with English names](english-names.md) explains how to use them.

A name that is not here is the same in both. The names you choose, such as those of takes, scenes, images and clips, never change.

## The script

A script can use either name for each thing. `vertical` and `horizontal`, inside `params` or `shots`, take the names of the picture: `image`, `mode`, `protect` and the others.

<!-- table: script fields -->

| English | Old | Where |
|---|---|---|
| `language` | `idioma` | script |
| `style` | `estilo` | script |
| `outputs` | `salidas` | script |
| `scenes` | `escenas` | script |
| `font` | `letra` | `style` |
| `size` | `tamano` | `style` |
| `position` | `lugar` | `style`, `params` with a picture |
| `title` | `titulo` | `style`, `params` of `image` |
| `entrance` | `entrada` | `style` |
| `highlight` | `resaltar` | `style` |
| `colors` | `colores` | `style` |
| `duration` | `dura` | `title`, `params` of `fact` |
| `text` | `texto` | `colors`, `blocks`, `params` of `card` |
| `outline` | `contorno` | `colors` |
| `highlight` | `resaltado` | `colors` |
| `background` | `fondo` | `colors` |
| `format` | `formato` | `outputs` |
| `margins` | `zonas` | `outputs` |
| `name` | `nombre` | `margins` |
| `top` | `arriba` | `margins` |
| `right` | `derecha` | `margins` |
| `bottom` | `abajo` | `margins` |
| `left` | `izquierda` | `margins` |
| `voice` | `voz` | `scenes` |
| `params` | `parametros` | `scenes` |
| `duration` | `ventana` | `scenes` |
| `trimVoice` | `recortarVoz` | `scenes` |
| `captions` | `subtitulos` | `scenes` |
| `verdict` | `veredicto` | `scenes` |
| `take` | `toma` | `voice` |
| `phrase` | `frase` | `voice` |
| `pause` | `pausa` | `voice`, `captions` |
| `maxWords` | `palabras` | `captions` |
| `maxLines` | `renglones` | `captions` |
| `highlight` | `enfasis` | `captions` |
| `blocks` | `bloques` | `captions` |
| `start` | `inicio` | `blocks`, `shots`, `words.json`, `params` with a picture |
| `end` | `fin` | `blocks`, `words.json` |
| `value` | `valor` | `verdict`, `params` of `fact` |
| `at` | `en` | `verdict`, `shots`, `params` of `fact`, `params` of `closing` |
| `music` | `musica` | `audio` |
| `volume` | `volumen` | `music` |
| `pauseBoost` | `subida` | `music` |
| `start` | `desde` | `music` |
| `fadeIn` | `entrada` | `music` |
| `label` | `rotulo` | `params` of `card` |
| `highlight` | `destacado` | `params` of `card`, `params` with a picture |
| `image` | `imagen` | `shots`, `params` with a picture |
| `mode` | `modo` | `shots`, `params` with a picture |
| `protect` | `proteger` | `shots`, `params` with a picture |
| `crop` | `recorte` | `shots`, `params` with a picture |
| `focus` | `centro` | `shots`, `params` with a picture |
| `speed` | `velocidad` | `motion`, `shots`, `params` with a picture |
| `atEnd` | `final` | `shots`, `params` with a picture |
| `motion` | `movimiento` | `shots`, `params` with a picture |
| `transition` | `transicion` | `shots`, `params` with a picture |
| `shots` | `planos` | `params` with a picture |
| `credit` | `fuente` | `params` with a picture |
| `width` | `ancho` | `protect`, `crop` |
| `height` | `alto` | `protect`, `crop` |
| `type` | `tipo` | `motion` |
| `label` | `etiqueta` | `params` of `fact` |
| `detail` | `detalle` | `params` of `fact` |
| `prefix` | `prefijo` | `params` of `fact` |
| `suffix` | `sufijo` | `params` of `fact` |
| `decimals` | `decimales` | `params` of `fact` |
| `countUp` | `contar` | `params` of `fact` |
| `spoken` | `dice` | `params` of `fact` |
| `question` | `pregunta` | `params` of `closing` |
| `options` | `opciones` | `params` of `closing` |
| `hint` | `indicacion` | `params` of `closing` |
| `word` | `palabra` | `words.json` |

Words with a fixed meaning. The last column is the setting that takes them:

<!-- table: script values -->

| English | Old | Where |
|---|---|---|
| `small` | `chico` | `size` |
| `large` | `grande` | `size` |
| `top` | `arriba` | `position` |
| `center` | `centro` | `position` |
| `bottom` | `abajo` | `position` |
| `scene` | `escena` | `duration` |
| `punch` | `golpe` | `entrance`, `transition` |
| `soft` | `suave` | `entrance` |
| `TRUE` | `CIERTO` | `value` |
| `FALSE` | `FALSO` | `value` |
| `card` | `tarjeta` | `anim` |
| `image` | `imagen` | `anim` |
| `fact` | `dato` | `anim` |
| `closing` | `cierre` | `anim` |
| `fit` | `entera` | `mode` |
| `fill` | `llena` | `mode` |
| `freeze` | `congelar` | `atEnd` |
| `zoom-in` | `acercar` | `type` |
| `zoom-out` | `alejar` | `type` |
| `left` | `izquierda` | `type` |
| `right` | `derecha` | `type` |
| `up` | `arriba` | `type` |
| `down` | `abajo` | `type` |

In a moment such as `"at": "end-0.5"`, `end` is the English name of `fin`.

## For programs: options

The options of `check`, `render` and `checkTools` in `shorts-engine/api`. The old names work there too.

<!-- table: options -->

| English | Old |
|---|---|
| `words` | `palabras` |
| `voices` | `voces` |
| `recording` | `grabacion` |
| `images` | `imagenes` |
| `music` | `musica` |
| `modules` | `modulos` |
| `outDir` | `trabajo` |
| `lock` | `candado` |
| `timeout` | `plazo` |
| `onProgress` | `alAvanzar` |
| `onWarning` | `alAvisar` |

## For programs: events and warnings

What `onProgress` receives:

<!-- table: event fields -->

| English | Old | Where |
|---|---|---|
| `stage` | `etapa` | event |
| `type` | `tipo` | event |
| `peak` | `tp` | event |

Its `stage` is one of these:

<!-- table: stages -->

| English | Old |
|---|---|
| `check` | `chequeo` |
| `output` | `salida` |
| `tools ffmpeg` | `ENTORNO ffmpeg` |
| `tools ffprobe` | `ENTORNO ffprobe` |
| `decode` | `decodificación` |
| `measure` | `medición` |
| `normalize` | `normalización` |
| `measure mix` | `medir mezcla` |
| `correct mix` | `corrección` |
| `encode` | `CODIFICADOR` |
| `inspect` | `sondeo` |
| `check loudness` | `volumen` |
| `check mix` | `mezcla` |
| `check sync` | `marcas` |
| `check picture` | `firmas` |

What `onWarning` receives. The Spanish text of the current entry, `mensaje`, is not there:

<!-- table: warning fields -->

| English | Old | Where |
|---|---|---|
| `code` | `codigo` | warning |
| `scene` | `escena` | warning |
| `message` | `ingles` | warning |
| `phraseNumber` | `numero` | warning |

## For programs: results

What `check` and `render` give back. `timeline.json` has the names of a timeline. Inside a timeline, `params`, `style` and `music` have the names of the script.

<!-- table: result fields -->

| English | Old | Where |
|---|---|---|
| `outputs` | `salidas` | result |
| `report` | `informe` | `outputs` |
| `output` | `salida` | `report`, timeline |
| `format` | `formato` | `report`, timeline |
| `frames` | `cuadros` | `report`, `frame`, timeline |
| `peak` | `pico` | `report` |
| `offsets` | `desvios` | `report` |
| `bands` | `bandas` | `report`, `scenes` |
| `picture` | `imagen` | `report` |
| `order` | `orden` | `report` |
| `renderSeconds` | `segundos` | `report` |
| `totalSeconds` | `segundosTotales` | `report` |
| `layout` | `composicion` | `report`, timeline |
| `scene` | `escena` | `order`, `warnings`, `events` |
| `compared` | `comparados` | `order` |
| `notCompared` | `sinComparar` | `order` |
| `blind` | `ciegos` | `order` |
| `uncertain` | `dudosos` | `order` |
| `undetectedFrames` | `escapan` | `order`, `blind`, `uncertain` |
| `checked` | `verificado` | `order` |
| `startFrame` | `inicio` | `blind`, `uncertain`, `scenes`, `captions`, `highlight` |
| `endFrame` | `fin` | `blind`, `uncertain`, `scenes`, `captions`, `highlight` |
| `from` | `desde` | `blind`, `uncertain` |
| `to` | `hasta` | `blind`, `uncertain` |
| `undetectedSeconds` | `segundos` | `blind`, `uncertain` |
| `orMore` | `mas` | `blind`, `uncertain` |
| `frame` | `cuadro` | `layout`, `events` |
| `safeArea` | `zona` | `layout`, timeline |
| `colors` | `colores` | `layout` |
| `scenes` | `escenas` | `layout`, timeline |
| `warnings` | `avisos` | `layout`, timeline |
| `stages` | `etapas` | `layout` |
| `width` | `ancho` | `frame`, `box`, `images`, `clips` |
| `height` | `alto` | `frame`, `box`, `images`, `clips` |
| `text` | `texto` | `colors`, `texts`, `captions` |
| `highlight` | `resaltado` | `colors` |
| `outline` | `contorno` | `colors`, `texts` |
| `code` | `codigo` | `warnings` |
| `message` | `ingles` | `warnings` |
| `phraseNumber` | `numero` | `warnings` |
| `name` | `nombre` | `stages` |
| `startFrame` | `desde` | `scenes`, `images`, `texts` |
| `endFrame` | `hasta` | `scenes`, `images`, `texts` |
| `texts` | `textos` | `scenes` |
| `images` | `imagenes` | `scenes`, timeline |
| `name` | `fuente` | `images` |
| `type` | `tipo` | `images` |
| `mode` | `modo` | `images` |
| `speed` | `velocidad` | `images` |
| `blurredFill` | `relleno` | `images` |
| `box` | `caja` | `images`, `texts` |
| `kind` | `clase` | `texts` |
| `group` | `bloque` | `texts` |
| `stillFrame` | `quieto` | `texts` |
| `fontSize` | `letra` | `texts` |
| `lines` | `renglones` | `texts`, `captions` |
| `engineVersion` | `versionMotor` | timeline |
| `inputHash` | `huella` | timeline |
| `font` | `fuente` | timeline |
| `events` | `eventos` | timeline |
| `syncMarks` | `marcas` | timeline |
| `language` | `idioma` | timeline |
| `style` | `estilo` | timeline |
| `music` | `musica` | timeline |
| `captionsCenter` | `centroSubtitulos` | timeline |
| `run` | `corrida` | timeline |
| `mixHash` | `hashAudio` | timeline |
| `signaturesHash` | `hashFirmas` | timeline |
| `path` | `ruta` | `font` |
| `origin` | `origen` | `font` |
| `custom` | `propia` | `font` |
| `value` | `valor` | `events` |
| `duration` | `duracion` | `clips` |
| `lastFrameAt` | `ultimo` | `clips` |
| `stretch` | `estirado` | `clips` |
| `gap` | `hueco` | `clips` |
| `timeBase` | `base` | `clips` |
| `startMicros` | `arranque` | `clips` |
| `colorMatrix` | `matriz` | `clips` |
| `colorRange` | `rango` | `clips` |
| `baseSample` | `base` | `scenes` |
| `frames` | `duracion` | `scenes` |
| `samples` | `muestras` | `scenes` |
| `params` | `parametros` | `scenes` |
| `voice` | `voz` | `scenes` |
| `captions` | `subtitulos` | `scenes` |
| `times` | `tiempos` | `scenes` |
| `motion` | `movimiento` | `scenes` |
| `block` | `bloque` | `scenes` |
| `titleLines` | `renglonesTitulo` | `scenes` |
| `take` | `toma` | `voice` |
| `words` | `palabras` | `voice` |
| `startSample` | `muestra` | `voice`, `words`, `captions` |
| `lengthSamples` | `largo` | `voice`, `words`, `captions` |
| `maxLines` | `maximo` | `captions` |
| `highlight` | `enfasis` | `captions` |
| `word` | `palabra` | `highlight` |

<!-- table: result values -->

| English | Old | Where |
|---|---|---|
| `all` | `todo` | `checked` |
| `partly` | `en parte` | `checked` |
| `none` | `nada` | `checked` |
| `check` | `chequeo` | `name` |
| `verify` | `verificacion` | `name` |
| `image` | `imagen` | `type` |
| `fit` | `entera` | `mode` |
| `fill` | `llena` | `mode` |
| `caption` | `subtitulo` | `kind`, `group` |
| `credit` | `credito` | `kind`, `group` |
| `score` | `marcador` | `kind`, `group` |
| `stamp` | `sello` | `kind`, `group` |
| `title` | `titulo` | `kind` |
| `number` | `numero` | `kind` |
| `label` | `etiqueta` | `kind` |
| `detail` | `detalle` | `kind` |
| `text` | `texto` | `kind` |
| `main` | `principal` | `group` |
| `TRUE` | `CIERTO` | `value` |
| `FALSE` | `FALSO` | `value` |

The `id` of a text in `layout` starts with one of these. The texts of your own animations keep theirs, except captions, scores and stamps:

<!-- table: text ids -->

| English | Old |
|---|---|
| `caption` | `subtitulo` |
| `score` | `marcador` |
| `stamp` | `sello` |
| `credit` | `fuente` |
| `title` | `titulo` |
| `number` | `numero` |
| `value` | `valor` |
| `label` | `etiqueta` |
| `detail` | `detalle` |
| `text` | `texto` |
| `question` | `pregunta` |
| `option` | `opcion` |
| `hint` | `indicacion` |
