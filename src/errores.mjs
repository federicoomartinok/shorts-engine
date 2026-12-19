export const catalogo = Object.freeze({
  ENTRADA_NO_COPIABLE:'Could not copy {campo}. Use plain JSON data without functions.',
  TRABAJO_FALTA:'The output folder is missing. Set trabajo to a folder path.',
  FUENTE_FALTA:'The bundled font is missing. Reinstall the engine.',
  FUENTE_INVALIDA:'The bundled font has changed. Reinstall the engine.',
  FUENTE_INCOMPATIBLE:'The font cannot display the expected characters. Reinstall the bundled font.',
  FUENTE_REGISTRO:'The font could not be loaded. Check that the bundled font is readable.',
  ZONA_FALTA:'No safe area is defined. Add at least one entry to zonas.',
  ZONA_VACIA:'The margins leave no room. Reduce them until the safe areas overlap.',
  SALIDA_REPETIDA:'This output ID is already in use. Give each output a unique ID.',
  ESCENA_REPETIDA:'This scene ID is already in use. Give each scene a unique ID.',
  TIEMPOS_TOMA:'Word times overlap or run backwards. Give each word a positive duration after the previous word.',
  GLIFO_FALTA:'The font cannot display a character. Replace it with a supported character.',
  VENTANA_CORTA:'The scene is shorter than one frame. Increase ventana.',
  PAUSA_CON_VENTANA:'The last pause conflicts with the fixed duration. Remove the final pausa or omit ventana.',
  RECORTE_SIN_VENTANA:'Trimming needs a duration. Set ventana or remove recortarVoz.',
  VENTANA_FALTA:'A silent scene needs a duration. Set ventana in samples.',
  SUBTITULOS_SIN_VOZ:'Captions need speech. Add a voice take or remove subtitulos.',
  TOMA_REPETIDA:'A take appears twice. Use each take only once per scene.',
  TOMA_DESCONOCIDA:'This take is missing. Add it to palabras or correct the take ID.',
  FRASE_EQUIVOCADA:'The words differ from the recording transcript. Match frase to the words in palabras.',
  VOZ_NO_ENTRA:'Speech does not fit. Extend the scene or shorten the voice track.',
  CAMPO_FALTA:'A required field is missing. Add it to the input.',
  CAMPO_DESCONOCIDO:'This field is not supported. Remove it or correct its spelling.',
  TIPO_INVALIDO:'The value has the wrong type. Use {tipo}.',
  VALOR_INVALIDO:'This value is not supported. Choose from {opciones}.',
  PATRON_INVALIDO:'The text has an invalid format. Check for blank text or invalid ID characters.',
  LIMITE_INVALIDO:'The value is outside the allowed range. Use {limite}.',
  ESTRUCTURA_INVALIDA:'The structure is invalid. Check the listed fields against the input format.',
  ANCLA_FUERA_DE_LUGAR:'This anchor cannot be resolved. Put it under properties or items and remove references.',
  ESQUEMA_ABIERTO:'The module accepts unknown fields. Require an object and disable additional properties.',
  NOMBRE_DISTINTO:'The module name differs from its key. Use the same name for both.',
  CAPA_SIN_DIBUJO:'The animation cannot draw this layer. Remove it or choose a compatible animation.',
  ANCLA_INVALIDA:'The anchor is invalid. Use seconds or a word such as @hello.',
  ANCLA_RECORTADA:'The anchor points to trimmed speech. Choose an earlier word or extend the scene.',
  ANCLA_NO_ENCONTRADA:'The anchor has no matching word. Check the take, spelling and occurrence number.',
  EVENTO_FUERA_DE_ESCENA:'The event falls outside the scene. Move it inside the scene and allow at least one frame.',
  TIEMPOS_DESORDENADOS:'The events are out of order. Adjust their times so the start precedes the end.',
  COMPOSICION_FALTA:'This animation has no layout for the output. Choose a supported format.',
  PALABRA_SIN_CUADRO:'The word has no visible frame. Extend its duration or move it earlier.',
  TOTAL_INCORRECTO:'The count is incorrect. Set total to the number of definite verdicts.',
  ENFASIS_INVALIDO:'Punctuation alone cannot be highlighted. Choose a word.',
  BLOQUES_NO_COINCIDEN:'Caption words differ from speech. Match the text and order of the spoken words.',
  TIEMPOS_BLOQUE:'Caption times overlap or run backwards. Give each block a positive duration after the previous block.',
  BLOQUE_CRUZA_TOMAS:'The caption spans two takes. Split it at the take boundary.',
  ENFASIS_SIN_TIEMPO:'The highlighted word has no timing. Supply individual word times.',
  ENFASIS_FUERA_DE_BLOQUE:'The highlight falls outside its caption. Align the block with the spoken word.',
  ENFASIS_NO_ENCONTRADO:'The word to highlight is missing. Choose a spoken word.',
  TEXTO_POR_OTRO_CAMINO:'The animation draws text directly. Use the engine text helper.',
  ID_DE_TEXTO:'A text ID is missing or repeated. Assign a unique ID to each text.',
  TEXTO_CHICO:'The text is too small. Shorten it or increase the available space.',
  BLOQUE_NO_ENTRA:'The text needs too many lines. Shorten it or allow more lines.',
  SOLAPE:'Text overlaps another element. Move the elements apart or shorten the text.',
  TEXTO_DESBORDA:'Text extends beyond the safe area. Shorten it or reduce the margins.',
  RESTORE_SIN_SAVE:'The animation restores an unsaved state. Save it before restoring.',
  SAVE_SIN_RESTORE:'The animation left a saved state open. Restore it after drawing.',
  ESCALA_DESPAREJA:'The text is distorted. Use the same scale on both axes without reflection or skew.',
  TEXTO_SIN_DECLARAR:'The animation drew undeclared text. Declare it before drawing.',
  CAJA_DISTINTA:'The text moved outside its declared box. Match the declared and drawn positions.',
  TEXTO_NO_DIBUJADO:'Declared text was not drawn. Draw it during its declared frames.',
  TEXTO_NO_SE_VE:'The text is hard to see. Increase contrast or move covering elements.',
  BLOQUE_LEJOS_DE_LA_VOZ:'The caption misses the spoken words. Adjust its start and end times.',
  CANDADO_RECUPERADO:'An abandoned render lock was recovered. No action is needed.',
  INDICADOR_ILEGIBLE:'Cleanup stopped because the approval file is unreadable. Check aprobado.json.',
  CORRIDA_AUSENTE:'Cleanup stopped because an approved run is missing. Check the output folder.',
  LIMPIEZA_FALLIDA:'Old files could not be removed. Close open files and check folder permissions.',
})

