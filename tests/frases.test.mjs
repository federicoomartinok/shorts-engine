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

// El umbral descarta un falso parecido bastante bueno: con impulsos
// desparejos, uno fuera de la grilla, la coincidencia en cero da 0.89 con
// todas las muestras. Si el umbral bajara de ahí, la búsqueda entera no se
// repetiría y el desfase real volvería a informarse cero.
test('un falso parecido de 0.89 no tapa el desfase real',()=>{
  const mezcla=new Float32Array(48000)
  mezcla[4799]=.4
  mezcla[8000]=.78
  const audio=new Float32Array(48000)
  audio[8000]=.4
  audio[11201]=.78
  const {r,desfase}=correlacion(audio,mezcla,0,48000)
  assert.ok(r>.99,'la búsqueda entera encuentra el desfase real')
  assert.equal(desfase,3201)
})
