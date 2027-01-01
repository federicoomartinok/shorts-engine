# Error codes in English and old codes

**Not released yet: version 0.4.0 does not have the English codes.**

The English code is shown by the command in a project with `script.json`, and given by `shorts-engine/api`. The old one is shown in a project with `escenas.json` and given by the current entry. [ERRORS.md](../ERRORS.md) explains them, with the old codes.

## What an error has

With `shorts-engine/api`, a failed call gives an Error with:

- `code` and `message`: the first problem, in English.
- `errors`: every problem, in order. Each one has its own `code`, `message` and the data below that it needs.
- `cause`, `pid` and `detail`, when there are any: the error behind it, the process that failed and what it said.

Canceling gives the code `CANCELED`, and `name` is `AbortError`.

## Codes

<!-- table: codes -->

| English | Old |
|---|---|
| `NAME_CONFLICT` | `NAME_CONFLICT` |
| `FILES_NOT_USED` | `FILES_NOT_USED` |
| `IMAGE_MISSING` | `IMAGEN_FALTA` |
| `IMAGE_DUPLICATE` | `IMAGEN_REPETIDA` |
| `IMAGE_UNREADABLE` | `IMAGEN_ILEGIBLE` |
| `IMAGE_TOO_SMALL` | `IMAGEN_CHICA` |
| `PROTECT_MISSING` | `REGION_FALTA` |
| `PROTECT_INVALID` | `REGION_INVALIDA` |
| `PROTECT_OUTSIDE_SAFE_AREA` | `REGION_FUERA` |
| `PROTECT_COVERED` | `REGION_TAPADA` |
| `MOTION_NEEDS_FILL` | `MOVIMIENTO_SIN_LLENA` |
| `MOTION_ON_CLIP` | `MOVIMIENTO_EN_CLIP` |
| `IMAGE_TOO_LARGE` | `IMAGEN_GRANDE` |
| `CLIP_MISSING` | `CLIP_FALTA` |
| `CLIP_DUPLICATE` | `CLIP_REPETIDO` |
| `CLIP_UNREADABLE` | `CLIP_ILEGIBLE` |
| `CLIP_HDR` | `CLIP_HDR` |
| `CLIP_TOO_SMALL` | `CLIP_CHICO` |
| `CLIP_TOO_SHORT` | `CLIP_CORTO` |
| `CLIP_CHANGED` | `CLIP_MODIFICADO` |
| `SHOTS_OUT_OF_ORDER` | `PLANOS_DESORDENADOS` |
| `CROP_INVALID` | `RECORTE_INVALIDO` |
| `RECORDING_WITHOUT_PHRASES` | `GRABACION_SIN_FRASES` |
| `VOICE_SOURCES_CONFLICT` | `FUENTES_DE_VOZ` |
| `WORD_TIMES_NOT_ALLOWED` | `TIEMPOS_SIN_ORIGEN` |
| `WORD_TIMES_MISMATCH` | `TIEMPOS_GRABACION` |
| `PHRASES_JOINED` | `FRASES_JUNTAS` |
| `PHRASE_SPLIT` | `FRASE_PARTIDA` |
| `SPEECH_RATES_DIFFER` | `RITMOS_DISTINTOS` |
| `PHRASE_CUTS_UNCERTAIN` | `CORTES_DUDOSOS` |
| `RECORDING_MISSING` | `GRABACION_FALTA` |
| `RECORDING_DUPLICATE` | `GRABACION_REPETIDA` |
| `RECORDING_UNREADABLE` | `GRABACION_ILEGIBLE` |
| `RECORDING_SILENT` | `GRABACION_MUDA` |
| `RECORDING_TOO_LONG` | `GRABACION_LARGA` |
| `RECORDING_CHANGED` | `GRABACION_MODIFICADA` |
| `RECORDING_UNUSED` | `GRABACION_SIN_USO` |
| `MUSIC_MISSING` | `MUSICA_FALTA` |
| `MUSIC_DUPLICATE` | `MUSICA_REPETIDA` |
| `MUSIC_UNREADABLE` | `MUSICA_ILEGIBLE` |
| `MUSIC_SILENT` | `MUSICA_MUDA` |
| `MUSIC_TOO_LONG` | `MUSICA_LARGA` |
| `MUSIC_TOO_SHORT` | `MUSICA_CORTA` |
| `MUSIC_CHANGED` | `MUSICA_MODIFICADA` |
| `MUSIC_REPEATS_OFTEN` | `MUSICA_REPITE_MUCHO` |
| `SPEECH_RATE_UNUSUAL` | `RITMO_DUDOSO` |
| `FOLDER_MISSING` | `CARPETA_FALTA` |
| `FILE_MISSING` | `ARCHIVO_FALTA` |
| `JSON_INVALID` | `JSON_INVALIDO` |
| `OUTPUT_PATH_IS_FILE` | `DESTINO_ES_ARCHIVO` |
| `FOLDER_NOT_EMPTY` | `FOLDER_NOT_EMPTY` |
| `FOLDER_IS_FILE` | `FOLDER_IS_FILE` |
| `FOLDER_IS_LINK` | `FOLDER_IS_LINK` |
| `FOLDER_PATH_INVALID` | `FOLDER_PATH_INVALID` |
| `FOLDER_NOT_WRITABLE` | `FOLDER_NOT_WRITABLE` |
| `VIDEO_FPS` | `VIDEO_FPS` |
| `TRACKS_INVALID` | `PISTAS_INVALIDAS` |
| `VIDEO_FORMAT` | `VIDEO_FORMATO` |
| `VIDEO_ASPECT` | `VIDEO_ASPECTO` |
| `VIDEO_TRANSFORMED` | `VIDEO_RECORTADO` |
| `AUDIO_FORMAT` | `AUDIO_FORMATO` |
| `VIDEO_COLOR` | `VIDEO_COLOR` |
| `TRACK_TIMING` | `PISTA_TIEMPO` |
| `VIDEO_FRAME_COUNT` | `VIDEO_CUADROS` |
| `TRACK_TIMESTAMP` | `PISTA_PTS` |
| `TRACK_LENGTH` | `PISTA_FIN` |
| `LOUDNESS_INVALID` | `VOLUMEN_INVALIDO` |
| `MIX_NOT_MEASURABLE` | `MEZCLA_INMEDIBLE` |
| `LOUDNESS_UNREACHABLE` | `VOLUMEN_INALCANZABLE` |
| `PEAK_TOO_HIGH` | `PICO_ALTO` |
| `SYNC_SOUND_AMBIGUOUS` | `RAFAGA_AMBIGUA` |
| `BRIGHTNESS_INCOMPLETE` | `LUMINANCIA_INCOMPLETA` |
| `SYNC_MARKS_INVALID` | `MARCAS_INVALIDAS` |
| `SYNC_INVALID` | `SINCRONIA_INVALIDA` |
| `TIMELINE_MISMATCH` | `LINEA_AJENA` |
| `SIGNATURES_MISMATCH` | `FIRMAS_AJENAS` |
| `MIX_MISMATCH` | `MEZCLA_AJENA` |
| `AUDIO_SAMPLE_COUNT` | `AUDIO_MUESTRAS` |
| `VIDEO_MISMATCH` | `VIDEO_AJENO` |
| `VIDEO_CHANGED` | `VIDEO_MODIFICADO` |
| `NOT_ENOUGH_MEMORY` | `MEMORIA_INSUFICIENTE` |
| `LOCK_BUSY` | `CANDADO_OCUPADO` |
| `FILE_CHANGED` | `ARCHIVO_MODIFICADO` |
| `ENCODED_VIDEO_MISSING` | `CANDIDATO_AUSENTE` |
| `APPROVAL_INCOMPLETE` | `INDICADOR_INCOMPLETO` |
| `SIGNATURE_INCOMPLETE` | `FIRMA_INCOMPLETA` |
| `SIGNATURE_TOO_LONG` | `FIRMA_LARGO` |
| `SIGNATURE_INVALID` | `FIRMA_INVALIDA` |
| `PICTURE_FRAME_COUNT` | `IMAGEN_CANTIDAD` |
| `PICTURE_DIFFERS` | `IMAGEN_DETALLE` |
| `PICTURE_ORDER` | `IMAGEN_ORDEN` |
| `AUDIO_BAND_CHANGED` | `AUDIO_BANDA` |
| `PHRASE_AMBIGUOUS` | `FRASE_AMBIGUA` |
| `PHRASE_SHIFTED` | `FRASE_CORRIDA` |
| `PHRASE_INCOMPLETE` | `FRASE_INCOMPLETA` |
| `CANCELED` | `CANCELADO` |
| `UNEXPECTED` | `INESPERADO` |
| `TIMEOUT_INVALID` | `PLAZO_INVALIDO` |
| `BUFFER_SIZE_INVALID` | `BLOQUE_INVALIDO` |
| `PROGRAM_MISSING` | `PROGRAMA_AUSENTE` |
| `ENCODER_MISSING` | `ENCODER_AUSENTE` |
| `TIMED_OUT` | `PLAZO_VENCIDO` |
| `PROCESS_FAILED` | `PROCESO_FALLIDO` |
| `INPUT_NOT_COPYABLE` | `ENTRADA_NO_COPIABLE` |
| `OUTPUT_FOLDER_REQUIRED` | `TRABAJO_FALTA` |
| `FONT_MISSING` | `LETRA_FALTA` |
| `FONT_UNREADABLE` | `LETRA_ILEGIBLE` |
| `FONT_TOO_LARGE` | `LETRA_PESADA` |
| `COLOR_LOW_CONTRAST` | `COLOR_SIN_CONTRASTE` |
| `COLOR_TOO_SIMILAR` | `COLOR_IGUAL` |
| `HIGHLIGHT_TEXT_NOT_FOUND` | `DESTACADO_NO_ENCONTRADO` |
| `POSITION_OUTSIDE_SAFE_AREA` | `LUGAR_FUERA` |
| `TITLE_WITH_CAPTIONS` | `TITULO_CON_SUBTITULOS` |
| `SPEECH_WITHOUT_CAPTION` | `VOZ_SIN_SUBTITULO` |
| `TOO_MANY_DECIMALS` | `DECIMALES_DE_MAS` |
| `NUMBER_NOT_RECOGNIZED` | `NUMERO_SIN_RECONOCER` |
| `SPOKEN_NOT_FOUND` | `DICE_NO_ENCONTRADO` |
| `SPOKEN_REPEATED` | `DICE_REPETIDO` |
| `NUMBER_WITH_CAPTIONS` | `NUMERO_CON_SUBTITULOS` |
| `NO_TIME_TO_COUNT_UP` | `CUENTA_SIN_LUGAR` |
| `BUNDLED_FONT_MISSING` | `FUENTE_FALTA` |
| `BUNDLED_FONT_CHANGED` | `FUENTE_INVALIDA` |
| `BUNDLED_FONT_INCOMPATIBLE` | `FUENTE_INCOMPATIBLE` |
| `BUNDLED_FONT_NOT_LOADED` | `FUENTE_REGISTRO` |
| `MARGINS_MISSING` | `ZONA_FALTA` |
| `MARGINS_TOO_LARGE` | `ZONA_VACIA` |
| `OUTPUT_DUPLICATE` | `SALIDA_REPETIDA` |
| `SCENE_DUPLICATE` | `ESCENA_REPETIDA` |
| `WORD_TIMES_INVALID` | `TIEMPOS_TOMA` |
| `GLYPH_MISSING` | `GLIFO_FALTA` |
| `SCENE_TOO_SHORT` | `VENTANA_CORTA` |
| `PAUSE_WITH_DURATION` | `PAUSA_CON_VENTANA` |
| `TRIM_WITHOUT_DURATION` | `RECORTE_SIN_VENTANA` |
| `DURATION_MISSING` | `VENTANA_FALTA` |
| `CAPTIONS_WITHOUT_VOICE` | `SUBTITULOS_SIN_VOZ` |
| `TAKE_DUPLICATE` | `TOMA_REPETIDA` |
| `TAKE_UNKNOWN` | `TOMA_DESCONOCIDA` |
| `PHRASE_MISMATCH` | `FRASE_EQUIVOCADA` |
| `VOICE_TOO_LONG` | `VOZ_NO_ENTRA` |
| `FIELD_MISSING` | `CAMPO_FALTA` |
| `FIELD_UNKNOWN` | `CAMPO_DESCONOCIDO` |
| `TYPE_INVALID` | `TIPO_INVALIDO` |
| `VALUE_INVALID` | `VALOR_INVALIDO` |
| `FORMAT_INVALID` | `PATRON_INVALIDO` |
| `VALUE_OUT_OF_RANGE` | `LIMITE_INVALIDO` |
| `STRUCTURE_INVALID` | `ESTRUCTURA_INVALIDA` |
| `ANCHOR_MISPLACED` | `ANCLA_FUERA_DE_LUGAR` |
| `SCHEMA_OPEN` | `ESQUEMA_ABIERTO` |
| `MODULE_NAME_MISMATCH` | `NOMBRE_DISTINTO` |
| `LAYER_NOT_DRAWN` | `CAPA_SIN_DIBUJO` |
| `ANCHOR_INVALID` | `ANCLA_INVALIDA` |
| `ANCHOR_TRIMMED` | `ANCLA_RECORTADA` |
| `ANCHOR_NOT_FOUND` | `ANCLA_NO_ENCONTRADA` |
| `EVENT_OUTSIDE_SCENE` | `EVENTO_FUERA_DE_ESCENA` |
| `EVENTS_OUT_OF_ORDER` | `TIEMPOS_DESORDENADOS` |
| `LAYOUT_MISSING` | `COMPOSICION_FALTA` |
| `WORD_WITHOUT_FRAME` | `PALABRA_SIN_CUADRO` |
| `TOTAL_MISMATCH` | `TOTAL_INCORRECTO` |
| `HIGHLIGHT_INVALID` | `ENFASIS_INVALIDO` |
| `CAPTIONS_MISMATCH` | `BLOQUES_NO_COINCIDEN` |
| `CAPTION_TIMES_INVALID` | `TIEMPOS_BLOQUE` |
| `CAPTION_SPANS_TAKES` | `BLOQUE_CRUZA_TOMAS` |
| `HIGHLIGHT_WITHOUT_TIME` | `ENFASIS_SIN_TIEMPO` |
| `HIGHLIGHT_OUTSIDE_CAPTION` | `ENFASIS_FUERA_DE_BLOQUE` |
| `HIGHLIGHT_NOT_FOUND` | `ENFASIS_NO_ENCONTRADO` |
| `TEXT_DRAWN_DIRECTLY` | `TEXTO_POR_OTRO_CAMINO` |
| `TEXT_ID_INVALID` | `ID_DE_TEXTO` |
| `TEXT_TOO_SMALL` | `TEXTO_CHICO` |
| `TOO_MANY_LINES` | `BLOQUE_NO_ENTRA` |
| `OVERLAP` | `SOLAPE` |
| `TEXT_OUTSIDE_SAFE_AREA` | `TEXTO_DESBORDA` |
| `TEXT_ON_PICTURE_EDGE` | `TEXTO_SOBRE_BORDE` |
| `RESTORE_WITHOUT_SAVE` | `RESTORE_SIN_SAVE` |
| `SAVE_WITHOUT_RESTORE` | `SAVE_SIN_RESTORE` |
| `TEXT_DISTORTED` | `ESCALA_DESPAREJA` |
| `TEXT_NOT_DECLARED` | `TEXTO_SIN_DECLARAR` |
| `TEXT_BOX_MISMATCH` | `CAJA_DISTINTA` |
| `TEXT_NOT_DRAWN` | `TEXTO_NO_DIBUJADO` |
| `TEXT_NOT_VISIBLE` | `TEXTO_NO_SE_VE` |
| `CAPTION_FAR_FROM_VOICE` | `BLOQUE_LEJOS_DE_LA_VOZ` |
| `VERSION_NOT_TESTED` | `VERSION_NO_PROBADA` |
| `LOCK_RECOVERED` | `CANDADO_RECUPERADO` |
| `APPROVAL_UNREADABLE` | `INDICADOR_ILEGIBLE` |
| `RUN_MISSING` | `CORRIDA_AUSENTE` |
| `ORDER_NOT_CHECKED` | `ORDEN_SIN_VERIFICAR` |
| `CLEANUP_FAILED` | `LIMPIEZA_FALLIDA` |

