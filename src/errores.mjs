import { AsyncLocalStorage } from 'node:async_hooks'

export const catalogo = Object.freeze({
  IMAGEN_FALTA:'Image missing{destino}.{alternativa} Add a JPEG, PNG or WebP file with this name.',
  IMAGEN_REPETIDA:'Multiple files match: {archivos}. Keep only one.',
  IMAGEN_ILEGIBLE:'Cannot read the complete image. Export it again as JPEG, PNG or WebP.',
  IMAGEN_CHICA:'Image is {ancho} × {alto}. At this aspect ratio use at least {minAncho} × {minAlto} for {formato}.',
  REGION_FALTA:'{=parametros/modo} "{=parametros/modo=llena}" crops the image. In {formato}, set {=parametros/proteger} to the part that must stay visible.',
  REGION_INVALIDA:'The {=parametros/proteger} region for {formato} must be inside the image and have a size. Use fractions: x + {=parametros/proteger/ancho} and y + {=parametros/proteger/alto} up to 1, {=parametros/proteger/ancho} and {=parametros/proteger/alto} above 0.',
  REGION_FUERA:'Only {porcentaje}% of the {=parametros/proteger} region is inside the {formato} safe area. Use a smaller region{alternativa} or another image for {formato}.',
  REGION_TAPADA:'The text covers the {=parametros/proteger} region. Move or shorten the text, use a smaller region{alternativa} or another image for this format.',
  MOVIMIENTO_SIN_LLENA:'{=parametros/movimiento} needs {=parametros/modo} "{=parametros/modo=llena}" in {formato}. Set it, or move {=parametros/movimiento} to the format that uses "{=parametros/modo=llena}".',
  MOVIMIENTO_EN_CLIP:'{=parametros/movimiento} only works with images. Remove it from this clip in {formato}.',
  IMAGEN_GRANDE:'Image is {ancho} × {alto}. Resize it to at most 64 megapixels.',
  CLIP_FALTA:'Clip missing.{alternativa} Add an MP4, MOV, M4V, WebM or MKV file with this name.',
  CLIP_REPETIDO:'Multiple files match: {archivos}. Keep only one.',
  CLIP_ILEGIBLE:'Cannot read a video track from this clip. Export it again as MP4 or WebM.',
  CLIP_HDR:'This clip is HDR (BT.2020, PQ or HLG) and its colors would come out wrong. Export it again as SDR (BT.709).',
  CLIP_CHICO:'Clip is {ancho} × {alto}. At this aspect ratio use at least {minAncho} × {minAlto} for {formato}.',
  CLIP_CORTO:'{problema}',
  CLIP_MODIFICADO:'The clip changed after it was checked. Render again.',
  PLANOS_DESORDENADOS:'Give {=parametros/planos/en} to every shot after the first or to none, in increasing order and inside the scene. The first shot starts with the scene.',
  RECORTE_INVALIDO:'{=parametros/recorte} must be inside the picture and have a size. Use fractions: x + {=parametros/recorte/ancho} and y + {=parametros/recorte/alto} up to 1, {=parametros/recorte/ancho} and {=parametros/recorte/alto} above 0.',
  GRABACION_SIN_FRASES:'The script has no phrases for this recording. Remove the recording or add phrases to {=voz}.',
  FUENTES_DE_VOZ:'Keep one voice source and remove the others from this list: {archivos}.',
  TIEMPOS_SIN_ORIGEN:'Remove {file:palabras.json} or switch to one recording per take in {file:voz/}.',
  TIEMPOS_GRABACION:'The last word cuts off speech or extends past the recording. Remove this entry from {file:palabras.json} or correct its times.',
  FRASES_JUNTAS:'At {segundo} s, check “{comienzo}” and take {siguiente} “{otra}”. Check that you said both phrases with a one-second pause between them or use one file per take in {file:voz/}.',
  FRASE_PARTIDA:'At {segundo} s, check “{comienzo}”. Record it without a long pause or remove extra speech. Or use one file per take in {file:voz/}.',
  RITMOS_DISTINTOS:'Slowest for its text: {lenta}. Fastest: {rapida}. Listen to both and check that each matches the script, or use one file per take in {file:voz/}.',
  CORTES_DUDOSOS:'Cannot tell which phrase to check. Expected {esperadas} phrases and found {encontradas}.{pistas} Check pauses and repeats or use one file per take in {file:voz/}.',
  GRABACION_FALTA:'No recording for these takes: {faltan}. Add one .wav, .m4a or .mp3 file per take, named after the take.',
  GRABACION_REPETIDA:'More than one file records this take: {archivos}. Keep only one.',
  GRABACION_ILEGIBLE:'Could not read audio from this recording. Export it again as WAV, M4A or MP3 and check that it has sound.',
  GRABACION_MUDA:'This recording is silent. Check the microphone and record the take again.',
  GRABACION_LARGA:'This recording is longer than one hour. Cut it to the words of the take.',
  GRABACION_MODIFICADA:'This recording changed after the check. Stop other programs editing it and render again.',
  GRABACION_SIN_USO:'No take uses this recording. Name it after a take in {file:escenas.json} or remove it.',
  MUSICA_FALTA:'These settings need a music file. Add {file:musica.wav}, {file:musica.m4a} or {file:musica.mp3} next to {file:escenas.json}, pass {option:musica} to the API or remove {=audio.musica}.',
  MUSICA_REPETIDA:'More than one music file: {archivos}. Keep only one.',
  MUSICA_ILEGIBLE:'Could not read audio from the music file. Export it again as WAV, M4A or MP3 and check the path.',
  MUSICA_MUDA:'The music is silent where it should be heard. Use another file or change {=audio.musica.desde}.',
  MUSICA_LARGA:'The music file is longer than one hour. Cut it.',
  MUSICA_CORTA:'The music has sound up to {dura} s and starts at {desde} s. Leave at least 1 s: lower {=audio.musica.desde} or use a longer file.',
  MUSICA_MODIFICADA:'The music file changed after the check. Stop other programs editing it and render again.',
  MUSICA_REPITE_MUCHO:'The video is longer than the music: {dura} s of the file are used and the same {cada} s repeat, which is easy to notice (repeats: {veces}). Use at least {minimo} s of music: a longer file or a lower {=audio.musica.desde}.',
  RITMO_DUDOSO:'The {=voz/frase} has {ritmo} letters per second of speech, outside {minimo} to {maximo}. Check that the recording says this {=voz/frase}.',
  CARPETA_FALTA:'This folder does not exist. Check the path.',
  ARCHIVO_FALTA:'The file {archivo} is missing. Add it to this folder.',
  JSON_INVALIDO:'The file {archivo} is not valid JSON{posicion}. Check commas, quotes and brackets.',
  DESTINO_ES_ARCHIVO:'The output path {destino} is a file, not a folder. Choose a folder with --out.',
  FOLDER_NOT_EMPTY:'This folder already has files. Nothing was changed. Choose a new folder or an empty one.',
  FOLDER_IS_FILE:'This is a file, not a folder. Nothing was changed. Choose a new folder or an empty one.',
  FOLDER_IS_LINK:'This folder is a link. Nothing was changed. Choose a folder that is not a link.',
  FOLDER_PATH_INVALID:'Cannot create a folder with this name or path. Nothing was changed. Choose another name or path.',
  FOLDER_NOT_WRITABLE:'Cannot write here: permission was denied. Choose a folder where you can create files.',
  VIDEO_FPS:'Found {fps} fps. Choose one of {lista} fps. Render again.',
  PISTAS_INVALIDAS:'Expected one audio and one video track. Found {n} tracks. Render again.',
  VIDEO_FORMATO:'Expected H.264 at {ancho} × {alto}, {fps} fps in yuv420p. Found {formato}. Render again.',
  VIDEO_ASPECTO:'Pixel aspect ratio is {aspecto}. Use square pixels (1:1). Render again.',
  VIDEO_RECORTADO:'Remove rotation, cropping or 3D metadata. Render again.',
  AUDIO_FORMATO:'Expected mono AAC at 48000 Hz. Found {formato}. Render again.',
  VIDEO_COLOR:'Use limited range BT.709 video. Render again.',
  PISTA_TIEMPO:'The {pista} track starts at {inicio} ticks and lasts {duracion} ticks. Expected 0 and {fin}. Render again.',
  VIDEO_CUADROS:'Found {n} frames, expected {cuadros}. Render again.',
  PISTA_PTS:'The {pista} timestamp is {pts} ticks, expected {esperado}. Render again.',
  PISTA_FIN:'Decoded {n} samples of {pista}, expected {total} plus up to {extra} padding samples. Render again.',
  VOLUMEN_INVALIDO:'Loudness is {lufs} LUFS. Adjust the mix to {objetivo} ± {margen} LUFS. Render again.',
  MEZCLA_INMEDIBLE:'Could not measure the mix. Check for silence or very low audio levels.',
  VOLUMEN_INALCANZABLE:'The mix reached {lufs} LUFS against a target of {objetivo} LUFS. Choose a lower target or record with fewer peaks.',
  PICO_ALTO:'Audio peaks at {pico} dBTP. Reduce it to {max} dBTP or lower. Render again.',
  RAFAGA_AMBIGUA:'Sync sound {k} needs a unique match above 0.75. Best correlation was {mejor}. Render again.',
  LUMINANCIA_INCOMPLETA:'Read brightness for {n} frames, expected {cuadros}. Render again.',
  MARCAS_INVALIDAS:'Found {n} visual sync marks, expected {total}. Render again.',
  SINCRONIA_INVALIDA:'Expected a mark at frame {f}, found frame {marca}. Audio offset is {delta} samples, limit {max}. Render again.',
  LINEA_AJENA:'The timeline belongs to another run. Render again.',
  FIRMAS_AJENAS:'The image references do not match this timeline. Render again.',
  MEZCLA_AJENA:'The audio mix does not match this timeline. Render again.',
  AUDIO_MUESTRAS:'Read {muestra} audio samples, expected {total}. Render again.',
  VIDEO_AJENO:'The video belongs to another run. Render again.',
  VIDEO_MODIFICADO:'The video changed during verification. Stop other programs editing it. Render again.',
  MEMORIA_INSUFICIENTE:'Only {bytes} bytes are free. Close applications to free at least 1 GiB of memory.',
  CANDADO_OCUPADO:'Process {pid} is using this render lock. Wait for it to finish before retrying.',
  ARCHIVO_MODIFICADO:'{archivo} changed after verification. Stop other programs editing this output and render again.',
  CANDIDATO_AUSENTE:'The encoder produced no video. Check disk space and render again.',
  INDICADOR_INCOMPLETO:'The approval record is incomplete. Render again to replace it.',
  FIRMA_INCOMPLETA:'The image reference ends early. Render again.',
  FIRMA_LARGO:'The compressed image block has {n} bytes, above the {max} byte limit. Render again.',
  FIRMA_INVALIDA:'The image reference has the wrong size. Render again.',
  IMAGEN_CANTIDAD:'Read {n} frames, expected {cuadros}. Render again.',
  IMAGEN_DETALLE:'Channel {k} differs from the reference by {rms} RMS, above {max}. {arreglo}',
  IMAGEN_ORDEN:'{parecido} Check frame order and render again.',
  AUDIO_BANDA:'Video compression changed the sound. Your recording is fine. Use FFmpeg 9.1. If you already do, report this error (audio band {i}, {rms} RMS, limit {max}).',
  FRASE_AMBIGUA:'We could not confirm when the phrase starts because the take contains a sustained or repeating sound, such as a hum or a tone. Record the take again without that sound. If you hear no such sound, report this error.',
  FRASE_CORRIDA:'The phrase is out of sync in the video. Use FFmpeg 9.1. If you already do, report this error (shift {desfase} samples, limit {tope} samples).',
  FRASE_INCOMPLETA:'The phrase ends too early in the video. Use FFmpeg 9.1. If you already do, report this error.',
  CANCELADO:'The operation was canceled. Start again when ready.',
  INESPERADO:'The engine stopped unexpectedly. Check free disk space and folder permissions, then retry. If it happens again, report the error.',
  PLAZO_INVALIDO:'The timeout is {ms} ms. Choose a whole number from 1 to 2147483647 ms.',
  BLOQUE_INVALIDO:'The read buffer size is invalid. Report this engine error.',
  PROGRAMA_AUSENTE:'Could not find {programa}. Install version 9.1 or check its path.',
  ENCODER_AUSENTE:'FFmpeg lacks the libx264 video encoder. Install a build with libx264.',
  PLAZO_VENCIDO:'{programa} made no progress for {ms} ms during {paso}. Close other applications or increase the timeout.',
  PROCESO_FALLIDO:'{programa} failed during {paso}. Check the installation and available disk space, then retry.',
  ENTRADA_NO_COPIABLE:'Could not copy {campo}. Use plain JSON data without functions.',
  TRABAJO_FALTA:'The output folder is missing. Set {option:trabajo} to a folder path.',
  LETRA_FALTA:'Cannot find the font {archivo}. Put it next to {file:escenas.json} or correct {=estilo.letra}.',
  LETRA_ILEGIBLE:'Cannot open the font {archivo}. Use a .ttf or .otf file that opens on this computer.',
  LETRA_PESADA:'The font {archivo} is {pesa} MB and the limit is {tope} MB. Use a version of the font with fewer characters.',
  COLOR_SIN_CONTRASTE:'{color} is hard to read against the outline {contorno}: contrast {contraste}, minimum {minimo}. Use a lighter or darker color, or change {=estilo/colores/contorno}.',
  COLOR_IGUAL:'{color} looks almost the same as the text color {otro}, so the highlight would not show. Choose a more different color.',
  DESTACADO_NO_ENCONTRADO:'“{trozo}” is not in {en}. Copy the words as they appear there.',
  LUGAR_FUERA:'Captions do not fit in the safe area at {lugar}% of the height. Set {=estilo.lugar} from {minimo} to {maximo}.',
  TITULO_CON_SUBTITULOS:'The title and the captions are on screen at the same time. Check that both can be read, or remove {=estilo.titulo} to let the title leave before the first caption.',
  VOZ_SIN_SUBTITULO:'The voice says “{dicho}” while the title is on screen, and the title does not have it word for word, so both the title and those captions are shown. Write those words in {=parametros/titulo}, or shorten {=estilo.titulo.dura}.',
  DECIMALES_DE_MAS:'This number has more than 3 decimal places. Round {=parametros/valor}, or set {=parametros/decimales} (0 to 3) to choose how many to show.',
  NUMERO_SIN_RECONOCER:'Could not tell which spoken words say the number {valor}, so its caption stays: “{dicho}”. Copy those words into {=parametros/dice}, for example “nine hundred thirty degrees”.',
  DICE_NO_ENCONTRADO:'“{dicho}” is not said while the number is on screen. Copy the words exactly as they appear in {=voz/frase}, or move {=parametros/en} earlier.',
  DICE_REPETIDO:'“{dicho}” is said more than once while the number {valor} is on screen, so its caption stays. Copy more of the words that say it into {=parametros/dice}, such as its unit.',
  NUMERO_CON_SUBTITULOS:'The number {valor} shares the screen with captions of other words, because the voice goes on before it has been up long enough to read. Check that both can be read, or give the number its own sentence.',
  CUENTA_SIN_LUGAR:'The voice says {valor} too soon after it appears, so it does not count up. Move {=parametros/en} earlier or remove {=parametros/contar}.',
  FUENTE_FALTA:'The bundled font is missing. Reinstall the engine.',
  FUENTE_INVALIDA:'The bundled font has changed. Reinstall the engine.',
  FUENTE_INCOMPATIBLE:'The font cannot display the expected characters. Reinstall the bundled font.',
  FUENTE_REGISTRO:'The font could not be loaded. Check that the bundled font is readable.',
  ZONA_FALTA:'No safe area is defined. Add at least one entry to {=salidas/zonas}.',
  ZONA_VACIA:'The margins leave no room. Reduce them until there is space for the text.',
  SALIDA_REPETIDA:'This output ID is already in use. Give each output a unique ID.',
  ESCENA_REPETIDA:'This scene ID is already in use. Give each scene a unique ID.',
  TIEMPOS_TOMA:'Word times overlap or run backwards. Give each word a positive duration after the previous word.',
  GLIFO_FALTA:'The font cannot display {faltan}. Replace these characters.',
  VENTANA_CORTA:'The scene is shorter than one frame. Increase {=ventana}.',
  PAUSA_CON_VENTANA:'The last pause conflicts with the fixed duration. Remove the final {=voz/pausa} or omit {=ventana}.',
  RECORTE_SIN_VENTANA:'Trimming needs a duration. Set {=ventana} or remove {=recortarVoz}.',
  VENTANA_FALTA:'A silent scene needs a duration. Set {=ventana} in samples.',
  SUBTITULOS_SIN_VOZ:'Captions need speech. Add a voice take or remove {=subtitulos}.',
  TOMA_REPETIDA:'A take appears twice. Use each take only once per scene.',
  TOMA_DESCONOCIDA:'This take is missing. Add it to {option:palabras} or correct the take ID.',
  FRASE_EQUIVOCADA:'Expected {esperada} but found {actual}. Match {=voz/frase} to the words in {option:palabras}.',
  VOZ_NO_ENTRA:'Speech lasts {vozSeg} s and the scene allows {escenaSeg} s. Extend the scene or shorten the voice track.',
  CAMPO_FALTA:'A required field is missing. Add it to the input.',
  NAME_CONFLICT:'{nombre} and {otro} are two names for the same setting and have different values. Keep only one.',
  FILES_NOT_USED:'These are not used: {archivos}. Their names are for projects with a script.json, and this one has {file:escenas.json}. Rename {file:escenas.json} to script.json to use them, or remove them.',
  CAMPO_DESCONOCIDO:'This field is not supported. Remove it or correct its spelling.',
  TIPO_INVALIDO:'The value has the wrong type. Use {tipo}.',
  VALOR_INVALIDO:'This value is not supported. Choose from {opciones}.',
  PATRON_INVALIDO:'The text has an invalid format. Check for blank text or invalid ID characters.',
  LIMITE_INVALIDO:'The value is outside the allowed range. Use {limite}.',
  ESTRUCTURA_INVALIDA:'The structure is invalid. Check the listed fields against the input format.',
  ANCLA_FUERA_DE_LUGAR:'This anchor cannot be resolved. Put it under properties or items and remove references.',
  ESQUEMA_ABIERTO:'The module accepts unknown fields. Require an object and disable additional properties.',
  NOMBRE_DISTINTO:'The module declares the name “{nombre}”. Make it match the registration key.',
  CAPA_SIN_DIBUJO:'The animation cannot draw this layer. Remove it or choose a compatible animation.',
  ANCLA_INVALIDA:'The anchor is invalid. Use seconds, @hello or single quotes for symbols and numbers as in @\'C++\'#2+0.3. A leading apostrophe needs quotes: @\'\'cause\'.',
  ANCLA_RECORTADA:'The anchor points to trimmed speech. Choose an earlier word or extend the scene.',
  ANCLA_NO_ENCONTRADA:'The anchor has no matching word. Check the take, spelling and occurrence number.',
  EVENTO_FUERA_DE_ESCENA:'The event falls outside the scene. Keep it within frames {rango} and allow at least one frame.',
  TIEMPOS_DESORDENADOS:'The events are out of order. Move this event {orden} {despues} at frame {segundoCuadro}.',
  COMPOSICION_FALTA:'This animation has no {formato} layout. Choose a supported format.',
  PALABRA_SIN_CUADRO:'The word has no visible frame. Extend its duration or move it earlier.',
  TOTAL_INCORRECTO:'The number of definite verdicts is {veredictos} but total is {total}. Set total to {veredictos}.',
  ENFASIS_INVALIDO:'Punctuation alone cannot be highlighted. Choose a word.',
  BLOQUES_NO_COINCIDEN:'Expected {esperada} but found {actual}. Match the caption to the spoken words.',
  TIEMPOS_BLOQUE:'Caption times overlap or run backwards. Give each block a positive duration after the previous block.',
  BLOQUE_CRUZA_TOMAS:'The caption spans two takes. Split it at the take boundary.',
  ENFASIS_SIN_TIEMPO:'The highlighted word has no timing. Supply individual word times.',
  ENFASIS_FUERA_DE_BLOQUE:'The highlight falls outside its caption. Align the block with the spoken word.',
  ENFASIS_NO_ENCONTRADO:'The word to highlight is missing. Choose a spoken word.',
  TEXTO_POR_OTRO_CAMINO:'The animation draws text directly. Use the engine text helper.',
  ID_DE_TEXTO:'A text ID is missing or repeated. Assign a unique ID to each text.',
  TEXTO_CHICO:'The text is {size} px. Increase its size to at least {minimo} px.',
  BLOQUE_NO_ENTRA:'The text needs {lineas} lines and the limit is {maximo}. Shorten it or allow more lines.',
  SOLAPE:'Text overlaps another element. Move the elements apart or shorten the text.',
  TEXTO_DESBORDA:'Text extends beyond the safe area. Shorten it or reduce the margins.',
  TEXTO_SOBRE_BORDE:'Text sits on the edge of the picture {imagen}, which does not fill the height of the frame, so half of it is over the picture and half over the blurred fill. Let the picture fill the frame ({=parametros/modo} {=parametros/modo=llena}), crop it with {=parametros/recorte} so it is taller, or move the text with {=parametros/lugar} or {=estilo.lugar}.',
  RESTORE_SIN_SAVE:'The animation restores an unsaved state. Save it before restoring.',
  SAVE_SIN_RESTORE:'The animation left a saved state open. Restore it after drawing.',
  ESCALA_DESPAREJA:'The text is distorted (scale {sx} by {sy}). Use equal scales without reflection or skew.',
  TEXTO_SIN_DECLARAR:'The animation drew undeclared text. Declare it before drawing.',
  CAJA_DISTINTA:'The text moved outside its declared box. Match the declared and drawn positions.',
  TEXTO_NO_DIBUJADO:'Declared text was not drawn. Draw it during its declared frames.',
  TEXTO_NO_SE_VE:'Only {porcentaje}% of the text is visible. Increase contrast or move covering elements.',
  BLOQUE_LEJOS_DE_LA_VOZ:'The caption misses the spoken words. Adjust its start and end times.',
  VERSION_NO_PROBADA:'{programa} version: {version}. The engine is tested with version 9.1. If rendering fails, install version 9.1.',
  CANDADO_RECUPERADO:'An abandoned render lock was recovered. No action is needed.',
  INDICADOR_ILEGIBLE:'Cleanup stopped because the approval file is unreadable. Check {archivo}.',
  CORRIDA_AUSENTE:'Cleanup stopped because an approved run is missing. Check the output folder.',
  ORDEN_SIN_VERIFICAR:'{dudas} Watch those parts of the video before publishing it.',
  LIMPIEZA_FALLIDA:'Old files could not be removed. Close open files and check folder permissions.',
})

