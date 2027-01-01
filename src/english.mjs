// What the English entry (src/api.mjs) gives back and takes, by its name in the engine: codes, options,
// events, stages, results and the data of errors. Each name has one line, the Spanish one first. A name
// alone is the same in both, and = separates names with spaces. Scripts have their own names, in src/names.mjs.
import { ANIMATIONS, MUSIC, STYLE, keyOf, list, map, words } from './names.mjs'

// Every list, for the test that looks for repeated names.
export const tables=[]
const table=text=>{
  const rows=text.split(/[\n,]/).map(line=>line.trim()).filter(Boolean)
    .map(line=>line.split(line.includes('=') ? / *= */ : ' ')).map(([spanish,english=spanish])=>[spanish,english])
  tables.push(rows)
  return Object.fromEntries(rows.map(([spanish,english])=>[english,spanish]))
}
const fields=(text,inside={})=>({names:table(text),inside})
const oneOf=text=>words(table(text))

export const CODES=oneOf(`
  NAME_CONFLICT
  FILES_NOT_USED
  IMAGEN_FALTA IMAGE_MISSING
  IMAGEN_REPETIDA IMAGE_DUPLICATE
  IMAGEN_ILEGIBLE IMAGE_UNREADABLE
  IMAGEN_CHICA IMAGE_TOO_SMALL
  REGION_FALTA PROTECT_MISSING
  REGION_INVALIDA PROTECT_INVALID
  REGION_FUERA PROTECT_OUTSIDE_SAFE_AREA
  REGION_TAPADA PROTECT_COVERED
  MOVIMIENTO_SIN_LLENA MOTION_NEEDS_FILL
  MOVIMIENTO_EN_CLIP MOTION_ON_CLIP
  IMAGEN_GRANDE IMAGE_TOO_LARGE
  CLIP_FALTA CLIP_MISSING
  CLIP_REPETIDO CLIP_DUPLICATE
  CLIP_ILEGIBLE CLIP_UNREADABLE
  CLIP_HDR
  CLIP_CHICO CLIP_TOO_SMALL
  CLIP_CORTO CLIP_TOO_SHORT
  CLIP_MODIFICADO CLIP_CHANGED
  PLANOS_DESORDENADOS SHOTS_OUT_OF_ORDER
  RECORTE_INVALIDO CROP_INVALID
  GRABACION_SIN_FRASES RECORDING_WITHOUT_PHRASES
  FUENTES_DE_VOZ VOICE_SOURCES_CONFLICT
  TIEMPOS_SIN_ORIGEN WORD_TIMES_NOT_ALLOWED
  TIEMPOS_GRABACION WORD_TIMES_MISMATCH
  FRASES_JUNTAS PHRASES_JOINED
  FRASE_PARTIDA PHRASE_SPLIT
  RITMOS_DISTINTOS SPEECH_RATES_DIFFER
  CORTES_DUDOSOS PHRASE_CUTS_UNCERTAIN
  GRABACION_FALTA RECORDING_MISSING
  GRABACION_REPETIDA RECORDING_DUPLICATE
  GRABACION_ILEGIBLE RECORDING_UNREADABLE
  GRABACION_MUDA RECORDING_SILENT
  GRABACION_LARGA RECORDING_TOO_LONG
  GRABACION_MODIFICADA RECORDING_CHANGED
  GRABACION_SIN_USO RECORDING_UNUSED
  MUSICA_FALTA MUSIC_MISSING
  MUSICA_REPETIDA MUSIC_DUPLICATE
  MUSICA_ILEGIBLE MUSIC_UNREADABLE
  MUSICA_MUDA MUSIC_SILENT
  MUSICA_LARGA MUSIC_TOO_LONG
  MUSICA_CORTA MUSIC_TOO_SHORT
  MUSICA_MODIFICADA MUSIC_CHANGED
  MUSICA_REPITE_MUCHO MUSIC_REPEATS_OFTEN
  RITMO_DUDOSO SPEECH_RATE_UNUSUAL
  CARPETA_FALTA FOLDER_MISSING
  ARCHIVO_FALTA FILE_MISSING
  JSON_INVALIDO JSON_INVALID
  DESTINO_ES_ARCHIVO OUTPUT_PATH_IS_FILE
  FOLDER_NOT_EMPTY
  FOLDER_IS_FILE
  FOLDER_IS_LINK
  FOLDER_PATH_INVALID
  FOLDER_NOT_WRITABLE
  VIDEO_FPS
  PISTAS_INVALIDAS TRACKS_INVALID
  VIDEO_FORMATO VIDEO_FORMAT
  VIDEO_ASPECTO VIDEO_ASPECT
  VIDEO_RECORTADO VIDEO_TRANSFORMED
  AUDIO_FORMATO AUDIO_FORMAT
  VIDEO_COLOR
  PISTA_TIEMPO TRACK_TIMING
  VIDEO_CUADROS VIDEO_FRAME_COUNT
  PISTA_PTS TRACK_TIMESTAMP
  PISTA_FIN TRACK_LENGTH
  VOLUMEN_INVALIDO LOUDNESS_INVALID
  MEZCLA_INMEDIBLE MIX_NOT_MEASURABLE
  VOLUMEN_INALCANZABLE LOUDNESS_UNREACHABLE
  PICO_ALTO PEAK_TOO_HIGH
  RAFAGA_AMBIGUA SYNC_SOUND_AMBIGUOUS
  LUMINANCIA_INCOMPLETA BRIGHTNESS_INCOMPLETE
  MARCAS_INVALIDAS SYNC_MARKS_INVALID
  SINCRONIA_INVALIDA SYNC_INVALID
  LINEA_AJENA TIMELINE_MISMATCH
  FIRMAS_AJENAS SIGNATURES_MISMATCH
  MEZCLA_AJENA MIX_MISMATCH
  AUDIO_MUESTRAS AUDIO_SAMPLE_COUNT
  VIDEO_AJENO VIDEO_MISMATCH
  VIDEO_MODIFICADO VIDEO_CHANGED
  MEMORIA_INSUFICIENTE NOT_ENOUGH_MEMORY
  CANDADO_OCUPADO LOCK_BUSY
  ARCHIVO_MODIFICADO FILE_CHANGED
  CANDIDATO_AUSENTE ENCODED_VIDEO_MISSING
  INDICADOR_INCOMPLETO APPROVAL_INCOMPLETE
  FIRMA_INCOMPLETA SIGNATURE_INCOMPLETE
  FIRMA_LARGO SIGNATURE_TOO_LONG
  FIRMA_INVALIDA SIGNATURE_INVALID
  IMAGEN_CANTIDAD PICTURE_FRAME_COUNT
  IMAGEN_DETALLE PICTURE_DIFFERS
  IMAGEN_ORDEN PICTURE_ORDER
  AUDIO_BANDA AUDIO_BAND_CHANGED
  FRASE_AMBIGUA PHRASE_AMBIGUOUS
  FRASE_CORRIDA PHRASE_SHIFTED
  FRASE_INCOMPLETA PHRASE_INCOMPLETE
  CANCELADO CANCELED
  INESPERADO UNEXPECTED
  PLAZO_INVALIDO TIMEOUT_INVALID
  BLOQUE_INVALIDO BUFFER_SIZE_INVALID
  PROGRAMA_AUSENTE PROGRAM_MISSING
  ENCODER_AUSENTE ENCODER_MISSING
  PLAZO_VENCIDO TIMED_OUT
  PROCESO_FALLIDO PROCESS_FAILED
  ENTRADA_NO_COPIABLE INPUT_NOT_COPYABLE
  TRABAJO_FALTA OUTPUT_FOLDER_REQUIRED
  LETRA_FALTA FONT_MISSING
  LETRA_ILEGIBLE FONT_UNREADABLE
  LETRA_PESADA FONT_TOO_LARGE
  COLOR_SIN_CONTRASTE COLOR_LOW_CONTRAST
  COLOR_IGUAL COLOR_TOO_SIMILAR
  DESTACADO_NO_ENCONTRADO HIGHLIGHT_TEXT_NOT_FOUND
  LUGAR_FUERA POSITION_OUTSIDE_SAFE_AREA
  TITULO_CON_SUBTITULOS TITLE_WITH_CAPTIONS
  VOZ_SIN_SUBTITULO SPEECH_WITHOUT_CAPTION
  DECIMALES_DE_MAS TOO_MANY_DECIMALS
  NUMERO_SIN_RECONOCER NUMBER_NOT_RECOGNIZED
  DICE_NO_ENCONTRADO SPOKEN_NOT_FOUND
  DICE_REPETIDO SPOKEN_REPEATED
  NUMERO_CON_SUBTITULOS NUMBER_WITH_CAPTIONS
  CUENTA_SIN_LUGAR NO_TIME_TO_COUNT_UP
  FUENTE_FALTA BUNDLED_FONT_MISSING
  FUENTE_INVALIDA BUNDLED_FONT_CHANGED
  FUENTE_INCOMPATIBLE BUNDLED_FONT_INCOMPATIBLE
  FUENTE_REGISTRO BUNDLED_FONT_NOT_LOADED
  ZONA_FALTA MARGINS_MISSING
  ZONA_VACIA MARGINS_TOO_LARGE
  SALIDA_REPETIDA OUTPUT_DUPLICATE
  ESCENA_REPETIDA SCENE_DUPLICATE
  TIEMPOS_TOMA WORD_TIMES_INVALID
  GLIFO_FALTA GLYPH_MISSING
  VENTANA_CORTA SCENE_TOO_SHORT
  PAUSA_CON_VENTANA PAUSE_WITH_DURATION
  RECORTE_SIN_VENTANA TRIM_WITHOUT_DURATION
  VENTANA_FALTA DURATION_MISSING
  SUBTITULOS_SIN_VOZ CAPTIONS_WITHOUT_VOICE
  TOMA_REPETIDA TAKE_DUPLICATE
  TOMA_DESCONOCIDA TAKE_UNKNOWN
  FRASE_EQUIVOCADA PHRASE_MISMATCH
  VOZ_NO_ENTRA VOICE_TOO_LONG
  CAMPO_FALTA FIELD_MISSING
  CAMPO_DESCONOCIDO FIELD_UNKNOWN
  TIPO_INVALIDO TYPE_INVALID
  VALOR_INVALIDO VALUE_INVALID
  PATRON_INVALIDO FORMAT_INVALID
  LIMITE_INVALIDO VALUE_OUT_OF_RANGE
  ESTRUCTURA_INVALIDA STRUCTURE_INVALID
  ANCLA_FUERA_DE_LUGAR ANCHOR_MISPLACED
  ESQUEMA_ABIERTO SCHEMA_OPEN
  NOMBRE_DISTINTO MODULE_NAME_MISMATCH
  CAPA_SIN_DIBUJO LAYER_NOT_DRAWN
  ANCLA_INVALIDA ANCHOR_INVALID
  ANCLA_RECORTADA ANCHOR_TRIMMED
  ANCLA_NO_ENCONTRADA ANCHOR_NOT_FOUND
  EVENTO_FUERA_DE_ESCENA EVENT_OUTSIDE_SCENE
  TIEMPOS_DESORDENADOS EVENTS_OUT_OF_ORDER
  COMPOSICION_FALTA LAYOUT_MISSING
  PALABRA_SIN_CUADRO WORD_WITHOUT_FRAME
  TOTAL_INCORRECTO TOTAL_MISMATCH
  ENFASIS_INVALIDO HIGHLIGHT_INVALID
  BLOQUES_NO_COINCIDEN CAPTIONS_MISMATCH
  TIEMPOS_BLOQUE CAPTION_TIMES_INVALID
  BLOQUE_CRUZA_TOMAS CAPTION_SPANS_TAKES
  ENFASIS_SIN_TIEMPO HIGHLIGHT_WITHOUT_TIME
  ENFASIS_FUERA_DE_BLOQUE HIGHLIGHT_OUTSIDE_CAPTION
  ENFASIS_NO_ENCONTRADO HIGHLIGHT_NOT_FOUND
  TEXTO_POR_OTRO_CAMINO TEXT_DRAWN_DIRECTLY
  ID_DE_TEXTO TEXT_ID_INVALID
  TEXTO_CHICO TEXT_TOO_SMALL
  BLOQUE_NO_ENTRA TOO_MANY_LINES
  SOLAPE OVERLAP
  TEXTO_DESBORDA TEXT_OUTSIDE_SAFE_AREA
  TEXTO_SOBRE_BORDE TEXT_ON_PICTURE_EDGE
  RESTORE_SIN_SAVE RESTORE_WITHOUT_SAVE
  SAVE_SIN_RESTORE SAVE_WITHOUT_RESTORE
  ESCALA_DESPAREJA TEXT_DISTORTED
  TEXTO_SIN_DECLARAR TEXT_NOT_DECLARED
  CAJA_DISTINTA TEXT_BOX_MISMATCH
  TEXTO_NO_DIBUJADO TEXT_NOT_DRAWN
  TEXTO_NO_SE_VE TEXT_NOT_VISIBLE
  BLOQUE_LEJOS_DE_LA_VOZ CAPTION_FAR_FROM_VOICE
  VERSION_NO_PROBADA VERSION_NOT_TESTED
  CANDADO_RECUPERADO LOCK_RECOVERED
  INDICADOR_ILEGIBLE APPROVAL_UNREADABLE
  CORRIDA_AUSENTE RUN_MISSING
  ORDEN_SIN_VERIFICAR ORDER_NOT_CHECKED
  LIMPIEZA_FALLIDA CLEANUP_FAILED
`)

