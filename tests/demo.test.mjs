import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync,mkdtempSync,rmSync,readFileSync,statSync,existsSync,copyFileSync,writeFileSync,readdirSync } from 'node:fs'
import { hash } from '../scripts/reglas.mjs'
import { trabajo } from '../src/trabajo.mjs'
import { componer } from '../src/componer.mjs'
import { leer } from '../src/leer.mjs'
import { EN_PRUEBA, solo, demo, copia } from './comun.mjs'
import { proceso } from '../src/proceso.mjs'
import { inspeccionar,pistas,nivel,publicar,sincronia } from '../src/verificar.mjs'

for (const formato of EN_PRUEBA) test(formato+': fallo previo impide componer',async()=>{
  const datos=solo(formato)
  datos.escenas[1].veredicto.en='fin-0'
  let arranco=false
  await assert.rejects(trabajo('build/trampa',datos,()=>{arranco=true}),/EVENTO_FUERA_DE_ESCENA/)
  assert.equal(arranco,false)
})

test('silencio, marcas ausentes y niveles fuera de margen bloquean',()=>{
  const y=Buffer.alloc(360), pcm=new Float32Array(576000)
  assert.throws(()=>sincronia(pcm,y),/INCONCLUSA marcas/)
  for(const i of [30,180,330]) y[i]=210
  assert.throws(()=>sincronia(pcm,y),/INCONCLUSA ráfaga/)
  assert.throws(()=>nivel('Summary: I: -14 LUFS Peak: -1.4 dBTP'),/pico/)
  assert.throws(()=>nivel('Summary: I: -15.1 LUFS Peak: -2 dBTP'),/LUFS/)
})

for (const formato of EN_PRUEBA) test(formato+': máster, fallos de pistas y candidatos con audio desplazado',async t=>{
  mkdirSync('build',{recursive:true})
  const raiz=mkdtempSync('build/test-')
  t.after(()=>rmSync(raiz,{recursive:true,force:true}))
  let normalizada
  const [informe]=await demo(raiz,solo(formato),(l,ruta,config)=>componer(l,ruta,{
    ...config,alAvanzar({etapa}){
      assert.notEqual(etapa,'corrección')
      if(etapa==='medir mezcla') normalizada=readFileSync(ruta+'/mezcla.wav')
    }
  }))
  const dir=copia(raiz+'/'+formato)
  assert.deepEqual(readFileSync(dir+'/mezcla.wav'),normalizada)
  console.log(informe)
  assert.equal(informe.cuadros,360)
  assert.equal(informe.desvios.length,3)
  const master=dir+'/salida.mp4', part=dir+'/salida.part.mp4'
  const huella=()=>[hash(readFileSync(master)),statSync(master).mtimeMs]
  const original=huella()
  const datos=await inspeccionar(master)
  const linea=JSON.parse(readFileSync(dir+'/linea.json'))
  console.log('Demo',formato,linea.hashAudio,linea.hashFirmas)
  if(process.platform==='win32') {
    assert.ok(linea.hashAudio.startsWith('cb4d453f'))
    assert.ok(linea.hashFirmas.startsWith(formato==='horizontal'?'5f53c6c1':'e97ebb77'))
  }
  pistas(datos,linea)
  const {verificar}=await import('../src/verificar.mjs')
  console.log('HASH',formato,linea.hashAudio,linea.hashFirmas)
  for(const kb of [0,192,96]){
    if(kb) await proceso('copia',['-y','-i',master,'-c:v','copy','-af','atrim=end_sample=576000','-c:a','aac','-b:a',kb+'k',dir+'/otro.mp4'])
    const {bandas}=await verificar(kb?dir+'/otro.mp4':master,dir,linea.corrida)
    console.log('METRIC',formato,kb,...bandas)
  }
  for (const [cambiar,error] of [
    [d=>d.streams.pop(),/dos pistas/],
    [d=>d.streams[0].width=10,/video/],
    [d=>d.streams[1].sample_rate='44100',/audio/],
    [d=>d.streams[0].color_transfer='unknown',/color/],
    [d=>d.streams[0].sample_aspect_ratio='2:1',/aspecto/],
    ...['Display Matrix','Stereo 3D','Spherical Mapping','Frame Cropping'].map(tipo=>
      [d=>d.streams[0].side_data_list=[{side_data_type:tipo}],/orientación/]),
    [d=>d.streams[1].start_pts++,/inicio/],
    [d=>d.streams[0].duration_ts--,/fin/],
    [d=>d.frames.splice(d.frames.findIndex(f=>!f.stream_index),1),/cuadros/],
    [d=>d.frames.find(f=>!f.stream_index).pts++,/PTS video/],
    [d=>d.frames.find(f=>f.stream_index).pts++,/PTS audio/],
    [d=>d.frames.findLast(f=>f.stream_index).nb_samples=0,/fin decodificado/]
  ]) {
    const copia=structuredClone(datos)
    cambiar(copia)
    assert.throws(()=>pistas(copia,linea),error)
  }
  // Sin declarar se reproduce como 1:1.
  for (const sar of [undefined,'0:1','1:1']) {
    const copia=structuredClone(datos)
    copia.streams[0].sample_aspect_ratio=sar
    pistas(copia,linea)
  }
  for(const [filtro,error] of [
    ['adelay=3200S:all=1,atrim=end_sample=576000',/SINCRONIA .*desvío 2/],
    ['atrim=start_sample=3200,asetpts=PTS-STARTPTS,apad=whole_len=576000',/SINCRONIA .*desvío -2/],
    ['lowpass=f=350:p=2,volume=3dB,atrim=end_sample=576000',/LUFS/],
    ['atrim=end_sample=576000,areverse',/INCONCLUSA/]
  ]) {
    await proceso('copia',['-y','-i',master,'-c:v','copy','-af',filtro,'-c:a','aac','-b:a','192k',part])
    await assert.rejects(publicar(dir),error)
    assert.ok(existsSync(part))
    assert.deepEqual(huella(),original)
  }
  await t.test('si falla el reemplazo se conservan candidato y destino',async()=>{
    const bloqueo=dir+'/bloqueo'
    const destino=bloqueo+'/salida.mp4', candidato=bloqueo+'/salida.part.mp4'
    mkdirSync(destino,{recursive:true})
    writeFileSync(destino+'/testigo','intacto')
    copyFileSync(master,candidato)
    for (const nombre of ['linea.json','firmas.bin','mezcla.wav']) copyFileSync(dir+'/'+nombre,bloqueo+'/'+nombre)
    await assert.rejects(publicar(bloqueo),e=>{
      assert.ok(e.message.startsWith('No se pudo reemplazar el máster. Se conserva '+candidato+' '))
      return true
    })
    assert.equal(hash(readFileSync(candidato)),original[0])
    assert.deepEqual(readdirSync(destino),['testigo'])
    assert.equal(readFileSync(destino+'/testigo','utf8'),'intacto')
  })
})