// The names the person wrote, from names.mjs, for every error and warning made while fn runs.
// Without them, or with a script that has no English name, texts use the Spanish names.
const contexto=new AsyncLocalStorage()
export const withNames=(names,fn)=>contexto.run(names,fn)
const escritos=()=>contexto.getStore()

// A text names what the person writes with a marker, never directly:
//   {=ventana} {=parametros/modo}   a field of the scene, or of the script: shows its last name
//   {=estilo.titulo.dura}           the same with dots: shows the whole place
//   {=parametros/modo=llena}        a fixed value of that field
//   {file:escenas.json} {option:trabajo}   a file, or an option of the API (in the command, its file)
// Anything else between braces is a value of the message.
function conNombres(texto,d,valor=k=>'{'+k+'}') {
  return texto.replace(/\{(?:=([\w/.]+)(?:=([^{}]+))?|(file|option):([^{}]+)|(\w+))\}/g,(_,lugar,fijo,tipo,literal,k)=>{
    if (k) return valor(k)
    const nombres=escritos()
    if (literal) return (tipo==='option' ? nombres?.setting(literal) : nombres?.file(literal))??literal
    if (fijo) return nombres?.value(lugar,fijo,d)??fijo
    return nombres?.field(lugar,d)??lugar.split('/').at(-1)
  })
}

