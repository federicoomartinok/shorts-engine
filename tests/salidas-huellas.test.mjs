import test from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync,readFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { leer } from '../src/leer.mjs'
import { componer } from '../src/componer.mjs'
import { publicar } from '../src/verificar.mjs'
import { EN_PRUEBA, solo, dosTomas, demo, trabajo, copia, atrasar } from './comun.mjs'
import { aprobadas, carpeta } from './carpetas.mjs'

setPriority(10)

test('las dos salidas de un mismo guion',async t=>{
  await t.test('si un archivo ya verificado cambia antes del indicador, no se publica',async()=>{
    // Arma su propio estado aprobado para no depender de las pruebas anteriores.
    const dir=carpeta(t,'huellas')
    await demo(dir)
    const antes=aprobadas(dir)
    let primera
    await assert.rejects(demo(dir,leer(),async(l,d)=>{
      if(l.formato===EN_PRUEBA[0]) primera=d
      else appendFileSync(primera+'/salida.mp4','x')
      await componer(l,d)
    }),/horizontal salida\.mp4/)
    assert.deepEqual(aprobadas(dir),antes)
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
  const escena=(id,toma,ventana,extra)=>({id,anim:'tarjeta',
    parametros:{rotulo:id.toUpperCase(),texto:'Sin marcas'},voz:[{toma,frase:datos.palabras[toma].map(p=>p.palabra).join(' ')}],ventana,...extra})
  datos.escenas=[escena('antes','corta',144000),escena('despues','larga',240000,{recortarVoz:true})]
  return datos
}

for (const formato of EN_PRUEBA) test(formato+': un clip de 8 s sin marcas',async t=>{
  const raiz=carpeta(t,'clip')
  const [informe]=await trabajo(raiz,solo(formato,clip()))
  const dir=copia(raiz+'/'+formato)
  console.log(informe)
  assert.equal(informe.cuadros,240)
  assert.deepEqual(informe.desvios,[])
  assert.deepEqual(JSON.parse(readFileSync(dir+'/linea.json')).marcas,[])
  await atrasar(dir+'/salida.mp4',dir+'/salida.part.mp4',3200,384000)
  await assert.rejects(publicar(dir),/QA AUDIO .*corrido 3\d{3} muestras/)
})

for (const formato of EN_PRUEBA) test(formato+': dos tomas y una escena muda',async t=>{
  const [informe]=await trabajo(carpeta(t,'tomas'),solo(formato,dosTomas()))
  assert.equal(informe.cuadros,70)
  assert.deepEqual(informe.desvios,[])
})
