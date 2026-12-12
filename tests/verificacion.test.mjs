import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync,existsSync,mkdirSync,mkdtempSync,rmSync } from 'node:fs'
import { setPriority } from 'node:os'
import { proceso } from '../src/proceso.mjs'
import { EN_PRUEBA, solo, demo } from './comun.mjs'
import { publicar } from '../src/verificar.mjs'
import { comparar,CELDAS,TOLERANCIA,DISTINTO } from '../src/firma.mjs'
import { comprobarVoz } from '../src/voz.mjs'

setPriority(10)

// Recodifica el máster con otra imagen y deja el audio intacto.
export const otraImagen = (master,part,filtro)=>proceso('copia',['-y','-i',master,'-vf',filtro,
  '-fps_mode','passthrough','-c:v','libx264','-preset','veryfast','-threads:v','4','-crf','16',
  '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',
  '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709','-c:a','copy',part])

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

for (const formato of EN_PRUEBA)
test(formato+': la imagen y el audio del candidato se comparan con lo compuesto',async t=>{
  mkdirSync('build',{recursive:true})
  const raiz=mkdtempSync('build/verificacion-'), dir=raiz+'/'+formato
  t.after(()=>rmSync(raiz,{recursive:true,force:true}))
  console.log(await demo(raiz,solo(formato)))
  const master=dir+'/salida.mp4', part=dir+'/salida.part.mp4'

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
  for (const [nombre,filtro] of [
    ['silencio de 2,5 a 5,5 s y de 7 a 10,5 s',"volume=0:enable='between(t,2.5,5.5)+between(t,7,10.5)'"],
    // Palabras sin ráfaga marcada: las marcas siguen en su lugar.
    ['la primera frase corrida 100 ms después de su ráfaga',corrido(84000,252000)],
    ['una sola palabra corrida 100 ms',corrido(132000,160800)],
    ['una palabra 12 dB más baja',"volume=0.25:enable='between(t,2.8,3.3)'"],
    ['silencio en el hueco entre las dos frases',"volume=0:enable='between(t,5.3,5.95)'"]
  ]) await t.test(nombre,async()=>{
    await otroAudio(master,part,filtro)
    await assert.rejects(publicar(dir),/QA AUDIO/)
  })
})

const PRODUCIDOS=['salida.part.mp4','linea.json','firmas.bin','mezcla.wav']

for (const formato of EN_PRUEBA) test(formato+': solo se publica lo compuesto en esta corrida',async t=>{
  mkdirSync('build',{recursive:true})
  const raiz=mkdtempSync('build/viejo-'), dir=raiz+'/'+formato
  t.after(()=>rmSync(raiz,{recursive:true,force:true}))
  await demo(raiz,solo(formato))
  // Una corrida anterior, completa y válida, que quedó sin publicar.
  copyFileSync(dir+'/salida.mp4',dir+'/salida.part.mp4')
  for (const nombre of PRODUCIDOS) copyFileSync(dir+'/'+nombre,dir+'/anterior-'+nombre)

  await t.test('un render que no escribe nada no publica el candidato anterior',async()=>{
    await assert.rejects(demo(raiz,solo(formato),async()=>{}),/no escribió el candidato/)
    assert.equal(existsSync(dir+'/salida.part.mp4'),false)
  })
  await t.test('un candidato de otra corrida no se publica aunque reaparezca',async()=>{
    await assert.rejects(demo(raiz,solo(formato),async()=>{
      for (const nombre of PRODUCIDOS) copyFileSync(dir+'/anterior-'+nombre,dir+'/'+nombre)
    }),/otra corrida/)
  })
})

test('firmas: tolerancia de compresión y parecido con los vecinos',()=>{
  // Cada cuadro aclara una celda un poco más: dentro de la tolerancia, los vecinos
  // solo se distinguen por el parecido.
  const paso=DISTINTO+1
  const serie=niveles=>Buffer.from(niveles.flatMap(n=>[n,...Array(CELDAS-1).fill(50)]))
  const compuestas=serie([50,50+paso,50+2*paso,50+3*paso])
  assert.equal(comparar(compuestas,serie([50,50+paso,50+2*paso,50+3*paso]),4),0)
  assert.ok(paso<=TOLERANCIA)
  assert.throws(()=>comparar(compuestas,serie([50,50,50+2*paso,50+3*paso]),4),/cuadro 1 se parece al 0/)
  assert.throws(()=>comparar(compuestas,serie([50+TOLERANCIA+1,50+paso,50+2*paso,50+3*paso]),4),/difiere/)
  assert.throws(()=>comparar(compuestas,compuestas.subarray(CELDAS),4),/cantidad/)
  // Donde la imagen no cambia, los vecinos son iguales y no se les exige nada.
  const quieta=serie([50,50,50,50])
  assert.equal(comparar(quieta,quieta,4),0)
})

test('un parecido ambiguo bloquea',()=>{
  // Un tono puro coincide igual de bien en cada período: no se sabe dónde quedó.
  const tono=Float32Array.from({length:48000},(_,i)=>Math.sin(2*Math.PI*i/48))
  assert.throws(()=>comprobarVoz(tono,tono,[{id:'tono',desde:9600,hasta:38400}]),/ambiguo/)
})
