import { error } from './errores.mjs'
import { porCuadro } from './reloj.mjs'

export const VENTANA = 4800

// Correlación normalizada de mezcla[a, b) contra el audio corrido hasta 6400
// muestras (133 ms) a cada lado. El desfase se prueba cada 4 muestras sobre
// una de cada cuatro muestras de la mezcla, y el candidato se recalcula con
// todas: una coincidencia salteada puede no sostenerse entera. Si la mejor
// correlación no explica la señal, se repite entera de a una muestra.

// Una cadena de nueve impulsos iguales separados 3201 muestras da un falso
// parecido de 8/9 (0.888...) en el desfase cero con todas las muestras. Por
// debajo de 0.9 la mejor correlación no explica la señal y la búsqueda se
// repite entera.
const UMBRAL=.9

export function correlacion(audio,mezcla,a,b,paso=4) {
  let energiaGruesa=0
  for (let j=a;j<b;j+=paso) energiaGruesa+=mezcla[j]**2
  if (!energiaGruesa && paso>1) return correlacion(audio,mezcla,a,b,1)
  let energia=energiaGruesa
  if (paso>1) {
    energia=0
    for (let j=a;j<b;j++) energia+=mezcla[j]**2
  }
  function en(d,salto,base) {
    let suma=0,potencia=0
    // Fuera del audio hay silencio, que no suma: se recorre solo lo que existe.
    // Leer fuera de rango da lo mismo y es varias veces más lento.
    const fin=Math.min(b,audio.length-d)
    for (let j=d<-a ? a+Math.ceil((-d-a)/salto)*salto : a;j<fin;j+=salto) {
      const x=audio[j+d]
      suma+=x*mezcla[j]
      potencia+=x*x
    }
    return suma/Math.sqrt(base*potencia||1)
  }
  const grueso=[]
  let r=-1, desfase=0
  for (let d=-6400;d<=6400;d+=paso) {
    const v=en(d,paso,energiaGruesa)
    grueso.push([d,v])
    if (v>r) { r=v; desfase=d }
  }
  const centro=desfase
  r=-1
  for (let d=centro-paso+1;d<centro+paso;d++) {
    const v=en(d,1,energia)
    if (v>r) { r=v; desfase=d }
  }
  if (!(r>UMBRAL) && paso>1) return correlacion(audio,mezcla,a,b,1)
  function afinado(d) {
    let tope=-1
    for (let k=d-paso+1;k<d+paso;k++) {
      const v=en(k,1,energia)
      if (v>tope) tope=v
    }
    return tope
  }
  const ambiguo=grueso.some(([d,v])=>Math.abs(d-desfase)>800 && v>r*0.85 && afinado(d)>r*0.85)
  return {r,desfase,ambiguo}
}

// Dos pasabajos de primer orden separan el error en tres bandas que
// suman el original. Se conserva el estado entre ventanas de 100 ms.
export const LIMITE_AUDIO=.010
export function bandas() {
  let bajo=0, medio=0
  const maximos=[0,0,0]
  return {
    medir(pares) {
      const suma=[0,0,0]
      for(let i=0;i<pares.length;i+=2) {
        const error=pares[i]-pares[i+1]
        bajo+=.04*(error-bajo)
        medio+=.4*(error-medio)
        suma[0]+=bajo**2
        suma[1]+=(medio-bajo)**2
        suma[2]+=(error-medio)**2
      }
      suma.forEach((s,k)=>{ maximos[k]=Math.max(maximos[k],Math.sqrt(s/(pares.length/2))) })
    },
    maximos,
    terminar() {
      for(const [i,rms] of maximos.entries()) {
        if(!(rms<=LIMITE_AUDIO)) throw error('AUDIO_BANDA',{i,rms,max:LIMITE_AUDIO},'QA AUDIO banda '+i+' RMS '+rms.toFixed(6))
      }
      return maximos
    }
  }
}

export const desvioMaximo = fps => Math.min(porCuadro(fps),1600)

// Una señal periódica puede coincidir en más de una posición. La igualdad
// por bandas no resuelve esa ambigüedad temporal.
// Se busca ambigüedad por frase en tramos iguales de hasta seis segundos. Un
// resto corto se parece a sí mismo unos milisegundos más allá y daría por
// ambiguo un audio correcto.
// Se difiere el diagnóstico para dar prioridad al de las marcas.
export function frases(escenas,fps=30) {
  const tope=desvioMaximo(fps)
  const audio=new Float32Array(6*48000)
  const tomas=escenas.flatMap(e=>e.voz.map(v=>{
    const inicio=v.palabras[0].muestra, fin=v.muestra+v.largo
    const tramo=Math.ceil((fin-inicio)/Math.ceil((fin-inicio)/audio.length))
    return {escena:e.id,toma:v.toma,id:e.id+' toma '+v.toma,inicio,fin,tramo}
  }))
  const mezcla=new Float32Array(audio.length)
  let muestra=0,indice=0,usados=0,ambigua,corrida
  return {
    medir(pares) {
      for(let i=0;i<pares.length;i+=2,muestra++) {
        const toma=tomas[indice]
        if(!toma || muestra<toma.inicio) continue
        const fin=muestra+1===toma.fin
        audio[usados]=pares[i]
        mezcla[usados++]=pares[i+1]
        if(fin || usados===toma.tramo) {
          // Solo el silencio digital carece de referencia temporal. Revisar
          // todas las muestras, incluso las que no toma la correlación.
          if(mezcla.subarray(0,usados).some(x=>x!==0)) {
            const {ambiguo,desfase}=correlacion(audio.subarray(0,usados),mezcla,0,usados)
            if(ambiguo) ambigua=toma
            if(Math.abs(desfase)>tope) corrida={...toma,desfase}
          }
          usados=0
          if(fin) indice++
        }
      }
    },
    terminar() {
      if(ambigua!==undefined) throw error('FRASE_AMBIGUA',{escena:ambigua.escena,toma:ambigua.toma},'QA AUDIO frase '+ambigua.id+' ambiguo')
      if(corrida) throw error('FRASE_CORRIDA',{escena:corrida.escena,toma:corrida.toma,desfase:corrida.desfase,tope},
        'QA AUDIO frase '+corrida.id+' corrido '+corrida.desfase+' muestras')
      if(indice!==tomas.length) throw error('FRASE_INCOMPLETA',{escena:tomas[indice].escena,toma:tomas[indice].toma},
        'QA AUDIO frase incompleta '+tomas[indice].id)
    }
  }
}
