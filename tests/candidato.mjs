// Candidatos alterados que la verificación tiene que rechazar, partidos en
// archivos que pueden correr a la vez. Cada parte trabaja sobre su copia del
// máster que comparten los archivos de una misma corrida.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs,{ readFileSync,copyFileSync,mkdirSync,mkdtempSync,rmSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { setPriority } from 'node:os'
import { proceso } from '../src/proceso.mjs'
import { demoCompartida, otraImagen, copia } from './comun.mjs'
import { publicar,inspeccionar } from '../src/verificar.mjs'

setPriority(10)

// Atrasa el tramo [a, b) de muestras sobre el silencio que le sigue.
const corrido=(a,b,d=4800)=>'asplit=3[x][y][z];[x]atrim=end_sample='+a+'[p];'+
  '[y]atrim=start_sample='+a+':end_sample='+b+',asetpts=PTS-STARTPTS,adelay='+d+'S:all=1[q];'+
  '[z]atrim=start_sample='+(b+d)+',asetpts=PTS-STARTPTS[r];[p][q][r]concat=n=3:v=0:a=1'
// El recorte final quita la cola de AAC, que según la versión de FFmpeg cambia la duración.
const otroAudio=(master,part,filtro)=>proceso('copia',['-y','-i',master,'-c:v','copy',
  '-af',filtro+',atrim=end_sample=576000','-c:a','aac','-b:a','192k',part])

// Lo que cubre cada candidato negativo, según dónde quedan la marca y el texto.
const TAPADAS={
  horizontal:['drawbox=x=200:y=0:w=1720:h=1080:c=black:t=fill','drawbox=x=0:y=200:w=1920:h=880:c=black:t=fill'],
  vertical:['drawbox=x=0:y=150:w=1080:h=1770:c=black:t=fill','drawbox=x=0:y=400:w=1080:h=1040:c=black:t=fill']
}

