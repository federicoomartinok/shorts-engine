# Engine errors and warnings

Use `codigo` for decisions and `ingles` for display. The original message is in
`message` on an Error and `mensaje` on each entry of its ordered `errores` list.
Entries include context such as `escena`, `campo`, `cuadro` or `toma` when available.
The first entry sets the error code. Multiple errors also show a count in English.

## Project folder (command only)

`CARPETA_FALTA`, `ARCHIVO_FALTA`, `JSON_INVALIDO`, `DESTINO_ES_ARCHIVO`

`FOLDER_NOT_EMPTY`, `FOLDER_IS_FILE`, `FOLDER_IS_LINK`, `FOLDER_PATH_INVALID`, `FOLDER_NOT_WRITABLE`

The last five are about `shorts-engine init <folder>`, which only writes in a new or empty folder. Not released yet: 0.4.0 does not have this command.

## Image files

`IMAGEN_FALTA`, `IMAGEN_REPETIDA` (command only), `IMAGEN_ILEGIBLE`, `IMAGEN_GRANDE`, `IMAGEN_CHICA`, `REGION_FALTA`, `REGION_INVALIDA`, `REGION_FUERA`, `REGION_TAPADA`, `MOVIMIENTO_SIN_LLENA`, `MOVIMIENTO_EN_CLIP`

The engine accepts complete PNG, JPEG and WebP files up to 64 megapixels.

## Video clips

`CLIP_FALTA`, `CLIP_REPETIDO` (command only), `CLIP_ILEGIBLE`, `CLIP_HDR`, `CLIP_CHICO`, `CLIP_CORTO`, `CLIP_MODIFICADO`, `PLANOS_DESORDENADOS`, `RECORTE_INVALIDO`

A clip is read with FFprobe when the script is checked and decoded with FFmpeg when it is drawn. Its sound is not used.
The length check compares what each shot needs (`inicio` plus its length times `velocidad`) with the length of the clip.

The size error gives the minimum size at the same aspect ratio when fitting or filling the frame would require more than 2× enlargement.
Each error identifies the scene and image. For duplicate names keep one supported file.
The four region codes are about `proteger`: missing with `llena`, outside the image or without size, partly outside the safe area, or covered by the text the error names.
When that text is a title or the question of `cierre`, the error lists only changes the engine tried on that scene and that pass the layout checks. Not released yet: 0.4.0 does not list them.
The last two are about `movimiento`: the format shows the whole image, and it needs `llena`; or it was set on a clip, and it only works with images.

## Style

`LETRA_FALTA`, `LETRA_ILEGIBLE`, `LETRA_PESADA`, `COLOR_SIN_CONTRASTE`, `COLOR_IGUAL`, `LUGAR_FUERA`

The contrast error compares `texto` and `resaltado` with `contorno` and asks for 4.5 or more.
The equal color error means the highlighted word would not stand out from the rest. A character your font lacks gets the same error as with the bundled font.

The caption height error gives the lowest and highest percentage where every caption of the video fits.

## Titles and numbers

`DICE_NO_ENCONTRADO`, `DECIMALES_DE_MAS`

The second one is about a `dato` number with more than 3 decimal places and no `decimales`.

These are warnings:

- `VOZ_SIN_SUBTITULO`: the voice says something that is not in the title while the title is on screen, so its captions are shown at the same time.
- `TITULO_CON_SUBTITULOS`: a title that stays shares the screen with the captions.
- `NUMERO_SIN_RECONOCER`: the engine could not tell which words say the number of a `dato`, so the caption stays. Write them in `dice`.
- `DICE_REPETIDO`: the words in `dice` are said more than once while the number is on screen, so the caption stays. Copy more words, such as the unit.
- `NUMERO_CON_SUBTITULOS`: the number of a `dato` with no `en` enters when the voice says it and leaves when the voice moves on, but never before 0.6 seconds. Here other words are said in that time, so the number and their captions are seen together for a moment.
- `CUENTA_SIN_LUGAR`: the voice says the number too soon to count up to it.

## Voice recordings

`GRABACION_FALTA`, `GRABACION_REPETIDA` (command only), `GRABACION_ILEGIBLE`, `GRABACION_MUDA`, `GRABACION_LARGA`, `GRABACION_MODIFICADA`