## Data of each problem

The last column says where each name goes: in the problem itself, or inside another field of it. The data of the schema validator, such as `allowedValues` and `additionalProperty`, have the same name in both.

<!-- table: data fields -->

| English | Old | Where |
|---|---|---|
| `output` | `salida` | error |
| `setAside` | `apartado` | error |
| `scene` | `escena` | error |
| `field` | `campo` | error |
| `take` | `toma` | error, `slowest`, `fastest`, `places` |
| `phraseNumber` | `numero` | error, `slowest`, `fastest`, `places` |
| `second` | `segundo` | error, `slowest`, `fastest`, `places` |
| `phraseStart` | `comienzo` | error, `slowest`, `fastest`, `places` |
| `frame` | `cuadro` | error |
| `image` | `imagen` | error |
| `format` | `formato` | error |
| `file` | `archivo` | error |
| `files` | `archivos` | error |
| `path` | `ruta` | error |
| `outputPath` | `destino` | error |
| `width` | `ancho` | error |
| `height` | `alto` | error |
| `minWidth` | `minAncho` | error |
| `minHeight` | `minAlto` | error |
| `percent` | `porcentaje` | error |
| `mode` | `modo` | error |
| `motion` | `movimiento` | error |
| `fixes` | `remedios` | error |
| `characters` | `letras` | error, `fixes` |
| `fits` | `entran` | error |
| `firstWordTooLong` | `larga` | error |
| `fewerWords` | `bajar` | error |
| `canSplit` | `partible` | error |
| `with` | `con` | error |
| `lines` | `lineas` | error |
| `maximum` | `maximo` | error |
| `minimum` | `minimo` | error |
| `word` | `palabra` | error |
| `expectedWord` | `esperada` | error |
| `foundWord` | `actual` | error |
| `anchor` | `ancla` | error |
| `module` | `modulo` | error |
| `block` | `bloque` | error |
| `value` | `valor` | error |
| `spoken` | `dicho` | error |
| `part` | `trozo` | error |
| `in` | `en` | error |
| `phraseNumbers` | `numeros` | error |
| `nextPhraseNumber` | `numeroSiguiente` | error |
| `nextTake` | `siguiente` | error |
| `otherPhrase` | `otra` | error |
| `slowest` | `lenta` | error |
| `fastest` | `rapida` | error |
| `expectedCount` | `esperadas` | error |
| `foundCount` | `encontradas` | error |
| `places` | `lugares` | error, `fixes` |
| `missing` | `faltan` | error |
| `rate` | `ritmo` | error |
| `from` | `desde` | error |
| `to` | `hasta` | error |
| `musicSeconds` | `dura` | error |
| `each` | `cada` | error |
| `repeats` | `veces` | error |
| `megabytes` | `pesa` | error |
| `atMost` | `tope` | error |
| `outline` | `contorno` | error |
| `contrast` | `contraste` | error |
| `other` | `otro` | error |
| `position` | `lugar` | error |
| `track` | `pista` | error |
| `start` | `inicio` | error |
| `duration` | `duracion` | error |
| `end` | `fin` | error |
| `canBeEnd` | `final` | error |
| `target` | `objetivo` | error |
| `tolerance` | `margen` | error |
| `peak` | `pico` | error |
| `best` | `mejor` | error |
| `mark` | `marca` | error |
| `samples` | `muestra` | error |
| `sceneSamples` | `muestras` | error |
| `shift` | `desfase` | error |
| `program` | `programa` | error |
| `step` | `paso` | error |
| `stage` | `etapa` | error |
| `reason` | `motivo` | error |
| `line` | `linea` | error |
| `column` | `columna` | error |
| `expectedType` | `tipo` | error |
| `options` | `opciones` | error |
| `allowed` | `limite` | error |
| `alternatives` | `alternativas` | error |
| `blind` | `ciegos` | error |
| `uncertain` | `dudosos` | error |
| `scenes` | `escenas` | error |
| `length` | `largo` | error |
| `sceneDuration` | `ventana` | error |
| `voice` | `voz` | error |
| `after` | `despues` | error |
| `together` | `juntos` | error |
| `punctuation` | `puntuacion` | error |
| `verdicts` | `veredictos` | error |
| `name` | `nombre` | error |
| `framesAway` | `corridos` | error |
| `expected` | `esperado` | error |
| `frames` | `cuadros` | error |
| `aspect` | `aspecto` | error |
| `text` | `texto` | error |
| `customFont` | `letra` | error |
| `seconds` | `segundos` | error |
| `lastFrameAt` | `ultimo` | error |
| `list` | `lista` | error |
| `where` | `donde` | error |
| `speed` | `velocidad` | `fixes` |