export const OPTIONS=table(`palabras words, voces voices, grabacion recording, imagenes images, clips, musica music,
  modulos modules, trabajo outDir, candado lock, plazo timeout, ffmpeg, ffprobe, signal,
  alAvanzar onProgress, alAvisar onWarning`)

export const STAGES=oneOf(`chequeo = check, salida = output, ENTORNO ffmpeg = tools ffmpeg, ENTORNO ffprobe = tools ffprobe,
  decodificación = decode, medición = measure, normalización = normalize, medir mezcla = measure mix,
  corrección = correct mix, loudnorm, CODIFICADOR = encode, sondeo = inspect, volumen = check loudness,
  mezcla = check mix, marcas = check sync, firmas = check picture, clip`)
export const EVENT=fields('etapa stage, id, pid, tipo type, tp peak',{etapa:STAGES})
// Its other text, mensaje, is in Spanish.
export const WARNING={...fields('codigo code, escena scene, ingles message, numero phraseNumber',{codigo:CODES}),without:'mensaje'}

// What the data of an error holds. The fields of the schema validator keep their names.
const PHRASE='toma take, numero phraseNumber, segundo second, comienzo phraseStart'
export const ERROR_DATA=fields(`salida output, apartado setAside, escena scene, campo field, ${PHRASE}, cuadro frame, imagen image, clip,
  formato format, archivo file, archivos files, ruta path, destino outputPath, ancho width, alto height,
  minAncho minWidth, minAlto minHeight, porcentaje percent, modo mode, movimiento motion, remedios fixes,
  letras characters, entran fits, larga firstWordTooLong, bajar fewerWords, partible canSplit, con with,
  lineas lines, maximo maximum, minimo minimum, size, palabra word, esperada expectedWord, actual foundWord,
  ancla anchor, modulo module, bloque block, valor value, dicho spoken, trozo part, en in, numeros phraseNumbers,
  numeroSiguiente nextPhraseNumber, siguiente nextTake, otra otherPhrase, lenta slowest, rapida fastest,
  esperadas expectedCount, encontradas foundCount, lugares places, faltan missing, ritmo rate, desde from,
  hasta to, dura musicSeconds, cada each, veces repeats, pesa megabytes, tope atMost, color, contorno outline,
  contraste contrast, otro other, lugar position, pista track, inicio start, duracion duration, fin end,
  final canBeEnd, objetivo target, margen tolerance, pico peak, mejor best, marca mark, muestra samples,
  muestras sceneSamples, desfase shift, programa program, paso step, etapa stage, motivo reason, linea line,
  columna column, tipo expectedType, opciones options, limite allowed, alternativas alternatives, ciegos blind,
  dudosos uncertain, escenas scenes, largo length, ventana sceneDuration, voz voice, despues after,
  juntos together, puntuacion punctuation, veredictos verdicts, nombre name, corridos framesAway,
  esperado expected, cuadros frames, aspecto aspect, texto text, letra customFont, segundos seconds,
  ultimo lastFrameAt, lista list, donde where, extra, fps, id, pid, lufs, ms, n, k, j, i, f, rms, max, delta,
  bytes, pts, sx, sy, version, total, minItems, limit, comparison, missingProperty, additionalProperty,
  propertyName, type, allowedValues, allowedValue, pattern, multipleOf`,{
  etapa:STAGES,lenta:fields(PHRASE),rapida:fields(PHRASE),lugares:list(fields(PHRASE)),
  remedios:fields('lugares places, letras characters, velocidad speed')
})