export const ayudaAncla = "Usá @cierto o comillas simples para signos y números, como @'C++'#2+0.3. Un apóstrofo al principio va entre comillas: @''cause'"
const camposEvento={subtitulos:'subtitulo','subtitulos/enfasis':'enfasis','veredicto/en':'veredicto'}
const evento=d=>d.valor===undefined?d.campo:camposEvento[d.campo]+' '+d.valor
const ubicar=(d,idioma='frase')=>(d.numero?idioma+' '+d.numero+', ':'')+d.segundo+' s ('+d.toma+' “'+d.comienzo+'”)'
const pistas=(d,texto,idioma)=>d.lugares.length?' '+texto+d.lugares.map(l=>ubicar(l,idioma)).join(', ')+'.':''
const sinMover=d=>d.movimiento?', menos velocidad, otro tipo':''
export const mensajes={
  IMAGEN_FALTA:d=>d.escena+' IMAGEN_FALTA '+d.imagen+(d.formato?' en '+d.formato:''),
  IMAGEN_REPETIDA:d=>d.escena+' IMAGEN_REPETIDA '+d.archivos,
  IMAGEN_ILEGIBLE:d=>d.escena+' IMAGEN_ILEGIBLE '+d.imagen,
  IMAGEN_CHICA:d=>d.escena+' IMAGEN_CHICA '+d.imagen+' '+d.ancho+' × '+d.alto+', mínimo '+d.minAncho+' × '+d.minAlto+' en '+d.formato,
  REGION_FALTA:d=>d.salida+' '+d.escena+' REGION_FALTA '+d.imagen+' en '+d.formato+': modo "llena" recorta, marcá en proteger lo que tiene que verse',
  REGION_INVALIDA:d=>d.salida+' '+d.escena+' REGION_INVALIDA '+d.imagen+' en '+d.formato+': proteger va en fracciones de 0 a 1, dentro de la imagen y con tamaño',
  REGION_FUERA:d=>d.salida+' '+d.escena+' cuadro '+d.cuadro+' REGION_FUERA '+d.imagen+' en '+d.formato+': entra el '+d.porcentaje+
    ' % de la región en la zona segura. Usá una región más chica'+sinMover(d)+(d.modo==='llena'?', modo "entera"'+(d.movimiento?' sin movimiento':''):'')+' u otra imagen para '+d.formato,
  MOVIMIENTO_SIN_LLENA:d=>d.salida+' '+d.escena+' MOVIMIENTO_SIN_LLENA '+d.imagen+' en '+d.formato+': movimiento necesita modo "llena". Ponelo o pasá movimiento al formato que usa "llena"',
  MOVIMIENTO_EN_CLIP:d=>d.salida+' '+d.escena+' MOVIMIENTO_EN_CLIP '+d.clip+' en '+d.formato+': movimiento va solo en fotos. Sacalo de este clip',
  IMAGEN_GRANDE:d=>d.escena+' IMAGEN_GRANDE '+d.imagen,
  CLIP_FALTA:d=>d.escena+' CLIP_FALTA '+d.clip,
  CLIP_REPETIDO:d=>d.escena+' CLIP_REPETIDO '+d.archivos,
  CLIP_ILEGIBLE:d=>d.escena+' CLIP_ILEGIBLE '+d.clip,
  CLIP_HDR:d=>d.escena+' CLIP_HDR '+d.clip,
  CLIP_CHICO:d=>d.escena+' CLIP_CHICO '+d.clip+' '+d.ancho+' × '+d.alto+', mínimo '+d.minAncho+' × '+d.minAlto+' en '+d.formato,
  CLIP_CORTO:d=>d.salida+' '+d.escena+' CLIP_CORTO '+d.clip+(d.ultimo ? ': empieza en '+d.segundos+' s y el último cuadro está en '+d.ultimo+' s' : ': hace falta hasta '+d.segundos+' s y dura '+d.duracion+' s'),
  CLIP_MODIFICADO:()=>'CLIP_MODIFICADO el clip cambió después del chequeo',
  PLANOS_DESORDENADOS:d=>d.salida+' '+d.escena+' PLANOS_DESORDENADOS: en va en todos los planos después del primero o en ninguno, en orden y dentro de la escena',
  RECORTE_INVALIDO:d=>d.salida+' '+d.escena+' RECORTE_INVALIDO '+(d.clip??d.imagen)+' en '+d.formato,
  GRABACION_SIN_FRASES:()=>'El guion no tiene frases para esta grabación. Sacala o agregá las frases en voz.',
  FUENTES_DE_VOZ:d=>'Dejá una sola fuente y sacá las demás de esta lista: '+d.archivos,
  TIEMPOS_SIN_ORIGEN:d=>d.toma+' sacá palabras.json o usá voz/',
  TIEMPOS_GRABACION:d=>d.toma+' borrá esa entrada de palabras.json o corregí sus tiempos',
  FRASES_JUNTAS:d=>d.segundo+' s, '+d.toma+' “'+d.comienzo+'” y '+d.siguiente+' “'+d.otra+'”: revisá que dijiste las dos con una pausa de un segundo entre ellas o usá un archivo por frase en voz/',
  FRASE_PARTIDA:d=>d.segundo+' s, '+d.toma+' “'+d.comienzo+'”: grabala de corrido o sacá lo que sobra, o usá un archivo por frase en voz/',
  RITMOS_DISTINTOS:d=>'Más lenta para su texto: '+ubicar(d.lenta)+'. Más rápida: '+ubicar(d.rapida)+'. Escuchá si cada una dice lo que corresponde o usá un archivo por frase en voz/.',
  CORTES_DUDOSOS:d=>'No sé qué frase revisar. Esperaba '+d.esperadas+' y encontré '+d.encontradas+'.'+pistas(d,'Primeros lugares para revisar, sin certeza: ')+' Podés usar un archivo por frase en voz/.',
  GRABACION_FALTA:d=>'Faltan grabaciones: '+d.faltan.join(', '),
  GRABACION_REPETIDA:d=>d.toma+' GRABACION_REPETIDA '+d.archivos,
  GRABACION_ILEGIBLE:d=>d.toma+' GRABACION_ILEGIBLE',
  GRABACION_MUDA:d=>d.toma+' grabación muda',
  GRABACION_LARGA:()=>'Grabación de más de una hora',
  GRABACION_MODIFICADA:d=>d.toma+' la grabación cambió después del chequeo',
  GRABACION_SIN_USO:d=>d.toma+' grabación que ninguna toma usa',
  MUSICA_FALTA:()=>'Hay ajustes en audio.musica y falta el archivo de música',
  MUSICA_REPETIDA:d=>'Dejá un solo archivo de música: '+d.archivos,
  MUSICA_ILEGIBLE:()=>'No se pudo leer la música',
  MUSICA_MUDA:()=>'La música no suena donde tiene que oírse',
  MUSICA_LARGA:()=>'Música de más de una hora',
  MUSICA_CORTA:d=>'La música suena hasta '+d.dura+' s y empieza en '+d.desde+' s: tiene que quedar al menos 1 s',
  MUSICA_MODIFICADA:()=>'La música cambió después del chequeo',
  MUSICA_REPITE_MUCHO:d=>'La música es corta para el video: se usan '+d.dura+' s y se repiten los mismos '+d.cada+' s, '+d.veces+(d.veces===1?' vez':' veces')+'. Usá al menos '+d.minimo+' s: un archivo más largo o un audio.musica.desde menor',
  RITMO_DUDOSO:d=>d.toma+' '+d.ritmo+' letras por segundo, fuera de '+d.minimo+' a '+d.maximo,
  DESTINO_ES_ARCHIVO:d=>'La salida es un archivo '+d.destino,
  FOLDER_NOT_EMPTY:d=>d.ruta+' FOLDER_NOT_EMPTY',
  FOLDER_IS_FILE:d=>d.ruta+' FOLDER_IS_FILE',
  FOLDER_IS_LINK:d=>d.ruta+' FOLDER_IS_LINK',
  FOLDER_PATH_INVALID:d=>d.ruta+' FOLDER_PATH_INVALID',
  FOLDER_NOT_WRITABLE:d=>d.ruta+' FOLDER_NOT_WRITABLE',
  CARPETA_FALTA:d=>'No existe la carpeta '+d.ruta,
  ARCHIVO_FALTA:d=>'Falta '+d.archivo+' en '+d.ruta,
  JSON_INVALIDO:d=>'JSON inválido '+d.archivo+' en '+d.ruta,
  PLAZO_VENCIDO:d=>[d.escena,'PLAZO_VENCIDO',d.clip].filter(x=>x!==undefined).join(' ')+': '+d.programa+' no avanzó en '+d.ms+' ms. Cerrá otras aplicaciones o subí MOTOR_PLAZO_MS',
  ENTRADA_NO_COPIABLE:d=>'No se pudo copiar '+d.campo,
  TRABAJO_FALTA:()=>'Falta trabajo',
  LETRA_FALTA:d=>'estilo.letra LETRA_FALTA '+d.archivo,
  LETRA_ILEGIBLE:d=>'estilo.letra LETRA_ILEGIBLE '+d.archivo,
  LETRA_PESADA:d=>'estilo.letra LETRA_PESADA '+d.archivo+': '+d.pesa+' MB, máximo '+d.tope,
  COLOR_SIN_CONTRASTE:d=>d.campo+' COLOR_SIN_CONTRASTE '+d.color+' sobre '+d.contorno+': '+d.contraste+', mínimo '+d.minimo,
  COLOR_IGUAL:d=>d.campo+' COLOR_IGUAL '+d.color+' casi no se distingue de '+d.otro,
  DESTACADO_NO_ENCONTRADO:d=>d.escena+' DESTACADO_NO_ENCONTRADO “'+d.trozo+'” no está en '+d.en,
  LUGAR_FUERA:d=>d.salida+' estilo.lugar LUGAR_FUERA '+d.lugar+' %: los subtítulos entran entre '+d.minimo+' y '+d.maximo,
  TITULO_CON_SUBTITULOS:d=>d.salida+' '+d.escena+' TITULO_CON_SUBTITULOS el título y los subtítulos se ven a la vez',
  VOZ_SIN_SUBTITULO:d=>d.salida+' '+d.escena+' VOZ_SIN_SUBTITULO “'+d.dicho+'” se dice con el título en pantalla y no está igual en él: va también en los subtítulos',
  DECIMALES_DE_MAS:d=>d.escena+' DECIMALES_DE_MAS '+d.valor,
  NUMERO_SIN_RECONOCER:d=>d.salida+' '+d.escena+' NUMERO_SIN_RECONOCER no sé qué palabras dicen '+d.valor+' en “'+d.dicho+'”: copialas en dice, como dice: "novecientos treinta grados"',
  DICE_NO_ENCONTRADO:d=>d.escena+' DICE_NO_ENCONTRADO “'+d.dicho+'” no se dice mientras el número está en pantalla',
  DICE_REPETIDO:d=>d.salida+' '+d.escena+' DICE_REPETIDO “'+d.dicho+'” se dice más de una vez con el número '+d.valor+' en pantalla: copiá más palabras en dice, como la unidad',
  NUMERO_CON_SUBTITULOS:d=>d.salida+' '+d.escena+' NUMERO_CON_SUBTITULOS '+d.valor+' se ve a la vez que subtítulos de otras palabras',
  CUENTA_SIN_LUGAR:d=>d.salida+' '+d.escena+' CUENTA_SIN_LUGAR la voz dice '+d.valor+' apenas aparece: no cuenta',
  FUENTE_FALTA:()=>'ENTORNO falta fuente',
  FUENTE_INCOMPATIBLE:()=>'ENTORNO cmap incompatible',
  FUENTE_REGISTRO:()=>'ENTORNO fuente',
  ZONA_FALTA:d=>d.salida+' ZONA_FALTA',
  ZONA_VACIA:d=>d.salida+' ZONA_VACIA',
  SALIDA_REPETIDA:d=>d.salida+' ID de salida repetido',
  FILES_NOT_USED:d=>d.archivos+' not used beside escenas.json',
  NAME_CONFLICT:d=>d.archivos ? 'NAME_CONFLICT: '+d.archivos : [d.escena??d.salida,d.campo,'NAME_CONFLICT'].filter(Boolean).join(' ')+': '+d.nombre+' and '+d.otro+' have different values',
  ESCENA_REPETIDA:d=>d.escena+' ID repetido',
  TIEMPOS_TOMA:d=>d.toma+' tiempos desordenados',
  GLIFO_FALTA:d=>d.escena+' '+(d.toma??(d.campo==='subtitulos.bloques'?'bloque':d.campo))+' GLIFO_FALTA',
  VENTANA_CORTA:d=>d.escena+' ventana menor que un cuadro',
  PAUSA_CON_VENTANA:d=>d.escena+' pausa con ventana',
  RECORTE_SIN_VENTANA:d=>d.escena+' recortarVoz sin ventana',
  VENTANA_FALTA:d=>d.escena+' VENTANA_FALTA',
  SUBTITULOS_SIN_VOZ:d=>d.escena+' SUBTITULOS_SIN_VOZ',
  TOMA_REPETIDA:d=>d.escena+' TOMA_REPETIDA '+d.toma,
  TOMA_DESCONOCIDA:d=>d.escena+' toma desconocida '+d.toma,
  FRASE_EQUIVOCADA:d=>d.escena+' frase equivocada '+d.toma,
  VOZ_NO_ENTRA:d=>d.escena+' '+(d.largo!==undefined?'VOZ_NO_ENTRA '+d.largo+' muestras en una ventana de '+d.ventana:
    d.palabra!==undefined?d.palabra+' VOZ_NO_ENTRA en el último cuadro':d.toma+' VOZ_NO_ENTRA en '+d.muestras+' muestras'),
  ANCLA_FUERA_DE_LUGAR:d=>d.modulo+' ANCLA_FUERA_DE_LUGAR '+(d.campo||'en la raíz'),
  ESQUEMA_ABIERTO:d=>d.modulo+' ESQUEMA_ABIERTO la raíz necesita type object y additionalProperties false',
  NOMBRE_DISTINTO:d=>d.modulo+' NOMBRE_DISTINTO '+d.nombre,
  CAPA_SIN_DIBUJO:d=>d.escena+' '+d.campo+' CAPA_SIN_DIBUJO '+d.modulo+' no la dibuja',
  ANCLA_INVALIDA:d=>d.donde+' '+d.ancla+' ANCLA_INVALIDA '+(d.puntuacion?'solo puntuación':ayudaAncla),
  ANCLA_RECORTADA:d=>d.donde+' '+d.ancla+' ANCLA_RECORTADA',
  ANCLA_NO_ENCONTRADA:d=>d.escena+' '+(d.cuadro===undefined?d.campo+' '+d.ancla:
    'veredicto '+d.ancla+' cuadro '+d.cuadro)+' ANCLA_NO_ENCONTRADA '+ayudaAncla,
  EVENTO_FUERA_DE_ESCENA:d=>d.escena+' '+(d.palabra!==undefined?'voz '+d.palabra+' EVENTO_FUERA_DE_ESCENA':
    evento(d)+' cuadro '+d.cuadro+' EVENTO_FUERA_DE_ESCENA ['+d.inicio+', '+d.fin+(d.final?']':')')),
  TIEMPOS_DESORDENADOS:d=>d.escena+' '+d.campo+' cuadro '+d.cuadro+' y '+d.despues+' cuadro '+d.hasta+' TIEMPOS_DESORDENADOS',
  COMPOSICION_FALTA:d=>d.salida+' '+d.escena+' COMPOSICION_FALTA '+d.modulo+' '+d.formato,
  PALABRA_SIN_CUADRO:d=>d.escena+' '+d.palabra+' PALABRA_SIN_CUADRO '+
    (d.cuadro===undefined?'después del último cuadro':'cuadro '+d.cuadro),
  TOTAL_INCORRECTO:()=>'Total incorrecto',
  ENFASIS_INVALIDO:d=>d.escena+' ENFASIS_INVALIDO solo puntuación',
  BLOQUES_NO_COINCIDEN:d=>d.escena+' BLOQUES_NO_COINCIDEN palabra '+d.palabra+
    ': se esperaba "'+(d.esperada??'')+'" y dice "'+(d.actual??'')+'"',
  TIEMPOS_BLOQUE:d=>d.escena+' bloque '+d.bloque+' tiempos desordenados',
  BLOQUE_CRUZA_TOMAS:d=>d.escena+' bloque '+d.bloque+' BLOQUE_CRUZA_TOMAS',
  ENFASIS_SIN_TIEMPO:d=>d.escena+' '+d.palabra+' ENFASIS_SIN_TIEMPO',
  ENFASIS_FUERA_DE_BLOQUE:d=>d.escena+' '+d.palabra+' ENFASIS_FUERA_DE_BLOQUE',
  ENFASIS_NO_ENCONTRADO:d=>d.escena+' '+d.palabra+' ENFASIS_NO_ENCONTRADO',
  TEXTO_POR_OTRO_CAMINO:d=>d.salida+' "'+d.texto+'" TEXTO_POR_OTRO_CAMINO',
  ID_DE_TEXTO:d=>d.salida+' '+d.escena+' '+d.id+' ID_DE_TEXTO ausente o repetido',
  RESTORE_SIN_SAVE:()=>'restore sin save',
  SAVE_SIN_RESTORE:()=>'save sin restore',
  BLOQUE_LEJOS_DE_LA_VOZ:d=>d.escena+' bloque '+d.bloque+' BLOQUE_LEJOS_DE_LA_VOZ '+d.toma,
  VERSION_NO_PROBADA:d=>d.programa+' versión '+(d.version==='unknown'?'desconocida':d.version)+
    '. El motor se prueba con 9.1. Si falla el render, instalá 9.1.',
  INDICADOR_ILEGIBLE:d=>'No se limpia: indicador ilegible '+d.ruta+' '+d.motivo,
  CORRIDA_AUSENTE:d=>'No se limpia: el indicador no nombra una corrida de '+d.ruta,
  ORDEN_SIN_VERIFICAR:d=>d.salida+' '+(d.escena??'')+(d.total===undefined?'':'orden sin verificar del todo en '+d.total.toFixed(2)+' s, escenas '+d.escenas.join(', ')+'.')+' '+dudas(d,['de','a','hasta','durante','o más','y otras:'],
      'La imagen cambia muy poco para revisar el orden de los cuadros','La imagen podría congelarse o atrasarse sin que se note')+' Mirá esas partes del video antes de publicarlo.',
  LIMPIEZA_FALLIDA:d=>'No se pudo limpiar '+d.ruta+' '+d.motivo,
}

