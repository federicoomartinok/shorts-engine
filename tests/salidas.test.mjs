import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,statSync } from 'node:fs'
import { setPriority } from 'node:os'
import { hash } from '../scripts/reglas.mjs'
import { leer } from '../src/leer.mjs'
import { compilar } from '../src/compilar.mjs'
import { trabajo } from '../src/trabajo.mjs'
import { componer } from '../src/componer.mjs'
import { mezclar } from '../src/audio.mjs'
import { proceso } from '../src/proceso.mjs'
import { publicar } from '../src/verificar.mjs'
import { MARCAS_DEMO } from '../src/formatos.mjs'
import { EN_PRUEBA, salidaDe, solo, demo } from './comun.mjs'

setPriority(10)

// Todo lo que no puede depender del formato.
const tiempos=l=>({cuadros:l.cuadros,eventos:l.eventos,marcas:l.marcas,
  escenas:l.escenas.map(({id,base,inicio,fin,muestras,subtitulos})=>({id,base,inicio,fin,muestras,subtitulos}))})

function carpeta(t,nombre) {
  mkdirSync('build',{recursive:true})
  const dir=mkdtempSync('build/'+nombre+'-')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}

const atrasar=(origen,destino,muestras,total)=>proceso('copia',['-y','-i',origen,'-c:v','copy',
  '-af','adelay='+muestras+'S:all=1,atrim=end_sample='+total,'-c:a','aac','-b:a','192k',destino])

test('las dos salidas de un mismo guion',async t=>{
  const dir=carpeta(t,'salidas')
  const informes=await demo(dir)
  assert.deepEqual(informes.map(i=>i.salida),['horizontal','vertical'])
  const lineas=EN_PRUEBA.map(f=>JSON.parse(readFileSync(dir+'/'+f+'/linea.json')))

  await t.test('mismos tiempos, eventos y mezcla',async()=>{
    assert.deepEqual(tiempos(lineas[1]),tiempos(lineas[0]))
    assert.equal(lineas[1].hashAudio,lineas[0].hashAudio)
    assert.notDeepEqual(lineas[1].zona,lineas[0].zona)
    // Un evento o una palabra corridos en uno de los dos se ven.
    const movido=leer()
    movido.escenas[1].veredicto.en='@cierto+0.1'
    movido.palabras.forma[0].fin+=4800
    const otra=compilar(movido,{salida:salidaDe('vertical',movido),marcas:MARCAS_DEMO})
    assert.throws(()=>assert.deepEqual(tiempos(otra),tiempos(lineas[0])))
    const aparte=carpeta(t,'mezcla')
    assert.notEqual(hash(readFileSync(await mezclar(otra,aparte))),lineas[0].hashAudio)
  })

  const master=f=>dir+'/'+f+'/salida.mp4'
  const huella=f=>[hash(readFileSync(master(f))),statSync(master(f)).mtimeMs]
  for (const [nombre,sabotear,error] of [
    ['el render de la segunda se cae',async()=>{ throw Error('se cayó') },/se cayó/],
    ['el candidato de la segunda no pasa la verificación',async(l,d)=>{
      await componer(l,d)
      await atrasar(d+'/salida.part.mp4',d+'/corrido.mp4',3200,576000)
      renameSync(d+'/corrido.mp4',d+'/salida.part.mp4')
    },/QA /]
  ]) await t.test('si '+nombre+', la primera y el máster anterior quedan',async()=>{
    const antes=EN_PRUEBA.map(huella)
    await assert.rejects(demo(dir,leer(),(l,d)=>l.formato==='vertical' ? sabotear(l,d) : componer(l,d)),error)
    // La primera se volvió a publicar entera; la segunda no se tocó.
    assert.notDeepEqual(huella('horizontal'),antes[0])
    assert.deepEqual(huella('vertical'),antes[1])
    assert.equal(existsSync(dir+'/horizontal/salida.part.mp4'),false)
    assert.equal(existsSync('build/render.lock'),false)
  })

  await t.test('un error de composición en la segunda impide tocar la primera',async()=>{
    const antes=EN_PRUEBA.map(huella), datos=leer()
    datos.escenas[0].texto='W'.repeat(9)
    await assert.rejects(demo(dir,datos),/vertical pregunta texto/)
    assert.deepEqual(EN_PRUEBA.map(huella),antes)
  })
})

// Ocho segundos sin ráfagas ni marcas: una voz de 2 s en una ventana de 3 s y
// una de 6 s recortada a 5 s.
function clip() {
  const datos=leer()
  const toma=(palabra,n,paso)=>Array.from({length:n},(_,i)=>
    ({palabra,inicio:i*paso+4800,fin:i*paso+28800}))
  datos.palabras={corta:toma('uno',2,57600),larga:toma('dos',6,48000)}
  datos.total=0
  const escena=(id,toma,ventana,extra)=>({id,anim:'tarjeta',toma,rotulo:id.toUpperCase(),
    texto:'Sin marcas',frase:datos.palabras[toma].map(p=>p.palabra).join(' '),ventana,...extra})
  datos.escenas=[escena('antes','corta',144000),escena('despues','larga',240000,{recortarVoz:true})]
  return datos
}

for (const formato of EN_PRUEBA) test(formato+': un clip de 8 s sin marcas',async t=>{
  const raiz=carpeta(t,'clip'), dir=raiz+'/'+formato
  const [informe]=await trabajo(raiz,solo(formato,clip()))
  console.log(informe)
  assert.equal(informe.cuadros,240)
  assert.deepEqual(informe.desvios,[])
  assert.deepEqual(JSON.parse(readFileSync(dir+'/linea.json')).marcas,[])
  await atrasar(dir+'/salida.mp4',dir+'/salida.part.mp4',3200,384000)
  await assert.rejects(publicar(dir),/QA AUDIO .*corrido 3\d{3} muestras/)
})