// The texts that the engine draws. Those of a module brought by the user keep its own ids.
export const TEXT_IDS=table(`subtitulo caption, marcador score, sello stamp, fuente credit, titulo title, numero number,
  valor value, etiqueta label, detalle detail, texto text, pregunta question, opcion option, indicacion hint`)
const DRAWN_BY_ENGINE=['subtitulo','marcador','sello']
// For withNames: the names that only this entry has. written has the options that were given, by their name
// in the engine and as they were written.
export const namesOfEntry=()=>{
  const written=new Map()
  return {written,textId,option:spanish=>written.get(spanish)??keyOf(OPTIONS,spanish)}
}
export function textId(id,builtIn) {
  const [,name,rest]=/^([a-z]+)(-.*)?$/.exec(id)??[]
  const english=keyOf(TEXT_IDS,name)
  return english && (builtIn || DRAWN_BY_ENGINE.includes(name)) ? english+(rest??'') : id
}

const AREA='x0, y0, x1, y1'
const BOX=fields('x, y, ancho width, alto height')
const KINDS='subtitulo caption, credito credit, marcador score, sello stamp'
const LAYOUT_TEXT=fields(`id, clase kind, bloque group, texto text, desde startFrame, hasta endFrame,
  quieto stillFrame, letra fontSize, renglones lines, contorno outline, caja box`,{caja:BOX,
  clase:oneOf(KINDS+', titulo title, numero number, etiqueta label, detalle detail, texto text'),
  bloque:oneOf(KINDS+', principal main')})