- `GRABACION_SIN_FRASES` means the script has no phrases for the recording. Remove it or add phrases to `voz`.
- `FUENTES_DE_VOZ` means you need to keep just one recording or the `voz/` folder. In the API choose either `grabacion` or `voces`.
- For `FRASES_JUNTAS`, check that you said both phrases with a second between them. For `FRASE_PARTIDA`, remove repeats or long pauses inside the phrase. `CORTES_DUDOSOS` means the engine cannot locate the problem safely. Any suggested locations are tentative. For `RITMOS_DISTINTOS`, listen to the fastest and slowest phrases and compare them with the script. Check the order and pauses or use one file per take in `voz/`.
- For `TIEMPOS_SIN_ORIGEN`, remove `palabras.json` or switch to separate files. For `TIEMPOS_GRABACION`, delete or fix that take's entry. The last word must reach within 50 ms of the end of speech and cannot go past the file. To trim on purpose use `ventana` and `recortarVoz`.

Two of these are warnings: `GRABACION_SIN_USO` (a recording no take uses) and
`RITMO_DUDOSO` (letters per second of speech outside 4 to 28).

## Background music

`MUSICA_FALTA`, `MUSICA_REPETIDA` (command only), `MUSICA_ILEGIBLE`, `MUSICA_MUDA`, `MUSICA_LARGA`, `MUSICA_CORTA`, `MUSICA_MODIFICADA`

`MUSICA_REPITE_MUCHO` is a warning: the video is longer than the music and the same stretch would repeat more often than every 4 s. Use a longer file or lower `audio.musica.desde`.

## Inputs, fonts and safe areas

`ENTRADA_NO_COPIABLE`, `TRABAJO_FALTA`, `FUENTE_FALTA`, `FUENTE_INVALIDA`, `FUENTE_INCOMPATIBLE`, `FUENTE_REGISTRO`, `ZONA_FALTA`, `ZONA_VACIA`

## Scenes and speech

`SALIDA_REPETIDA`, `ESCENA_REPETIDA`, `TIEMPOS_TOMA`, `GLIFO_FALTA`, `VENTANA_CORTA`, `PAUSA_CON_VENTANA`, `RECORTE_SIN_VENTANA`, `VENTANA_FALTA`, `SUBTITULOS_SIN_VOZ`, `TOMA_REPETIDA`, `TOMA_DESCONOCIDA`, `FRASE_EQUIVOCADA`, `VOZ_NO_ENTRA`

## Input fields

`CAMPO_FALTA`, `CAMPO_DESCONOCIDO`, `TIPO_INVALIDO`, `VALOR_INVALIDO`, `PATRON_INVALIDO`, `LIMITE_INVALIDO`, `ESTRUCTURA_INVALIDA`, `NAME_CONFLICT`

`FILES_NOT_USED` is a warning: a project with `escenas.json` also has files with the English names, such as `voice.wav` or `images/`, and they are not read.

## Animation modules

`ANCLA_FUERA_DE_LUGAR`, `ESQUEMA_ABIERTO`, `NOMBRE_DISTINTO`, `CAPA_SIN_DIBUJO`

## Timing and verdicts

`ANCLA_INVALIDA`, `ANCLA_RECORTADA`, `ANCLA_NO_ENCONTRADA`, `EVENTO_FUERA_DE_ESCENA`, `TIEMPOS_DESORDENADOS`, `COMPOSICION_FALTA`, `PALABRA_SIN_CUADRO`, `TOTAL_INCORRECTO`

## Captions

`ENFASIS_INVALIDO`, `BLOQUES_NO_COINCIDEN`, `TIEMPOS_BLOQUE`, `BLOQUE_CRUZA_TOMAS`, `ENFASIS_SIN_TIEMPO`, `ENFASIS_FUERA_DE_BLOQUE`, `ENFASIS_NO_ENCONTRADO`

## Drawing