export const ayudaAncla = "Usá @cierto o comillas simples para signos y números, como @'C++'#2+0.3"
const mensajes={
  ENTRADA_NO_COPIABLE:d=>'No se pudo copiar '+d.campo,
  TRABAJO_FALTA:()=>'Falta trabajo',
  FUENTE_FALTA:()=>'ENTORNO falta fuente',
  FUENTE_INCOMPATIBLE:()=>'ENTORNO cmap incompatible',
  FUENTE_REGISTRO:()=>'ENTORNO fuente',
  ZONA_FALTA:d=>d.salida+' ZONA_FALTA',
  ZONA_VACIA:d=>d.salida+' ZONA_VACIA',
  SALIDA_REPETIDA:d=>d.salida+' ID de salida repetido',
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
    d.campo.replace(/^subtitulos /,'subtitulo ')+' cuadro '+d.cuadro+' EVENTO_FUERA_DE_ESCENA ['+d.inicio+', '+d.fin+(d.final?']':')')),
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
  INDICADOR_ILEGIBLE:d=>'No se limpia: indicador ilegible '+d.ruta+' '+d.motivo,
  CORRIDA_AUSENTE:d=>'No se limpia: el indicador no nombra una corrida de '+d.ruta,
  LIMPIEZA_FALLIDA:d=>'No se pudo limpiar '+d.ruta+' '+d.motivo,
}

const etiquetas={salida:'Output',escena:'Scene',campo:'Field',toma:'Take',bloque:'Block',
  cuadro:'Frame',modulo:'Module',palabra:'Word',ancla:'Anchor',ruta:'Folder'}

export function diagnostico(codigo,datos={},mensaje=mensajes[codigo](datos)) {
  const donde=Object.entries(etiquetas).filter(([k])=>datos[k]!==undefined && codigo!=='ENTRADA_NO_COPIABLE')
    .map(([k,n])=>n+' '+datos[k]).join(', ')
  const texto=catalogo[codigo].replace(/\{(\w+)\}/g,(_,k)=>datos[k])
  return {codigo,mensaje,ingles:(donde ? donde+' — ' : '')+texto,...datos}
}

export function aviso(...args) {
  const {codigo,mensaje,ingles}=diagnostico(...args)
  return {codigo,mensaje,ingles}
}

export function conjunto(errores,message=errores.map(e=>e.mensaje).join('\n')) {
  const {codigo,ingles}=errores[0]
  return Object.assign(Error(message),{codigo,ingles:errores.length===1 ? ingles :
    '('+errores.length+' errors) '+ingles,errores})
}

export function error(...args) {
  return conjunto([diagnostico(...args)])
}

export function esquema(e,mensaje,datos) {
  const {missingProperty,additionalProperty,allowedValues,allowedValue,type,comparison,limit}=e.params
  const clave=missingProperty??additionalProperty??e.propertyName
  const campo=datos.campo+e.instancePath+(clave===undefined?'':'/'+clave)
  const codigo=({required:'CAMPO_FALTA',additionalProperties:'CAMPO_DESCONOCIDO',type:'TIPO_INVALIDO',
    enum:'VALOR_INVALIDO',const:'VALOR_INVALIDO',pattern:'PATRON_INVALIDO',ancla:'ANCLA_INVALIDA',
    minimum:'LIMITE_INVALIDO',maximum:'LIMITE_INVALIDO',minItems:'LIMITE_INVALIDO'})[e.keyword]??'ESTRUCTURA_INVALIDA'
  const info={...datos,campo,...e.params}
  if (e.keyword==='propertyNames') info.campo+='/'+e.params.propertyName
  if (type) info.tipo=type
  if (codigo==='VALOR_INVALIDO') info.opciones=(allowedValues??[allowedValue]).join(', ')
  if (limit!==undefined) info.limite=(comparison??'at least')+' '+limit
  return diagnostico(codigo,info,mensaje)
}

export function errorTexto(l,e,id,f,codigo,detalle='') {
  return error(codigo,{salida:l.salida,escena:e.id,id,cuadro:f},
    l.salida+' '+e.id+' '+id+' cuadro '+f+' '+codigo+detalle)
}