const LAYOUT_SCENE=fields('id, desde startFrame, hasta endFrame, textos texts, imagenes images',{
  imagenes:list(fields(`fuente name, tipo type, modo mode, desde startFrame, hasta endFrame, velocidad speed,
    relleno blurredFill, caja box`,{caja:BOX,tipo:oneOf('imagen image, clip'),modo:oneOf('entera fit, llena fill')}))
})
const LAYOUT=fields('version, cuadro frame, zona safeArea, colores colors, escenas scenes, avisos warnings, etapas stages',{
  cuadro:fields('ancho width, alto height, fps, cuadros frames'),zona:fields(AREA),
  colores:fields('texto text, resaltado highlight, contorno outline'),avisos:list(WARNING),
  etapas:list(fields('nombre name, ms',{nombre:oneOf('chequeo check, render, verificacion verify')}))
})

const SPOKEN='muestra startSample, largo lengthSamples'
const SCENE=fields(`base baseSample, inicio startFrame, fin endFrame, duracion frames, muestras samples, id, anim,
  version, parametros params, voz voice, subtitulos captions, tiempos times, movimiento motion, bandas bands,
  bloque block, renglonesTitulo titleLines`,{
  voz:list(fields('toma take, palabras words, '+SPOKEN,{palabras:list(fields(SPOKEN))})),
  subtitulos:list(fields(`texto text, inicio startFrame, fin endFrame, renglones lines, maximo maxLines,
    enfasis highlight, ${SPOKEN}`,{enfasis:list(fields('palabra word, inicio startFrame, fin endFrame'))}))
})
const TIMES=fields('titulo title, entra in, sale out, cuenta countUp')
const TIMELINE=fields(`versionMotor engineVersion, huella inputHash, fuente font, fps, lufs,
  salida output, formato format, zona safeArea, cuadros frames, escenas scenes, eventos events, avisos warnings,
  marcas syncMarks, idioma language, estilo style, imagenes images, musica music, clips,
  centroSubtitulos captionsCenter, corrida run, hashAudio mixHash, hashFirmas signaturesHash, composicion layout`,{
  fuente:fields('ruta path, sha256, spdx, origen origin, propia custom'),zona:fields(AREA),
  eventos:list(fields('escena scene, valor value, cuadro frame',{valor:oneOf('CIERTO TRUE, FALSO FALSE, ?')})),
  estilo:STYLE,musica:{...MUSIC,names:{...MUSIC.names,sha256:'sha256'}},
  imagenes:map(fields('sha256, ancho width, alto height')),
  clips:map(fields(`sha256, ancho width, alto height, duracion duration, ultimo lastFrameAt, fps, estirado stretch,
    hueco gap, base timeBase, arranque startMicros, matriz colorMatrix, rango colorRange`))
})

