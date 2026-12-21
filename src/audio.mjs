import { renameSync,writeFileSync } from 'node:fs'
import { error } from './errores.mjs'
import { TOLERANCIA_LUFS } from './volumen.mjs'
import { etapaAudio } from './proceso.mjs'
import { porCuadro } from './reloj.mjs'

export function patron(k,n) {
  const onda=new Float32Array(n)
  let semilla=317+k
  const hz=[620,920,1250][k]??330+k*11
  for(let i=0;i<n;i++) {
    semilla=(Math.imul(1664525,semilla)+1013904223)>>>0
    const t=i/48000
    const borde=Math.min(1,i/480,(n-1-i)/480)
    onda[i]=borde*(0.32*Math.sin(2*Math.PI*t*(hz+540*t)) + 0.02*(semilla/2147483648-1))
  }
  return onda
}

export function sintetizar(l) {
  const paso=porCuadro(l.fps)
  const audio=new Float32Array(l.cuadros*paso)
  for(let i=0;i<audio.length;i++)
    audio[i]=0.04*Math.sin(i*2*Math.PI*150/48000)*(1+0.3*Math.sin(i*2*Math.PI/24000))
  let k=3
  for(const e of l.escenas) for(const s of e.voz) for(const p of s.palabras) {
    const marca=l.marcas.indexOf(p.muestra/paso)
    const onda=patron(marca<0?k++:marca,p.largo)
    for(let i=0;i<onda.length;i++) audio[p.muestra+i]+=onda[i]
  }
  return Buffer.from(audio.buffer)
}

function finito(valor) {
  const n=Number(valor)
  if(!Number.isFinite(n)) throw error('MEZCLA_INMEDIBLE',{},
    'No se pudo medir el volumen. Revisá si hay silencio o una señal demasiado baja.')
  return n
}

async function corregir(mezcla,objetivo,config) {
  let pico
  const medir=async ruta=>{
    const {log}=await etapaAudio('medir mezcla',['-hide_banner','-i',ruta,
      '-af','ebur128=peak=true','-f','null','-'],config)
    const resumen=log.slice(log.lastIndexOf('Summary:'))
    pico=resumen.match(/Peak:\s*([-\d.]+) dB/)?.[1]
    return finito(resumen.match(/I:\s*([-\d.]+) LUFS/)?.[1])
  }
  const temporal=mezcla+'.part.wav'
  let lufs=await medir(mezcla), ganancia=0, vueltas=0
  // ebur128 informa décimas. Evitar que -14.3 quede fuera por redondeo binario.
  while(Math.abs(objetivo-lufs)>0.3+1e-12 && vueltas<3) {
    ganancia+=objetivo-lufs
    const filtro='aresample=192000,volume='+ganancia.toFixed(6)+'dB,'+
      'alimiter=limit=0.75:level=0:latency=1,aresample=48000'
    await etapaAudio('corrección',['-hide_banner','-y','-i',mezcla,'-af',filtro,
      '-c:a','pcm_f32le',temporal],config)
    lufs=await medir(temporal)
    vueltas++
  }
  if(Math.abs(objetivo-lufs)>TOLERANCIA_LUFS)
    throw error('VOLUMEN_INALCANZABLE',{lufs,objetivo},
      'Se lograron '+lufs+' LUFS de '+objetivo+' LUFS pedidos. Pedí menos volumen o grabá con menos picos.')
  if(vueltas) renameSync(temporal,mezcla)
  return pico
}

export async function mezclar(l,dir,config={},senal=sintetizar(l)) {
  const raw=dir+'/senal.f32', mezcla=dir+'/mezcla.wav'
  writeFileSync(raw,senal)
  const entrada=['-hide_banner','-y','-f','f32le','-ar','48000','-ac','1','-i',raw,'-af']
  const previo='aresample=192000,alimiter=limit=0.7:level=0:latency=1,'
  const filtro=previo+'loudnorm=I='+l.lufs+':TP=-2.5:print_format=json:LRA='
  const medir=async (etapa,opciones,destino)=>{
    const {log}=await etapaAudio(etapa,[...entrada,filtro+opciones+',aresample=48000',...destino],config)
    return JSON.parse(log.slice(log.lastIndexOf('{'),log.lastIndexOf('}')+1))
  }
  const a=await medir('medición','11',['-f','null','-'])
  for(const valor of [a.input_i,a.input_tp,a.input_lra,a.input_thresh,a.target_offset]) finito(valor)
  const opciones=[Math.max(11,Number(a.input_lra)),'measured_I='+a.input_i,
    'measured_TP='+a.input_tp,'measured_LRA='+a.input_lra,'measured_thresh='+a.input_thresh,
    'offset='+a.target_offset,'linear=true'].join(':')
  const b=await medir('normalización',opciones,['-c:a','pcm_f32le',mezcla])
  const tp=await corregir(mezcla,l.lufs,config)
  await config.alAvanzar?.({etapa:'loudnorm',tipo:b.normalization_type,tp})
  return mezcla
}
