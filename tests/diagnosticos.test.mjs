import test from 'node:test'
import assert from 'node:assert/strict'
import { nivel, pistas, sincronia } from '../src/verificar.mjs'
import { comparar, TAM } from '../src/firma.mjs'
import { frases } from '../src/voz.mjs'
import { enSalida, salidaDemo } from '../src/errores.mjs'

test('la verificación muestra la salida, la medida y el límite',()=>{
  const leer=(lufs,pico)=>nivel('Summary: I: '+lufs+' LUFS Peak: '+pico+' dB')
  assert.deepEqual(leer(-15,-1.5),{lufs:-15,pico:-1.5})
  assert.throws(()=>leer(-16,-2),{codigo:'VOLUMEN_INVALIDO',message:'QA LUFS -16 con objetivo -14',
    ingles:'Loudness is -16 LUFS. Adjust the mix to -14 ± 1 LUFS. Render again.'})
  assert.throws(()=>leer(-14,-1),{codigo:'PICO_ALTO',
    ingles:'Audio peaks at -1 dBTP. Reduce it to -1.5 dBTP or lower. Render again.'})
  const imagen=comparar({siguiente:()=>Buffer.alloc(TAM)},1)
  assert.throws(()=>imagen.recibir(Buffer.alloc(TAM,2)),e=>{
    enSalida(e,'vertical')
    assert.equal(e.codigo,'IMAGEN_DETALLE')
    assert.equal(e.ingles,'Output vertical — Frame 0 (0.000 s) — Channel 0 differs from the reference by 2 RMS, above 1.55. Check the picture and render again.')
    assert.equal(e.errores[0].ingles,e.ingles)
    assert.equal(e.errores[0].salida,'vertical')
    return true
  })
})

test('diagnósticos de pistas, marcas y frases',()=>{
  const pista=fps=>pistas({streams:[]},{fps,formato:'horizontal'})
  assert.throws(()=>pista(29),{codigo:'VIDEO_FPS'})
  assert.throws(()=>pista(30),{codigo:'PISTAS_INVALIDAS'})
  assert.throws(()=>sincronia([],[],[1],2),{codigo:'LUMINANCIA_INCOMPLETA'})
  assert.throws(()=>sincronia([],[0,0],[1],2),{codigo:'MARCAS_INVALIDAS'})
  const voz=frases([{id:'uno',voz:[{toma:'a',palabras:[{muestra:0}],muestra:0,largo:100}]}])
  assert.throws(()=>voz.terminar(),{codigo:'FRASE_INCOMPLETA',
    ingles:'Scene uno, Take a — The phrase ends too early in the video. Render again. If this happens again, use FFmpeg 9.1 and report this error.'})
})

test('cada cambio de pista identifica la propiedad que falló',()=>{
  const tiempo={time_base:'1/48000',start_pts:0,duration_ts:1600}
  const video={...tiempo,index:0,codec_type:'video',codec_name:'h264',width:1920,height:1080,
    pix_fmt:'yuv420p',avg_frame_rate:'30/1',color_range:'tv',color_space:'bt709',
    color_transfer:'bt709',color_primaries:'bt709'}
  const audio={...tiempo,index:1,codec_type:'audio',codec_name:'aac',sample_rate:48000,channels:1}
  const frames=[{stream_index:0,pts:0},{stream_index:1,pts:0,nb_samples:1600}]
  const revisar=(v={},a={},f=frames)=>pistas({streams:[{...video,...v},{...audio,...a}],frames:f},
    {cuadros:1,formato:'horizontal',fps:30})
  revisar()
  for(const [codigo,...cambios] of [
    ['VIDEO_FORMATO',{width:1280}],['VIDEO_ASPECTO',{sample_aspect_ratio:'2:1'}],
    ['VIDEO_RECORTADO',{side_data_list:[{side_data_type:'Frame Cropping'}]}],
    ['AUDIO_FORMATO',{},{channels:2}],['VIDEO_COLOR',{color_range:'pc'}],
    ['PISTA_TIEMPO',{start_pts:1}],['VIDEO_CUADROS',{},{},[]],
    ['PISTA_PTS',{},{},[{stream_index:0,pts:1}]],['PISTA_FIN',{},{},[frames[0]]]
  ]) assert.throws(()=>revisar(...cambios),e=>{
    assert.equal(e.codigo,codigo)
    assert.doesNotMatch(e.ingles,/undefined|NaN|\{\w+\}/)
    return true
  })
})

test('códigos de salida de la demo',()=>{
  for(const [esperado,codigos] of [
    [1,['FUENTE_INVALIDA','INESPERADO','PROCESO_FALLIDO']],
    [2,['FUENTE_FALTA','FUENTE_INCOMPATIBLE','FUENTE_REGISTRO','PLAZO_INVALIDO',
      'BLOQUE_INVALIDO','ENCODER_AUSENTE','CANDIDATO_AUSENTE']],
    [3,['CANDADO_OCUPADO','MEMORIA_INSUFICIENTE']],[130,['CANCELADO']]
  ]) for(const codigo of codigos) assert.equal(salidaDemo({codigo}),esperado,codigo)
  const firmas={codigo:'INESPERADO',cause:{code:'ENOSPC'}}
  assert.equal(salidaDemo(firmas),3)
  assert.equal(salidaDemo({...firmas,errores:[{etapa:'CODIFICADOR'}]}),2)
  for(const etapa of ['ENTORNO ffmpeg','ENTORNO ffprobe','CODIFICADOR','mezcla'])
    for(const codigo of ['PROGRAMA_AUSENTE','PROCESO_FALLIDO','PLAZO_VENCIDO','INESPERADO'])
      assert.equal(salidaDemo({codigo,errores:[{etapa}]}),etapa==='mezcla'?1:2)
})

test('volumen o pico sin medir',()=>{
  assert.throws(()=>nivel(''),{codigo:'VOLUMEN_INVALIDO',message:'QA LUFS NaN con objetivo -14',
    ingles:'Could not measure loudness. Check the audio track and render again.'})
  assert.throws(()=>nivel('Summary: I: -14 LUFS'),{codigo:'PICO_ALTO',message:'QA pico NaN',
    ingles:'Could not measure the audio peak. Check the audio track and render again.'})
})