`TEXTO_POR_OTRO_CAMINO`, `ID_DE_TEXTO`, `TEXTO_CHICO`, `BLOQUE_NO_ENTRA`, `SOLAPE`, `TEXTO_DESBORDA`, `TEXTO_SOBRE_BORDE`, `RESTORE_SIN_SAVE`, `SAVE_SIN_RESTORE`, `ESCALA_DESPAREJA`, `TEXTO_SIN_DECLARAR`, `CAJA_DISTINTA`, `TEXTO_NO_DIBUJADO`, `TEXTO_NO_SE_VE`, `DESTACADO_NO_ENCONTRADO`

The code ending in SOBRE_BORDE is about an image or clip that is lower than the frame: a text ends up across its edge, or closer than 30 px to it, half over the picture and half over the blurred fill. The engine moves the image to avoid this, so it only happens when no place works, usually because a text has a `lugar` of its own. Use `modo: "llena"`, crop the image with `recorte`, or move the text.

## Warnings

`VERSION_NO_PROBADA` warns about an untested or unreadable FFmpeg or FFprobe version. The engine continues after the warning callback completes.

`BLOQUE_LEJOS_DE_LA_VOZ`, `CANDADO_RECUPERADO`, `INDICADOR_ILEGIBLE`, `CORRIDA_AUSENTE`, `LIMPIEZA_FALLIDA`, `ORDEN_SIN_VERIFICAR`

The last one means the order of the frames could not be fully checked in part of a scene with movement. Either the image changes too little there, or it repeats or changes in a way that could hide a freeze or a delay, even if it changes a lot. Parts where the limits on how much a picture may differ would reject the wrong frame anyway are not counted. That is checked up to 30 frames away, and never more than one second. A render gives one warning per output, with the total seconds, the scenes and the first parts; the report lists every part. Watch those parts before publishing. With real video clips this is expected in most scenes: the check covers only part of a clip.

## Cancellation and unexpected failures

Cancellation gives `CANCELADO` with name `AbortError` and the signal reason in `cause`.
For `INESPERADO`, `cause` holds the original failure. Errors thrown by callers in
progress or warning callbacks pass through unchanged. Cleanup warnings cannot
change an already decided result.

## Tools and processes

`PLAZO_INVALIDO`, `BLOQUE_INVALIDO`, `PROGRAMA_AUSENTE`, `ENCODER_AUSENTE`, `PLAZO_VENCIDO`, `PROCESO_FALLIDO`

Process failures can include `pid` and `detalle` (the last lines of tool diagnostics).
Keep this technical output separate from the English guidance.

## Lock, memory and publication

`MEMORIA_INSUFICIENTE`, `CANDADO_OCUPADO`, `ARCHIVO_MODIFICADO`, `CANDIDATO_AUSENTE`, `INDICADOR_INCOMPLETO`

## Picture and sound references

`FIRMA_INCOMPLETA`, `FIRMA_LARGO`, `FIRMA_INVALIDA`, `IMAGEN_CANTIDAD`, `IMAGEN_DETALLE`, `IMAGEN_ORDEN`, `FRASE_AMBIGUA`, `FRASE_CORRIDA`, `FRASE_INCOMPLETA`

`AUDIO_BANDA` means video compression changed the sound. Your recording is fine. Use FFmpeg 9.1. If you already do, report this error.

## Audio mixing

`MEZCLA_INMEDIBLE` means the engine could not measure the signal. Check for silence or very low levels.

`VOLUMEN_INALCANZABLE` reports the measured and requested LUFS when the mix still misses by more than 1 LU after three attempts. Lower the target or record with fewer peaks.

## Output verification

`VIDEO_FPS`, `PISTAS_INVALIDAS`, `VIDEO_FORMATO`, `VIDEO_ASPECTO`, `VIDEO_RECORTADO`, `AUDIO_FORMATO`, `VIDEO_COLOR`, `PISTA_TIEMPO`, `VIDEO_CUADROS`, `PISTA_PTS`, `PISTA_FIN`

`VOLUMEN_INVALIDO`, `PICO_ALTO`, `RAFAGA_AMBIGUA`, `LUMINANCIA_INCOMPLETA`, `MARCAS_INVALIDAS`, `SINCRONIA_INVALIDA`

`LINEA_AJENA`, `FIRMAS_AJENAS`, `MEZCLA_AJENA`, `AUDIO_MUESTRAS`, `VIDEO_AJENO`, `VIDEO_MODIFICADO`