const etiquetas={salida:'Output',escena:'Scene',imagen:'Image',clip:'Clip',campo:'Field',toma:'Take',bloque:'Block',
  valor:'Value',id:'Text ID',texto:'Text',cuadro:'Frame',modulo:'Module',palabra:'Word',ancla:'Anchor',ruta:'Folder'}

const instante=(f,fps)=>f+' ('+(f/fps).toFixed(3)+' s)'
const citar=v=>v===undefined?'the end of the text':'“'+v+'”'
const PARTES={etiqueta:'the label',texto:'the title',titulo:'the title',sello:'the verdict stamp',
  valor:'the value',detalle:'the detail',fuente:'the credit',
  pregunta:'the question',indicacion:'the hint','opcion-1':'the first option','opcion-2':'the second option'}
// Qué partes de una escena con movimiento quedaron sin revisar del todo. El informe
// las trae todas; acá van las tres primeras.
function dudas({ciegos,dudosos},[de,a,hasta,durante,mas,otras],ciega,dudosa) {
  const cuanto=t=>t.mas ? ' '+durante+' '+t.segundos.toFixed(2)+' s '+mas : t.segundos ? ' '+hasta+' '+t.segundos.toFixed(2)+' s' : ''
  const partes=l=>l.slice(0,3).map(t=>de+' '+t.desde.toFixed(2)+' s '+a+' '+t.hasta.toFixed(2)+' s'+cuanto(t)).join(', ')+
    (l.length>3 ? ' '+otras+' '+(l.length-3) : '')
  return [ciegos.length && ciega+' '+partes(ciegos)+'.',dudosos.length && dudosa+' '+partes(dudosos)+'.'].filter(Boolean).join(' ')
}
const parte=id=>PARTES[id]??(id.startsWith('marcador-')?'the score counter':
  id.startsWith('subtitulo-')?'a caption':
  /^numero(-\d+)?$/.test(id)?'the number':id)

