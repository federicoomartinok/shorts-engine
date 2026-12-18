// Los cuadros esperados están escritos a mano: no salen del compilador.
import test from 'node:test'
import assert from 'node:assert/strict'
import { setPriority } from 'node:os'
import { leer } from '../src/leer.mjs'
import { compilar, agrupar } from '../src/compilar.mjs'
import { sintetizar } from '../src/audio.mjs'
import { EN_PRUEBA, salidaDe } from './comun.mjs'

setPriority(10)
const con = (lado,cambios) => {
  const d=leer()
  Object.assign(d.escenas[0],cambios)
  for (const [i,p] of Object.entries(lado)) Object.assign(d.palabras.lado[i],p)
  return d
}
const pregunta = async (d,formato) => (await compilar(d,{salida:salidaDe(formato,d)})).escenas[0]
const vista = e => e.subtitulos.map(s=>[s.texto,s.inicio,s.fin])
// El fondo que sintetizar pone debajo de la voz.
const fondo = i => Math.fround(0.04*Math.sin(i*2*Math.PI*150/48000)*(1+0.3*Math.sin(i*2*Math.PI/24000)))
function suena(linea,desde,hasta) {
  const b=sintetizar(linea), audio=new Float32Array(b.buffer,b.byteOffset,b.length/4)
  let pico=0
  for (let i=desde;i<hasta;i++) pico=Math.max(pico,Math.abs(audio[i]-fondo(i)))
  return pico>0.1
}

for (const formato of EN_PRUEBA) for (const recortarVoz of [false,true])
  test(formato+': «Un» de 700 muestras'+(recortarVoz ? ' con recortarVoz' : ''),async ()=>{
    const d=con({0:{inicio:48000,fin:48700}},{recortarVoz})
    const e=await pregunta(d,formato)
    assert.deepEqual(vista(e),
      [['Un cuadrado',30,75],['tiene',84,99],['cuatro',108,129],['lados',138,156]])
    assert.deepEqual(e.voz[0].palabras.slice(0,2),[{muestra:48000,largo:700},{muestra:86400,largo:33600}])
    const linea=await compilar(d,{salida:salidaDe(formato,d)})
    assert.ok(suena(linea,48000,48700))
    // El hueco hasta «cuadrado» sigue mudo, y sin la palabra no suena.
    assert.equal(suena(linea,48700,86400),false)
    linea.escenas[0].voz[0].palabras.shift()
    assert.equal(suena(linea,48000,48700),false)
  })

for (const formato of EN_PRUEBA) test(formato+': recortar no borra una palabra sin cuadro',async ()=>{
  // La ventana corta en 192000: «tiene» está adentro y «lados» afuera.
  const d=con({2:{inicio:133601,fin:135199}},{ventana:192000,recortarVoz:true})
  d.total=0
  d.escenas.pop()
  const linea=await compilar(d,{salida:salidaDe(formato,d)})
  assert.deepEqual(vista(linea.escenas[0]),[['Un',30,45],['cuadrado',54,75],['tiene cuatro',84,120]])
  assert.deepEqual(linea.escenas[0].voz[0].palabras.slice(2),
    [{muestra:133601,largo:1598},{muestra:172800,largo:19200}])
  assert.ok(suena(linea,133601,135199))
})

test('una palabra breve que cruza un borde ocupa su cuadro',async ()=>{
  // 700 muestras, igual que «Un», pero de un lado al otro de 48800.
  const e=await pregunta(con({0:{inicio:48400,fin:49100}}),'horizontal')
  assert.deepEqual(vista(e)[0],['Un',30,31])
})

test('la última sin cuadro va con la anterior',async ()=>{
  const e=await pregunta(con({4:{inicio:220800,fin:221500}}),'horizontal')
  assert.deepEqual(vista(e).at(-1),['cuatro lados',108,138])
})

test('sin video donde sonar se rechaza con su código',async ()=>{
  // La ventana llega a 96700 y el video termina en 96000.
  const d=con({},{ventana:96700,recortarVoz:true})
  d.escenas.pop()
  d.total=0
  d.palabras.lado=[{palabra:'Un',inicio:0,fin:24000},{palabra:'lado',inicio:96100,fin:96600}]
  await assert.rejects(()=>pregunta(d,'horizontal'),/pregunta lado PALABRA_SIN_CUADRO/)
})

// Los mismos tramos a 24, 30 y 60 fps: 2000, 1600 y 800 muestras por cuadro.
test('agrupar solo mira los cuadros',()=>{
  const palabras=[{inicio:48000,fin:48700},{inicio:86400,fin:120000},{inicio:133601,fin:135199}]
  for (const [fps,largos] of [[24,[2,1]],[30,[3]],[60,[1,1,1]]]) {
    const instante=m=>Math.round(m/(48000/fps))
    assert.deepEqual(agrupar(palabras,instante).map(g=>g.length),largos,fps+' fps')
  }
})
