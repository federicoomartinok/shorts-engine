import { porCuadro } from './reloj.mjs'

export const VENTANA = 4800

// Correlación normalizada de mezcla[a, b) contra el audio corrido hasta 6400
// muestras (133 ms) a cada lado. Se busca cada 4 muestras y se afina alrededor del máximo.
export function correlacion(audio,mezcla,a,b) {
  let energia=0
  for (let j=a;j<b;j+=4) energia+=mezcla[j]**2
  function en(d) {
    let suma=0,potencia=0
    for (let j=a;j<b;j+=4) {
      const x=audio[j+d]||0
      suma+=x*mezcla[j]
      potencia+=x*x
    }
    return suma/Math.sqrt(energia*potencia||1)
  }
  const grueso=[]
  let r=-1, desfase=0
  for (let d=-6400;d<=6400;d+=4) {
    const v=en(d)
    grueso.push([d,v])
    if (v>r) { r=v; desfase=d }
  }
  const centro=desfase
  for (let d=centro-3;d<=centro+3;d++) {
    const v=en(d)
    if (v>r) { r=v; desfase=d }
  }
  const ambiguo=grueso.some(([d,v])=>Math.abs(d-desfase)>800 && v>r*0.85)
  return {r,desfase,ambiguo}
}

// Energía de la diferencia sobre la energía esperada, ventana por ventana. A
// diferencia de la correlación, también ve un cambio de nivel.
export function residuos(audio,mezcla,desfase) {
  const lista=[]
  for (let a=0;a<mezcla.length;a+=VENTANA) {
    const b=Math.min(a+VENTANA,mezcla.length)
    let error=0, energia=0
    for (let j=a;j<b;j++) {
      error+=((audio[j+desfase]||0)-mezcla[j])**2
      energia+=mezcla[j]**2
    }
    // El piso (-60 dB) evita dividir por un silencio.
    lista.push(error/Math.max(energia,(b-a)*1e-6))
  }
  return lista
}

// Fijados con controles: el candidato fiel, también recodificado a 96k, correla
// 0,9996 o más y deja un residuo de hasta 0,0094. Una palabra 12 dB más baja
// correla 0,954 y deja 0,56; un silencio deja 1.
export const PARECIDO = 0.98
export const RESIDUO = 0.05
// Desvío de audio admitido: un cuadro, y nunca más de 1600 muestras (33 ms).
// Son 1600 a 24, 25 y 30 fps, 960 a 50 y 800 a 60.
const MAXIMO = 1600
export const desvioMaximo = fps => Math.min(porCuadro(fps),MAXIMO)

export function comprobarVoz(audio,mezcla,frases,fps) {
  const tope=desvioMaximo(fps)
  function ubicar(nombre,a,b) {
    const c=correlacion(audio,mezcla,a,b)
    if (c.ambiguo) throw Error('QA AUDIO '+nombre+' ambiguo')
    if (!(c.r>=PARECIDO)) throw Error('QA AUDIO '+nombre+' no coincide con la mezcla '+c.r.toFixed(3))
    if (!(Math.abs(c.desfase)<=tope)) throw Error('QA AUDIO '+nombre+' corrido '+c.desfase+' muestras')
    return c
  }
  // Las frases van primero: dicen cuál falló.
  const porFrase=frases.map(f=>ubicar('frase '+f.id,f.desde,f.hasta))
  const total=ubicar('total',0,mezcla.length)
  const lista=residuos(audio,mezcla,total.desfase)
  const peor=lista.indexOf(Math.max(...lista))
  if (!(lista[peor]<=RESIDUO))
    throw Error('QA AUDIO a los '+peor*VENTANA/48000+' s difiere de la mezcla '+lista[peor].toFixed(3))
  return {parecido:Math.min(total.r,...porFrase.map(c=>c.r)),residuo:lista[peor]}
}