// Lo que el chequeo probó contra un título que tapa la región, y pasó.
function remedios({id,remedios:{lugares,letras,velocidad}},t) {
  const nombre=id==='pregunta' ? 'question' : 'title'
  const puestos=lugares.filter(Boolean).map(l=>t('{=parametros/lugar='+l+'}'))
  const lista=[puestos.length && t('set {=parametros/lugar} to ')+puestos.join(' or '),
    lugares.includes(null) && t('remove {=parametros/lugar}'),
    letras && 'cut the '+nombre+' to its first '+letras+' characters',
    velocidad && t('use a lower {=parametros/movimiento/velocidad}, such as ')+velocidad].filter(Boolean)
  return t('The text covers the {=parametros/proteger} region. ')+(lista.length ? 'Tried and passing: '+lista.join('; or ')+'.' :
    'Move the region off the text or use another image for this format.')
}
function probado({id,remedios:{lugares,letras,velocidad}},formato) {
  const puestos=lugares.filter(Boolean)
  const lista=[puestos.length && 'poné lugar en '+puestos.join(' o '),lugares.includes(null) && 'sacá lugar',
    letras && 'dejá '+(id==='pregunta' ? 'la pregunta' : 'el título')+' en sus primeras '+letras+' letras',
    velocidad && 'usá menos velocidad, como '+velocidad].filter(Boolean)
  return lista.length ? '. Probado y pasa: '+lista.join('; o ') : '. Corré la región fuera del texto o usá otra imagen para '+formato
}

