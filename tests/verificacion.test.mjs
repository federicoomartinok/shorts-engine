import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync,mkdtempSync,rmSync } from 'node:fs'
import { setPriority } from 'node:os'
import { trabajo } from '../src/trabajo.mjs'
import { proceso } from '../src/proceso.mjs'
import { publicar } from '../src/verificar.mjs'
import { comparar,CELDAS,TOLERANCIA,DISTINTO } from '../src/firma.mjs'

setPriority(10)

// Recodifica el máster con otra imagen y deja el audio intacto.
export const otraImagen = (master,part,filtro)=>proceso('copia',['-y','-i',master,'-vf',filtro,
  '-fps_mode','passthrough','-c:v','libx264','-preset','veryfast','-threads:v','4','-crf','16',
  '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',
  '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709','-c:a','copy',part])

test('la imagen y el audio del candidato se comparan con lo compuesto',async t=>{
  mkdirSync('build',{recursive:true})
  const dir=mkdtempSync('build/verificacion-')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  console.log(await trabajo(dir))
  const master=dir+'/salida.mp4', part=dir+'/salida.part.mp4'

  await t.test('una recodificación fiel pasa',async()=>{
    await otraImagen(master,part,'null')
    console.log(await publicar(dir))
  })
  for (const [nombre,filtro] of [
    ['negro salvo la zona de marcas','drawbox=x=200:y=0:w=1720:h=1080:c=black:t=fill'],
    ['imagen tapada de y=200 para abajo','drawbox=x=0:y=200:w=1920:h=880:c=black:t=fill'],
    ['357 cuadros negros y solo quedan 30, 180 y 330',
      "drawbox=c=black:t=fill:enable='not(eq(n,30)+eq(n,180)+eq(n,330))'"],
    ['3 cuadros repetidos antes del corte y 3 quitados al final de la escena',
      "loop=loop=3:size=1:start=100,select='not(between(n,180,182))',setpts=N/30/TB"]
  ]) await t.test(nombre,async()=>{
    await otraImagen(master,part,filtro)
    await assert.rejects(publicar(dir),/QA IMAGEN/)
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