const RANGES=list(fields(`inicio startFrame, fin endFrame, desde from, hasta to, segundos undetectedSeconds,
  escapan undetectedFrames, mas orMore`))
const ORDER=fields(`escena scene, comparados compared, sinComparar notCompared, ciegos blind, dudosos uncertain,
  escapan undetectedFrames, verificado checked`,{ciegos:RANGES,dudosos:RANGES,
  verificado:oneOf('todo = all, en parte = partly, nada = none')})
const REPORT=fields(`salida output, formato format, mp4, cuadros frames, lufs, pico peak, desvios offsets, bandas bands,
  imagen picture, orden order, segundos renderSeconds, segundosTotales totalSeconds, maxKiBNode,
  composicion layout`,{orden:list(ORDER)})
const OUTPUT=fields('id, mp4, sha256, informe report'), RESULT=fields('version, salidas outputs')

const within=(shape,inside)=>({...shape,inside:{...shape.inside,...inside}})
// The shapes of what check and render give back. A module brought by the user keeps its parameters, its
// times and the ids of its texts: isBuiltIn says if the scene with an id has a built-in animation.
export function results(modules,isBuiltIn) {
  const layout=within(LAYOUT,{escenas:list(scene=>within(LAYOUT_SCENE,
    {textos:list(within(LAYOUT_TEXT,{id:{convert:id=>textId(id,isBuiltIn(scene.id))}}))}))})
  return {
    timelines:list(within(TIMELINE,{composicion:layout,escenas:list(({anim})=>{
      const params=ANIMATIONS.paramsOf(modules,anim)
      return params ? within(SCENE,{anim:{convert:name=>ANIMATIONS.nameOf(modules,name)},parametros:params,tiempos:TIMES}) : SCENE
    })})),
    result:within(RESULT,{salidas:list(within(OUTPUT,{informe:within(REPORT,{composicion:layout})}))})
  }
}