export const partes={
async lineas(t,{formato,dir,master,part,base,corrida}) {
  await t.test('control de líneas con tres hilos',async()=>{
    await otraImagen(base,part,'null',3)
    console.log(await publicar(dir,corrida))
    copyFileSync(base,master)
  })
  const vertical=formato==='vertical'
  for (const [nombre,x,y,w,h,cuando] of vertical ? [
    ['sello durante el último segundo',378,1167,264,2,'gte(n,330)'],
    ['horizontal sobre texto',378,1166,264,2,'eq(n,359)'],
    ['vertical sobre texto',509,1095,2,140,'eq(n,330)'],
    ['horizontal sobre fondo',0,3,264,2,'eq(n,0)'],
    ['vertical sobre fondo',1075,816,2,264,'eq(n,173)']
  ] : [
    ['sello durante el último segundo',828,680,264,2,'gte(n,330)'],
    ['horizontal sobre texto',828,679,264,2,'eq(n,359)'],
    ['vertical sobre texto',959,632,2,96,'eq(n,330)'],
    ['horizontal sobre fondo',0,3,264,2,'eq(n,0)'],
    ['vertical sobre fondo',1915,816,2,264,'eq(n,173)']
  ]) await t.test(nombre,async()=>{
    await otraImagen(base,part,`drawbox=x=${x}:y=${y}:w=${w}:h=${h}:c=${nombre.includes('fondo')?'white':'black'}:t=fill:enable='${cuando}'`,3)
    await assert.rejects(publicar(dir,corrida),/QA IMAGEN detalle/)
    assert.deepEqual(readFileSync(master),readFileSync(base))
  })
},

async color(t,{formato,dir,master,part,base,corrida}) {
  const vertical=formato==='vertical'
  for(const [nombre,filtro] of [
    ['grises','hue=s=0'],
    ['matriz BT.601','scale=in_color_matrix=bt709:out_color_matrix=bt601'],
    ['rango completo','scale=in_range=tv:out_range=pc,setparams=range=tv'],
    ['zona dañada',vertical ? "delogo=x=480:y=700:w=96:h=120:enable='eq(n,90)'" : "delogo=x=900:y=460:w=96:h=64:enable='eq(n,90)'"],
    ['un cuadro repetido',"loop=loop=1:size=1:start=5,select='not(eq(n,7))',setpts=N/30/TB"]
  ]) await t.test(nombre+' con etiquetas BT.709',async()=>{
    await otraImagen(base,part,filtro)
    await assert.rejects(publicar(dir,corrida),/QA IMAGEN detalle/)
    assert.deepEqual(readFileSync(master),readFileSync(base))
  })
},

async copias(t,{dir,master,part,base,corrida}) {
  const sinRecodificar=(opciones,entrada=[])=>proceso('copia',['-y',...entrada,'-i',base,'-c','copy',...opciones,part])
  await t.test('una copia sin recodificar pasa',async()=>{
    await sinRecodificar([])
    console.log(await publicar(dir,corrida))
    copyFileSync(base,master)
  })
  // Mismos cuadros y mismo audio: solo cambia cómo se muestran.
  for (const [nombre,opciones,entrada,declarado,motivo] of [
    ['píxel de aspecto 2:1',['-bsf:v','h264_metadata=sample_aspect_ratio=2/1'],[],
      v=>v.sample_aspect_ratio==='2:1',/QA aspecto/],
    ['rotación de 90° en los metadatos',[],['-display_rotation','90'],
      v=>v.side_data_list?.some(d=>d.side_data_type==='Display Matrix'),/QA orientación/]
  ]) await t.test(nombre,async t=>{
    t.after(()=>copyFileSync(base,master))
    await sinRecodificar(opciones,entrada)
    const v=(await inspeccionar(part)).streams.find(s=>s.codec_type==='video')
    console.log(v.sample_aspect_ratio,v.side_data_list)
    assert.ok(declarado(v),'ffprobe no informa la alteración')
    await assert.rejects(publicar(dir,corrida),motivo)
    assert.deepEqual(readFileSync(master),readFileSync(base))
  })

  await t.test('un candidato cambiado durante la verificación no se publica',async t=>{
    t.after(()=>copyFileSync(base,master))
    const mudo=dir+'/mudo.mp4'
    await otroAudio(base,mudo,'volume=0')
    copyFileSync(base,part)
    // Las referencias de imagen se abren cuando el audio ya pasó y antes de
    // decodificar la imagen: en ese punto se cambia el archivo, sin esperas.
    const abrir=fs.openSync
    let cambiado=false
    const espia=t.mock.method(fs,'openSync',(ruta,...resto)=>{
      if (String(ruta).endsWith('firmas.bin')) {
        copyFileSync(mudo,part)
        cambiado=true
      }
      return abrir(ruta,...resto)
    })
    syncBuiltinESMExports()
    try { await assert.rejects(publicar(dir,corrida),/QA candidato cambió/) }
    finally {
      espia.mock.restore()
      syncBuiltinESMExports()
    }
    assert.ok(cambiado)
    assert.deepEqual(readFileSync(master),readFileSync(base))
  })
},

async tonos(t,{formato,dir,master,part,base,corrida}) {
  const tonos=[120,1000,3000,10000].flatMap(hz=>[1.9,5.3].map(t=>[
    hz+' Hz a los '+t+' s',
    `aeval='val(0)+0.025*sin(2*PI*${hz}*t)*between(t,${t},${t+.5})',pan=mono|c0=c0`
  ]))
  await t.test('control de tonos y ruido con AAC',async()=>{
    await otroAudio(base,part,'anull')
    console.log(await publicar(dir,corrida))
    copyFileSync(base,master)
  })
  for(const [nombre,filtro] of [
    ...tonos,
    ['clic',"aeval='val(0)+0.45*between(n,259200,259215)',pan=mono|c0=c0"],
    ['ruido',"aeval='val(0)+0.08*(random(0)-0.5)*between(t,1.9,2.4)',pan=mono|c0=c0"]
  ]) await t.test(nombre,async()=>{
    await otroAudio(base,part,filtro)
    await assert.rejects(publicar(dir,corrida),/QA AUDIO banda/)
    assert.deepEqual(readFileSync(master),readFileSync(base))
  })
},

async imagen(t,{formato,dir,master,part,base,corrida}) {
  await t.test('una recodificación fiel pasa',async()=>{
    await otraImagen(master,part,'null')
    console.log(await publicar(dir))
  })
  for (const [nombre,filtro] of [
    ['negro salvo la zona de marcas',TAPADAS[formato][0]],
    ['imagen tapada donde está el contenido',TAPADAS[formato][1]],
    ['357 cuadros negros y solo quedan 30, 180 y 330',
      "drawbox=c=black:t=fill:enable='not(eq(n,30)+eq(n,180)+eq(n,330))'"],
    ['3 cuadros repetidos antes del corte y 3 quitados al final de la escena',
      "loop=loop=3:size=1:start=100,select='not(between(n,180,182))',setpts=N/30/TB"]
  ]) await t.test(nombre,async()=>{
    await otraImagen(master,part,filtro)
    await assert.rejects(publicar(dir),/QA IMAGEN/)
  })

  await t.test('una recodificación fiel del audio pasa',async()=>{
    await otroAudio(master,part,'anull')
    console.log(await publicar(dir))
  })
},

async audio(t,{formato,dir,master,part,base,corrida}) {
  await t.test('una recodificación fiel del audio pasa',async()=>{
    await otroAudio(master,part,'anull')
    console.log(await publicar(dir))
  })
  for (const [nombre,filtro] of [
    ['silencio de 2,5 a 5,5 s y de 7 a 10,5 s',"volume=0:enable='between(t,2.5,5.5)+between(t,7,10.5)'"],
    ['una palabra 12 dB más baja',"volume=0.25:enable='between(t,2.8,3.3)'"],
    ['silencio en el hueco entre las dos frases',"volume=0:enable='between(t,5.3,5.95)'"]
  ]) await t.test(nombre,async()=>{
    await otroAudio(master,part,filtro)
    await assert.rejects(publicar(dir),/QA AUDIO/)
  })
},

async corridas(t,{formato,dir,master,part,base,corrida}) {
  await t.test('una recodificación fiel del audio pasa',async()=>{
    await otroAudio(master,part,'anull')
    console.log(await publicar(dir))
  })
  for (const [nombre,filtro] of [
    // Palabras sin ráfaga marcada: las marcas siguen en su lugar.
    ['la primera frase corrida 100 ms después de su ráfaga',corrido(84000,252000)],
    ['una sola palabra corrida 100 ms',corrido(132000,160800)]
  ]) await t.test(nombre,async()=>{
    await otroAudio(master,part,filtro)
    await assert.rejects(publicar(dir),/QA AUDIO/)
  })
}
}

export const candidato=(formato,parte)=>
test(formato+': la imagen y el audio del candidato se comparan con lo compuesto',async t=>{
  mkdirSync('build',{recursive:true})
  const raiz=mkdtempSync('build/verificacion-')
  t.after(()=>rmSync(raiz,{recursive:true,force:true}))
  console.log(await demoCompartida(t,raiz,formato))
  const dir=copia(raiz+'/'+formato)
  const master=dir+'/salida.mp4', part=dir+'/salida.part.mp4'

  const base=dir+'/base.mp4'
  copyFileSync(master,base)
  const corrida=JSON.parse(readFileSync(dir+'/linea.json')).corrida
  await partes[parte](t,{formato,dir,master,part,base,corrida})
})