function guia(codigo,d) {
  const t=texto=>conNombres(texto,d)
  const choque=d.con?'It overlaps '+parte(d.con)+'. ':''
  // Un bloque escrito repite lo que se dice: no se acorta, se parte. Si no se
  // puede partir, va el mensaje general.
  const bloque=d.campo?.startsWith('subtitulos.bloques')
  if (d.entran!==undefined && (!bloque || d.partible))
    return choque+d.letras+' characters, about '+d.entran+' fit depending on the letters.'+
      (d.larga?' The first word is too long.':'')+
      (bloque?' Split this block into two or more blocks.':d.bajar?t(' Lower {=subtitulos.palabras}.'):' Shorten the text.')
  if (d.remedios) return remedios(d,t)
  // Los subtítulos no se corren: el arreglo está en lo demás.
  if (codigo==='REGION_TAPADA' && d.id?.startsWith('subtitulo-'))
    return t('The captions cover the {=parametros/proteger} region. They stay at one height in the whole video: change {=estilo.lugar}, use a smaller region or another image for this format.')
  if (codigo==='SOLAPE' && [d.id,d.con].some(id=>id?.startsWith('subtitulo-')))
    return choque+t('The captions stay at one height in the whole video and there is no room left for this text. Shorten it, change {=estilo.lugar} or make the captions shorter.')
  if (codigo==='SOLAPE' && d.con) return choque+'Move the elements apart or shorten the text.'
  if(codigo==='VOLUMEN_INVALIDO' && !Number.isFinite(d.lufs))
    return 'Could not measure loudness. Check the audio track and render again.'
  if(codigo==='PICO_ALTO' && !Number.isFinite(d.pico))
    return 'Could not measure the audio peak. Check the audio track and render again.'
  if (d.motivo && /^[A-Z][A-Z0-9_]+$/.test(d.motivo)) return '('+d.motivo+') '+conNombres(catalogo[codigo],d,k=>d[k])
  if (codigo==='GLIFO_FALTA' && d.faltan?.every(c=>/[\t\r\n]/.test(c)))
    return 'The text has a tab or a line break that the font cannot draw. Replace it with a space.'
  if (codigo==='GLIFO_FALTA' && d.letra)
    return 'Your font cannot display '+d.faltan.map(citar).join(', ')+t('. Replace these characters or choose another font in {=estilo.letra}.')
  if (codigo==='CAMPO_DESCONOCIDO' && d.additionalProperty==='placa')
    return t('Text has no box behind it anymore. Remove placa; change the look with {=estilo}.')
  if (codigo==='PATRON_INVALIDO' && d.campo.startsWith('estilo/colores')) return 'Write the color as # and six digits, such as #4CC9FF.'
  if (d.puntuacion) return 'An anchor cannot contain punctuation alone. Choose a spoken word.'
  if (codigo==='PALABRA_SIN_CUADRO' && d.cuadro===undefined)
    return 'The word starts after the last frame. Extend the scene or move the word earlier.'
  if (d.alternativas) return t('Choose one caption format. Set either {=subtitulos/palabras} or {=subtitulos/bloques} in {=subtitulos}.')
  if (d.minItems) return 'The list is too short. Add at least '+d.minItems+(d.minItems===1?' item.':' items.')
  const valores={...d}
  if(codigo==='CORTES_DUDOSOS') valores.pistas=pistas(d,'Check these possible locations first. They are uncertain: ','phrase')
  if(codigo==='RITMOS_DISTINTOS') {
    valores.lenta=ubicar(d.lenta,'phrase')
    valores.rapida=ubicar(d.rapida,'phrase')
  }
  if (codigo==='JSON_INVALIDO') valores.posicion=d.linea?' at line '+d.linea+', column '+d.columna:''
  if (codigo==='VOZ_NO_ENTRA') {
    const voz=(d.largo??d.voz)/48000, escena=(d.ventana??d.limite)/48000
    const cifras=voz.toFixed(3)===escena.toFixed(3)?5:3
    valores.vozSeg=voz.toFixed(cifras)
    valores.escenaSeg=escena.toFixed(cifras)
  }
  if (codigo.startsWith('REGION_')) valores.alternativa=(d.movimiento?t(', a lower {=parametros/movimiento/velocidad}, another {=parametros/movimiento/tipo}'):'')+
    (d.modo==='llena'?t(', {=parametros/modo} "{=parametros/modo=entera}"')+(d.movimiento?t(' without {=parametros/movimiento}'):''):'')
  if (codigo==='IMAGEN_ORDEN') valores.parecido=d.corridos ? 'The picture is about '+d.corridos+' frames away from its place.' :
    'The picture matches frame '+d.j+' as well as or better than its reference.'
  if (codigo==='ORDEN_SIN_VERIFICAR') valores.dudas=(d.total===undefined?'':'Frame order was not fully checked for '+d.total.toFixed(2)+
    ' s of this video, in '+(d.escenas.length===1?'scene ':'scenes ')+d.escenas.join(', ')+'. ')+dudas(d,['from','to','for up to','for','or more','and others:'],
    'The image changes too little to check frame order','The image could freeze or run late unnoticed')
  if (codigo==='IMAGEN_DETALLE') valores.arreglo=d.movimiento ?
    t('Try another {=parametros/movimiento/velocidad}, another {=parametros/movimiento/tipo} of {=parametros/movimiento} or another image.') : 'Check the picture and render again.'
  if (codigo==='IMAGEN_FALTA') valores.destino=d.formato?' for '+d.formato:''
  if (codigo==='CLIP_CORTO') valores.problema=d.ultimo ?
    'This shot starts at '+d.segundos+' s and the last frame of the clip is at '+d.ultimo+t(' s. Set {=parametros/inicio} to ')+d.ultimo+' or less.' :
    'This shot needs the clip up to '+d.segundos+' s and the clip is '+d.duracion+t(' s long. Start earlier, lower {=parametros/velocidad}, shorten the shot or set {=parametros/final} to "{=parametros/final=congelar}" to hold the last frame.')
  if (codigo==='CLIP_FALTA') valores.alternativa=d.archivos?' Convert '+d.archivos+' to MP4 or WebM.':''
  if (codigo==='IMAGEN_FALTA') valores.alternativa=d.archivos?' Convert '+d.archivos+' to JPEG, PNG or WebP.':''
  if (d.faltan) valores.faltan=d.faltan.map(citar).join(', ')
  if (d.despues) {
    valores.orden=d.juntos?'to or before':'before'
    valores.segundoCuadro=instante(d.hasta,d.fps)
    valores.despues=escritos()?.path(d.despues,d)??d.despues
  }
  if (codigo==='EVENTO_FUERA_DE_ESCENA')
    valores.rango=instante(d.inicio,d.fps)+' through '+instante(d.final?d.fin:d.fin-1,d.fps)
  if (codigo==='INDICADOR_ILEGIBLE' && d.apartado) return 'An approval file that this engine did not write was set aside. The runs that it names, or all of them if it cannot be read, stay while it is there. Check '+d.archivo+'. You can delete it if you do not need it.'
  if (codigo==='FILES_NOT_USED' && d.otro) return 'These are not used: '+d.archivos+t('. Their names are for projects with a script.json of this engine, and this one has {file:escenas.json}. If they are for this video, give them the names that go with {file:escenas.json}.')
  if (codigo==='NAME_CONFLICT' && d.archivos) return d.archivos+' are two names for the same thing. Keep only one.'
  if (codigo==='ENTRADA_NO_COPIABLE') valores.campo=escritos()?.input(d.campo)??d.campo
  if (codigo==='FUENTES_DE_VOZ') valores.archivos=d.archivos?.split(', ').map(n=>escritos()?.option(n)??n).join(', ')
  if (codigo==='DESTACADO_NO_ENCONTRADO') valores.en=t('{=parametros/'+d.en+'}')
  if (codigo==='VALOR_INVALIDO') valores.opciones=escritos()?.options(d.campo,d.allowedValues??[d.allowedValue],d).join(', ')??d.opciones
  return conNombres(catalogo[codigo],d,k=>k==='esperada'||k==='actual'?citar(d[k]):valores[k])
}

