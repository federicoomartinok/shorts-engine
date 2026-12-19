// Voces de prueba generadas por código, con los tiempos de cada palabra conocidos.
import { writeFileSync } from 'node:fs'

// Cada palabra es un barrido con algo de ruido y dura según sus letras, con hasta
// un 15 % de diferencia. Un signo deja una pausa; entre palabras, 30 ms.
export function voz(frase,semilla=1) {
  let s=semilla
  const azar=()=>(s=(Math.imul(1664525,s)+1013904223)>>>0)/4294967296
  const trozos=[], palabras=[]
  let largo=0
  const callar=segundos=>{ const n=Math.round(segundos*48000); trozos.push(new Float32Array(n)); largo+=n }
  callar(0.2)
  for(const palabra of frase.split(' ')) {
    const n=Math.round(0.075*palabra.replace(/\P{L}/gu,'').length*(0.85+0.3*azar())*48000)
    const onda=new Float32Array(n), hz=250+500*azar()
    for(let i=0;i<n;i++) {
      const t=i/48000, borde=Math.min(1,i/240,(n-1-i)/240)
      onda[i]=borde*(0.3*Math.sin(2*Math.PI*t*(hz+400*t))+0.02*(2*azar()-1))
    }
    trozos.push(onda)
    palabras.push({palabra,inicio:largo,fin:largo+n})
    largo+=n
    callar(/[.,;:?!]$/.test(palabra) ? 0.35+0.2*azar() : 0.03)
  }
  callar(0.3)
  const audio=new Float32Array(largo)
  let i=0
  for(const t of trozos) { audio.set(t,i); i+=t.length }
  return {audio,palabras}
}

// WAV de 16 bits. Con otra frecuencia se toma la muestra más cercana.
export function wav(ruta,audio,{hz=48000,canales=1}={}) {
  const n=Math.floor(audio.length*hz/48000), bytes=n*canales*2, b=Buffer.alloc(44+bytes)
  b.write('RIFF'); b.writeUInt32LE(36+bytes,4); b.write('WAVEfmt ',8); b.writeUInt32LE(16,16)
  b.writeUInt16LE(1,20); b.writeUInt16LE(canales,22); b.writeUInt32LE(hz,24)
  b.writeUInt32LE(hz*canales*2,28); b.writeUInt16LE(canales*2,32); b.writeUInt16LE(16,34)
  b.write('data',36); b.writeUInt32LE(bytes,40)
  for(let i=0;i<n;i++) {
    const v=Math.round(32767*audio[Math.round(i*48000/hz)])
    for(let c=0;c<canales;c++) b.writeInt16LE(v,44+(i*canales+c)*2)
  }
  writeFileSync(ruta,b)
}
