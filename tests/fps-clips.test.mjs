import test from 'node:test'
import assert from 'node:assert/strict'
import { setPriority } from 'node:os'
import { proceso } from '../src/proceso.mjs'
import { publicar } from '../src/verificar.mjs'
import { desvioMaximo } from '../src/voz.mjs'
import { FPS } from '../src/reloj.mjs'
import { copia, otraImagen } from './comun.mjs'
import { carpeta } from './carpetas.mjs'
import { clip, renderizar } from './clips.mjs'

setPriority(10)

const atrasar=(origen,destino,muestras)=>proceso('copia',['-y','-i',origen,'-c:v','copy',
  '-af','adelay='+muestras+'S:all=1,atrim=end_sample=96000','-c:a','aac','-b:a','192k',destino])

// En vertical alcanza un caso: el reloj no depende del formato.
const CASOS=[...FPS.map(fps=>['horizontal',fps]),['vertical',60]]

for (const [formato,fps] of CASOS) test(formato+' a '+fps+' fps: clip de 2 s',async t=>{
  const raiz=carpeta(t,'fps')
  const informe=await renderizar(raiz,formato,clip(fps),fps)
  console.log(fps,informe)
  assert.equal(informe.cuadros,2*fps)
  assert.equal(informe.desvios.length,1)
  const dir=copia(raiz+'/'+formato)
  const master=dir+'/salida.mp4', part=dir+'/salida.part.mp4'

  await t.test('con un cuadro de menos se rechaza',async()=>{
    await otraImagen(master,part,"select='lt(n,"+(2*fps-1)+")'")
    await assert.rejects(publicar(dir),/QA (inicio o fin video|cuadros)/)
  })
  await t.test('con otros fps que los declarados se rechaza',async()=>{
    await otraImagen(master,part,'fps='+FPS[(FPS.indexOf(fps)+1)%FPS.length])
    await assert.rejects(publicar(dir),/QA formato de video/)
  })
  await t.test('el audio pasado del desvío se rechaza',async()=>{
    await atrasar(master,part,desvioMaximo(fps)+320)
    await assert.rejects(publicar(dir),/QA SINCRONIA/)
  })
})