export function diagnostico(codigo,datos={},mensaje=mensajes[codigo](datos)) {
  const ubicacion=Object.entries(etiquetas).filter(([k])=>datos[k]!==undefined && codigo!=='ENTRADA_NO_COPIABLE')
    .map(([k,n])=>n+' '+(k==='cuadro'?instante(datos[k],datos.fps):escritos()?.label(k,datos)??datos[k]))
  const numeros=datos.numeros??[datos.numero,datos.numeroSiguiente].filter(Boolean)
  if(numeros.length) {
    const frases=(nombre,y)=>nombre+(numeros.length>1?'s '+numeros.slice(0,-1).join(', ')+y:' ')+numeros.at(-1)
    mensaje=frases('frase',' y ')+', '+mensaje
    ubicacion.push(frases('Phrase',' and '))
  }
  const donde=ubicacion.join(', ')
  const texto=guia(codigo,datos)
  return {codigo,mensaje,ingles:(donde ? donde+' — ' : '')+texto,...datos}
}

export function aviso(...args) {
  const {codigo,mensaje,ingles,numero}=diagnostico(...args)
  return {codigo,mensaje,ingles,...(numero?{numero}:{})}
}

const propios=new WeakSet()
export function conjunto(errores,message=errores.map(e=>e.mensaje).join('\n')) {
  const {codigo,ingles}=errores[0]
  const e=Object.assign(Error(message),{codigo,ingles:errores.length===1 ? ingles :
    '('+errores.length+' errors) '+ingles,errores})
  propios.add(e)
  return e
}

