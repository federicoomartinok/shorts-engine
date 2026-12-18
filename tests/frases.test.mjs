import test from 'node:test'
import assert from 'node:assert/strict'
import { frases, correlacion } from '../src/voz.mjs'

function comprobar(mezcla,desfase) {
  const prueba=frases([{id:'larga',voz:[{toma:'a',muestra:0,largo:mezcla.length,palabras:[{muestra:0,largo:mezcla.length}]}]}])
  const pares=new Float32Array(2*mezcla.length)
  for(let i=0;i<mezcla.length;i++) {
    pares[2*i]=mezcla[i-desfase]??0
    pares[2*i+1]=mezcla[i]
  }
  prueba.medir(pares)
  prueba.terminar()
}

// Una referencia no periódica seguida de un último tramo de silencio digital.
const larga=new Float32Array(7*48000)
let estado=1
for(let i=0;i<5*48000;i++) {
  estado=(Math.imul(1664525,estado)+1013904223)>>>0
  larga[i]=estado/2**32-.5
}

test('la cola muda de una frase larga no inventa un desfase',()=>{
  comprobar(larga,0)
})

test('la cola muda no oculta un desfase real de dos cuadros',()=>{
  assert.throws(()=>comprobar(larga,3200),/corrido 3200 muestras/)
})

test('un impulso muy tenue todavía permite medir el desfase',()=>{
  const tenue=new Float32Array(48000)
  tenue[8000]=2**-20
  comprobar(tenue,0)
  assert.throws(()=>comprobar(tenue,3200),/corrido 3200 muestras/)
})

// La correlación salteada mira una de cada cuatro muestras: un impulso en
// cualquiera de las otras tres le deja energía cero.
for(const fase of [0,1,2,3]) test('un impulso en la fase '+fase+' se mide con todas las muestras',()=>{
  const impulso=new Float32Array(48000)
  impulso[8000+fase]=.5
  comprobar(impulso,0)
  assert.throws(()=>comprobar(impulso,3200),/corrido 3200 muestras/)
})

// La búsqueda de a cuatro no ve un pico fuera de su grilla.
test('un impulso corrido fuera de la grilla informa su desfase real',()=>{
  const impulso=new Float32Array(48000)
  impulso[8000]=.5
  assert.throws(()=>comprobar(impulso,3201),/corrido 3201 muestras/)
})

for(const desfase of [1,2,3]) test('un impulso corrido '+desfase+' muestras pasa',()=>{
  const impulso=new Float32Array(48000)
  impulso[8000]=.5
  comprobar(impulso,desfase)
})

// Dos impulsos iguales pueden dar una coincidencia falsa en cero a la grilla
// de cuatro muestras: uno cae fuera de la grilla y el otro, corrido, cae dentro.
test('dos impulsos iguales corridos 3201 muestras informan su desfase real',()=>{
  const impulso=new Float32Array(48000)
  impulso[4799]=.5
  impulso[8000]=.5
  comprobar(impulso,0)
  assert.throws(()=>comprobar(impulso,3201),/corrido 3201 muestras/)
})

// Una cadena de nueve impulsos iguales separados 3201 muestras deja a la
// búsqueda de a cuatro un falso parecido en cero: con todas las muestras vale
// 8/9 (0.8888888888888888). Si el umbral bajara por debajo de ese valor, la
// búsqueda entera no se repetiría y el desfase real volvería a informarse cero.
test('un falso parecido de 8/9 no tapa el desfase real',()=>{
  const mezcla=new Float32Array(48000)
  const audio=new Float32Array(48000)
  for(let i=0;i<9;i++) {
    mezcla[4000+i*3201]=1
    audio[4000+i*3201+3201]=1
  }
  const {r,desfase}=correlacion(audio,mezcla,0,48000)
  assert.ok(r>.99,'la búsqueda entera encuentra el desfase real')
  assert.equal(desfase,3201)
})

// La grilla de cuatro muestras ve una coincidencia lejana en 1600 con
// correlación 0.8, pero con todas las muestras baja a 0.7302967433402214.
// No es ambigua.
test('una coincidencia lejana de la grilla que no se sostiene no marca ambigüedad',()=>{
  const mezcla=new Float32Array(48000)
  const audio=new Float32Array(48000)
  for(let i=0;i<5;i++) {
    mezcla[4000+i*1600]=1
    audio[4000+i*1600]=1
  }
  mezcla[4001]=1
  const {r,desfase,ambiguo}=correlacion(audio,mezcla,0,48000)
  assert.equal(r,Math.sqrt(5/6))
  assert.equal(desfase,0)
  assert.equal(ambiguo,false)
})

// Una señal de periodo 1600 con el audio corrido dos muestras. Con la grilla
// de a cuatro, el punto 1600 da 0.983; con todas las muestras ese punto da
// cero porque la mezcla alterna cada cuatro. El pico real de esa repetición
// cae en 1602, dos muestras más allá del punto de la grilla y dentro del
// afinado. Si el afinado mirara solo el punto de la grilla, la repetición de
// 1600 pasaría inadvertida.
test('el afinado alrededor de la grilla ve un pico a dos muestras del punto',()=>{
  const N=48000, periodo=1600
  const base=new Float32Array(periodo)
  for(let j=0;j<periodo;j++) if(j%4===0) base[j]=(j/4)%2===0?1:-1
  for(let j=0;j<periodo;j++) if(j%4===2) base[j]=base[(j+2)%periodo]
  const mezcla=new Float32Array(N)
  const audio=new Float32Array(N)
  for(let j=0;j<N;j++) mezcla[j]=base[j%periodo]
  for(let j=2;j<N;j++) audio[j]=mezcla[j-2]
  const {r,desfase,ambiguo}=correlacion(audio,mezcla,0,N)
  assert.ok(r>.9,'la correlación principal explica la señal')
  assert.equal(desfase,2)
  assert.equal(ambiguo,true)
})