// A value of the engine with its English names. A field that is not in the shape stays as it is, and the
// tests look for them. Keys that the user chose, such as takes and images, have no shape.
export function toEnglish(value,shape) {
  if (typeof shape==='function') shape=shape(value)
  if (!shape || value===null || value===undefined) return value
  if (shape.convert) return shape.convert(value)
  if (shape.values) return keyOf(shape.values,value)??value
  if (Array.isArray(value)) return shape.items ? value.map(v=>toEnglish(v,shape.items)) : value
  if (typeof value!=='object') return value
  const {names={},inside={},each,without}=shape
  const inner=k=>each ?? (Object.hasOwn(inside,k) ? inside[k] : undefined)
  return Object.fromEntries(Object.entries(value).filter(([k])=>k!==without)
    .map(([k,v])=>[keyOf(names,k)??k,toEnglish(v,inner(k))]))
}

// A timeline keeps two traits of the one it comes from: layout is not listed with the other fields, and
// the texts of its warnings are in the order of the ones in layout, which have both languages.
export function timelinesInEnglish(lines,{timelines}) {
  return lines.map(line=>{
    const out=toEnglish(line,timelines.items), layout=toEnglish(line.composicion,timelines.items.inside.composicion)
    out.warnings=layout.warnings.map(w=>w.message)
    return Object.defineProperty(out,'layout',{value:layout})
  })
}

const REPEATED=['codigo','mensaje','ingles']
// The data of one error. names are the ones the person wrote, for the fields that hold them.
export function errorInEnglish(d,names) {
  const data=Object.fromEntries(Object.entries(d).filter(([k])=>!REPEATED.includes(k)))
  const change=(key,to)=>{ if (data[key]!==undefined) data[key]=to(data[key]) }
  // The property of the schema validator is the end of the field, unless its name has a slash.
  const last=v=>d.campo.split('/').at(-1)===v ? data.campo.split('/').at(-1) : v
  change('campo',v=>d.codigo==='ENTRADA_NO_COPIABLE' ? names.input(v) : names.path(v,d))
  change('despues',v=>names.path(v,d))
  change('donde',v=>v===d.escena ? v : d.escena+' '+data.campo)
  for (const key of ['missingProperty','additionalProperty']) change(key,last)
  for (const key of ['ancla','valor','modulo','id']) change(key,v=>names.label(key,d)??v)
  change('con',v=>names.textId(v,d))
  change('allowedValues',v=>names.options(d.campo,v,d))
  change('allowedValue',v=>names.options(d.campo,[v],d)[0])
  if (d.codigo==='VALOR_INVALIDO') data.opciones=(data.allowedValues??[data.allowedValue]).join(', ')
  if (d.codigo==='FUENTES_DE_VOZ') change('archivos',v=>v.split(', ').map(n=>names.option(n)).join(', '))
  if (d.codigo==='DESTACADO_NO_ENCONTRADO') change('en',v=>names.field('parametros/'+v,d))
  change('modo',v=>names.value('parametros/modo',v,d))
  change('lugar',v=>names.value('estilo/lugar',v,d))
  change('remedios',r=>({...r,lugares:r.lugares.map(l=>l && names.value('parametros/lugar',l,d))}))
  return {code:toEnglish(d.codigo,CODES),message:d.ingles,...toEnglish(data,ERROR_DATA)}
}