export function error(...args) {
  return conjunto([diagnostico(...args)])
}

export function esquema(e,mensaje,datos) {
  const {missingProperty,additionalProperty,allowedValues,allowedValue,type,limit}=e.params
  const clave=missingProperty??additionalProperty??e.propertyName??e.params.propertyName
  const campo=(datos.campo+e.instancePath+(clave===undefined?'':'/'+clave)).replace(/^\//,'')
  const limites={minimum:'at least',maximum:'at most',exclusiveMinimum:'more than',exclusiveMaximum:'less than',
    minItems:'at least',maxItems:'at most',minLength:'at least',maxLength:'at most',
    minProperties:'at least',maxProperties:'at most',multipleOf:'a multiple of'}
  const codigo=Object.hasOwn(limites,e.keyword)?'LIMITE_INVALIDO':({required:'CAMPO_FALTA',additionalProperties:'CAMPO_DESCONOCIDO',type:'TIPO_INVALIDO',
    enum:'VALOR_INVALIDO',const:'VALOR_INVALIDO',pattern:'PATRON_INVALIDO',ancla:'ANCLA_INVALIDA'})[e.keyword]??'ESTRUCTURA_INVALIDA'
  const info={...datos,campo:campo||'escenas',...e.params}
  if (e.keyword==='minItems') info.minItems=limit
  if (/^\/escenas\/\d+\/subtitulos$/.test(e.instancePath) && ['anyOf','required'].includes(e.keyword))
    info.alternativas=true
  if (type) info.tipo=type
  if (codigo==='VALOR_INVALIDO') info.opciones=(allowedValues??[allowedValue]).join(', ')
  if (codigo==='LIMITE_INVALIDO') {
    const unidad={Length:' characters',Items:' items',Properties:' properties'}[e.keyword.slice(3)]??''
    info.limite=limites[e.keyword]+' '+(limit??e.params.multipleOf)+unidad
  }
  return diagnostico(codigo,info,mensaje)
}

export const deAjuste = e=>propios.has(e) && ['IMAGEN_CHICA','CLIP_CHICO','CLIP_CORTO','PLANOS_DESORDENADOS','RECORTE_INVALIDO','REGION_FALTA','REGION_INVALIDA','REGION_FUERA','REGION_TAPADA','MOVIMIENTO_SIN_LLENA','MOVIMIENTO_EN_CLIP',
  'TEXTO_CHICO','BLOQUE_NO_ENTRA','TEXTO_DESBORDA','TEXTO_SOBRE_BORDE'].includes(e.codigo)

export function errorTexto(l,e,id,f,codigo,d={}) {
  const detalle={
    TEXTO_CHICO:' '+d.size+' px, mínimo '+d.minimo,
    BLOQUE_NO_ENTRA:' '+d.lineas+' renglones, máximo '+d.maximo,
    TEXTO_SOBRE_BORDE:' queda sobre el borde de '+d.imagen+', que no cubre el alto. Usá modo llena, recortá la imagen o mové el texto con lugar o estilo.lugar',
    REGION_TAPADA:' tapa la región de proteger'+(d.remedios ? probado({id,...d},l.formato) :
      '. Mové o acortá el texto, achicá la región'+sinMover(d)+' o usá otra imagen para '+l.formato),
    TEXTO_SIN_DECLARAR:' "'+d.texto+'"',
    ESCALA_DESPAREJA:' '+d.sx+' por '+d.sy,
    TEXTO_NO_SE_VE:' cambia el '+d.porcentaje+' % de su tinta'
  }[codigo]??''
  const origen=codigo==='TEXTO_POR_OTRO_CAMINO'?{texto:id}:{id}
  const pista=d.entran===undefined?'':(d.con?' con '+d.con:'')+' '+d.campo+' ('+d.letras+' letras, entran unas '+d.entran+' según las letras).'+
    (d.larga?' La primera palabra es demasiado larga.':'')+(d.bajar?' Bajá subtitulos.palabras.':'')
  return error(codigo,{salida:l.salida,escena:e.id,...origen,cuadro:f,fps:l.fps,...d},
    l.salida+' '+e.id+' '+(origen.texto===undefined?id:'"'+id+'"')+' cuadro '+f+' '+codigo+detalle+pista)
}

export function inesperado(cause,message=cause?.message??String(cause)) {
  return Object.assign(error('INESPERADO',{},message),{cause})
}

export function cancelado(signal,message=signal.reason?.message??String(signal.reason)) {
  return Object.assign(error('CANCELADO',{},message),{name:'AbortError',cause:signal.reason})
}

export function comprobar(signal) {
  if(signal?.aborted) throw cancelado(signal)
}

class DeCallback extends Error {}
export async function ejecutar(fn,opciones,...args) {
  // What a callback calls is another call, with its own names.
  const proteger=cb=>cb && (async valor=>{
    try { return await withNames(undefined,()=>cb(valor)) }
    catch(cause) { throw new DeCallback('callback',{cause}) }
  })
  try {
    const {signal,alAvanzar,alAvisar}=opciones
    comprobar(signal)
    return await fn(...args,{...opciones,alAvanzar:proteger(alAvanzar),alAvisar:proteger(alAvisar)})
  } catch(e) {
    if(e instanceof DeCallback) throw e.cause
    throw propios.has(e)?e:inesperado(e)
  }
}

// An error of the engine for the English entry: a new one, with its code, message and errors in English and
// the same cause, pid and details. data makes each of its errors. The reason of a cancellation stays as it is.
export function inEnglish(e,data) {
  if(!propios.has(e)) e=inesperado(e)
  const errors=e.errores.map(data)
  const out=Object.assign(Error(e.ingles),{code:errors[0].code,errors})
  for(const key of ['cause','pid']) if(key in e) out[key]=e.name==='Error' && propios.has(e[key]) ? inEnglish(e[key],data) : e[key]
  if('detalle' in e) out.detail=e.detalle
  return e.name==='Error' ? out : Object.assign(out,{name:e.name})
}

export function enSalida(e,salida,publico=false) {
  if(e instanceof DeCallback) return e
  if(!propios.has(e)) {
    if(!publico) return e
    e=inesperado(e)
  }
  for(const d of e.errores) if(d.salida===undefined) {
    d.salida=salida
    d.ingles='Output '+salida+' — '+d.ingles
  }
  if(e.errores.length===1) e.ingles=e.errores[0].ingles
  return e
}

export function falloHijo(cause,datos,pid,ultimo,detalle) {
  const mensaje=datos.etapa+' PID '+pid+' último cuadro '+ultimo+' '+(cause?.message??String(cause))+'\n'+detalle
  const e=propios.has(cause)
    ? conjunto(cause.errores.map(d=>({...d,etapa:datos.etapa,mensaje})),mensaje)
    : inesperado(cause,mensaje)
  if(propios.has(cause) && 'cause' in cause) e.cause=cause.cause
  Object.assign(e.errores[0],datos)
  return Object.assign(e,{pid,detalle})
}

export function salidaDemo(e) {
  const pc=['CANDADO_OCUPADO','MEMORIA_INSUFICIENTE']
  const entorno=['FUENTE_FALTA','FUENTE_INCOMPATIBLE','FUENTE_REGISTRO',
    'ENCODER_AUSENTE','CANDIDATO_AUSENTE',
    'PLAZO_INVALIDO','BLOQUE_INVALIDO']
  const etapa=e.errores?.[0].etapa
  if(e.codigo==='CANCELADO') return 130
  if(e.codigo==='PROGRAMA_AUSENTE' && etapa==='decodificación') return 2
  if(['ENTORNO ffmpeg','ENTORNO ffprobe','CODIFICADOR'].includes(etapa)) return 2
  if(pc.includes(e.codigo) || (!etapa && e.cause?.code==='ENOSPC')) return 3
  return entorno.includes(e.codigo)?2:1
}
