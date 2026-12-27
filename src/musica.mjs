// La música de fondo: se lee de a partes, se repite si no alcanza y su volumen
// sigue los tiempos de las palabras, que ya se conocen.
import { resolve } from 'node:path'
import { aviso, error } from './errores.mjs'
import { huella } from './huella.mjs'
import { decodificar, medidor, FUNDIDO, PISO, TRAMO } from './grabacion.mjs'
import { TASA } from './reloj.mjs'
import { MUSICA } from './volumen.mjs'

const MINIMO=TASA // lo que tiene que quedar del archivo
const CRUCE=TASA
const FINAL=1.5*TASA
// Una cola más corta que el cruce lo atraviesa perdiendo menos de 3 dB.
const COLA=5, ATRAS=30 // en décimas de segundo
// Por debajo, el cruce ocupa más de un cuarto de cada repetición, que tampoco
// alcanza para un compás de cuatro tiempos a 60 por minuto.
const REPITE=4*TASA
// En una pausa más corta la música no sube. En las demás espera, sube, y vuelve
// a estar abajo un poco antes de la palabra: su comienzo puede ser estimado.
export const PAUSA_LARGA=1.5*TASA
const ESPERA=0.2*TASA, SUBE=0.6*TASA, BAJA=0.4*TASA, ANTES=0.1*TASA
// Lo que la música puede pasarse de lo pedido, en dB, en cualquier segundo. En un
// segundo, los golpes de una canción pareja quedan a 1,5 dB del promedio o menos;
// en ventanas de 0,4 s llegan a 5, y la ganancia seguiría el ritmo.
const MARGEN=3
const PASO=TASA/10, VENTANA=10, RAMPA=5 // las dos últimas, en pasos

const suave=x=>x<=0 ? 0 : x>=1 ? 1 : (1-Math.cos(Math.PI*x))/2

// Dónde empieza a apagarse la música al final, en muestras; sin apagado, fin.
// Una caída es gradual si la segunda mitad queda 3 dB o más debajo de la primera, y
// el último cuarto, del anterior: un final suave pero parejo no lo es. Si la pista
// ya cae así antes, es su forma de sonar y no se toca.
export function antesDeLaCola(niveles,desde,fin) {
  const a=Math.ceil(desde/TRAMO/10), b=Math.floor(fin/TRAMO/10), decimas=[]
  for(let k=a;k<b;k++) decimas.push(niveles.slice(k*10,(k+1)*10).reduce((s,v)=>s+10**(v/10),0)/10)
  const dB=(i,j)=>10*Math.log10(decimas.slice(i,j).reduce((s,v)=>s+v,0)/(j-i)||1e-12)
  // El segundo que termina en cada décima: los golpes de un ritmo no lo mueven.
  const segundo=decimas.map((_,k)=>k<9 ? -Infinity : dB(k-9,k+1))
  // El volumen que traía: hacia atrás, mientras siga subiendo.
  let alto=decimas.length-1
  for(;;) {
    let mejor=alto
    for(let k=Math.max(0,alto-ATRAS);k<alto;k++) if(segundo[k]>segundo[mejor]) mejor=k
    if(mejor===alto || segundo[mejor]<segundo[alto]+1) break
    alto=mejor
  }
  if(!(segundo[alto]>PISO)) return fin
  const suena=k=>segundo[k]>=segundo[alto]-3
  const gradual=(i,j)=>{
    const medio=(i+j)>>1, cuarto=(medio+j)>>1
    return j-i>=4 && dB(medio,j)<=dB(i,medio)-3 && dB(cuarto,j)<=dB(medio,cuarto)-3
  }
  let corte=decimas.length
  while(corte && !suena(corte-1)) corte--
  const cola=decimas.length-corte
  if(cola<COLA || !gradual(corte,decimas.length)) return fin
  for(let i=9;i<corte;i++) if(suena(i-1) && !suena(i)) {
    let j=i
    while(j<corte && dB(j,j+1)>PISO && dB(j,j+1)<segundo[alto]-3) j++
    // La última décima puede tener ya el ataque de lo que sigue.
    if(j-i>=cola/2 && gradual(i,j-1)) return fin
    while(i<corte && !suena(i)) i++
  }
  return (a+corte)*10*TRAMO
}

// Comprueba el archivo. La ficha entra en la huella de la corrida y en la línea.
export async function prepararMusica(guion,ruta,config) {
  if(ruta===undefined) {
    if(guion?.audio?.musica) throw error('MUSICA_FALTA',{campo:'audio.musica'})
    return
  }
  const ajustes={...MUSICA,...guion.audio?.musica}
  const medida=medidor()
  let sha256, finita=true
  try {
    sha256=await huella(ruta)
    await decodificar(ruta,config,x=>{
      finita&&=x.every(Number.isFinite)
      medida.recibir(x)
    })
  } catch(e) {
    if(e.codigo==='GRABACION_LARGA') throw error('MUSICA_LARGA')
    if(e.codigo==='PROCESO_FALLIDO' || ['ENOENT','EISDIR','EACCES','EPERM'].includes(e.code)) throw error('MUSICA_ILEGIBLE')
    throw e
  }
  const {niveles,muestras}=medida.terminar()
  if(!muestras || !finita) throw error('MUSICA_ILEGIBLE')
  // El silencio del final dejaría un hueco en cada repetición.
  const fin=Math.min(muestras,(niveles.findLastIndex(v=>v>PISO)+1)*TRAMO)
  if(!fin) throw error('MUSICA_MUDA')
  const inicio=Math.round(ajustes.desde*TASA)
  if(fin-inicio<MINIMO) throw error('MUSICA_CORTA',{desde:ajustes.desde,dura:(fin/TASA).toFixed(1)})
  // Las repeticiones también se saltean el silencio del principio, si queda MINIMO.
  const suena=niveles.findIndex((v,i)=>v>PISO && (i+1)*TRAMO>inicio)*TRAMO
  const vuelta=Math.max(inicio,Math.min(suena,fin-MINIMO))
  // Lo que se apaga al final suena entero en la última vuelta; las otras lo saltean,
  // salvo que quede menos música que cola o no entre un cruce completo.
  const corte=antesDeLaCola(niveles,vuelta,fin), queda=corte-vuelta
  const cola=queda<Math.max(2*CRUCE,fin-corte) ? 0 : fin-corte
  return {ruta:resolve(ruta),inicio,vuelta,fin,cola,ficha:{sha256,...ajustes}}
}

// Cómo se repite en un video de este largo. Se cruza el final de una vuelta con el
// comienzo de la otra; veces es cuántas hay después de la primera. No empieza otra si
// lo que se apaga alcanza hasta el final del video.
export function vueltas({inicio,vuelta,fin,cola},total) {
  const n=fin-cola-inicio, salto=vuelta-inicio
  if(fin-inicio>=total) return {n:fin-inicio,salto,cruce:0,periodo:0,veces:0}
  const cruce=Math.min(CRUCE,(n-salto)>>1), periodo=n-salto-cruce
  return {n,salto,cruce,periodo,veces:Math.ceil((total-n-(cola || -cruce))/periodo)}
}

// El aviso de una pista que se repite demasiado seguido, si corresponde.
export function avisoDeRepeticion(musica,total) {
  const {salto,periodo,veces}=vueltas(musica,total)
  if(veces && periodo<REPITE) return aviso('MUSICA_REPITE_MUCHO',{cada:(periodo/TASA).toFixed(1),veces,
    dura:((musica.fin-musica.inicio)/TASA).toFixed(1),minimo:Math.ceil((salto+REPITE+CRUCE+musica.cola)/TASA)})
}

// La música sola, del largo del video. Solo se guarda lo que suena.
export async function repetir(musica,total,config) {
  const {ruta,inicio,fin,ficha}=musica
  const intacta=async()=>{
    if(await huella(ruta).catch(()=>null)!==ficha.sha256) throw error('MUSICA_MODIFICADA')
  }
  const fondo=new Float32Array(total)
  const {n,salto,cruce,periodo,veces}=vueltas(musica,total), largo=fin-inicio
  let leidas=-inicio
  await intacta()
  await decodificar(ruta,config,x=>{
    for(let j=Math.max(0,-leidas);j<x.length && leidas+j<Math.min(largo,total);j++) {
      const i=leidas+j
      // Con igual potencia, el volumen no cae en el cruce.
      const sale=cruce && i>=n-cruce ? i<n ? Math.cos(Math.PI/2*(i-n+cruce)/cruce) : 0 : 1
      const entra=i-salto<cruce ? Math.sin(Math.PI/2*(i-salto)/cruce) : 1
      for(let k=i<salto ? 0 : veces;k>=0;k--) {
        const p=i+k*periodo
        if(p<total) fondo[p]+=x[j]*(k<veces ? sale : 1)*(k ? entra : 1)
      }
    }
    leidas+=x.length
  })
  await intacta()
  return fondo
}

// La ponderación K de ITU-R BS.1770: es como mide LUFS, y no deja que los graves
// decidan solos.
function ponderar() {
  let a1=0,a2=0,b1=0,b2=0
  return x=>{
    const a=x+1.69065929318241*a1-0.73248077421585*a2
    const y=1.53512485958697*a-2.69169618940638*a1+1.19839281085285*a2
    a2=a1; a1=a
    const b=y+1.99004745483398*b1-0.99007225036621*b2
    const z=b-2*b1+b2
    b2=b1; b1=b
    return z
  }
}

// La potencia media sobre las palabras.
export function potencia(x,palabras) {
  const pesar=ponderar()
  let suma=0,n=0,k=0
  for(let i=0;i<x.length && k<palabras.length;i++) {
    const z=pesar(x[i])
    const {muestra,largo}=palabras[k]
    if(i>=muestra) { suma+=z*z; n++ }
    if(i+1>=muestra+largo) k++
  }
  return suma/(n||1)
}

// Cuánto sube en cada muestra, de 0 con voz a 1 en una pausa larga.
export function subidas(palabras,total) {
  const pausas=[]
  let a=0
  for(const {muestra,largo} of [...palabras,{muestra:total,largo:0}]) {
    if(muestra-a>=PAUSA_LARGA || !palabras.length) pausas.push([a,muestra])
    a=muestra+largo
  }
  return i=>{
    while(pausas.length && i>=pausas[0][1]) pausas.shift()
    if(!pausas.length || i<pausas[0][0]) return 0
    const [a,b]=pausas[0]
    return Math.min(a ? suave((i-a-ESPERA)/SUBE) : 1,b<total ? suave((b-ANTES-i)/BAJA) : 1)
  }
}

// Cuántos dB baja la música en cada muestra, 0 o menos, para que ningún segundo pase
// de MARGEN sobre su promedio debajo de las palabras. Lo pedido se cuenta desde ese
// promedio, así que vale igual con voz, en las pausas y en los extremos.
export function topes(x,debajo) {
  const pesar=ponderar(), pasos=Math.ceil(x.length/PASO), potencias=[]
  for(let k=0;k<pasos;k++) {
    const tramo=x.subarray(k*PASO,(k+1)*PASO)
    let suma=0
    for(const v of tramo) suma+=pesar(v)**2
    potencias.push(suma/tramo.length)
  }
  // Cada segundo que se pasa baja entero, y la rampa queda afuera.
  const baja=new Float64Array(pasos), largo=Math.min(VENTANA,pasos)
  for(let k=0;k+largo<=pasos;k++) {
    const media=potencias.slice(k,k+largo).reduce((s,v)=>s+v,0)/largo
    const tope=MARGEN-10*Math.log10(media/debajo)
    if(tope<0) for(let j=Math.max(0,k-RAMPA-1);j<Math.min(pasos,k+largo+RAMPA+1);j++) baja[j]=Math.min(baja[j],tope)
  }
  const en=k=>baja[Math.max(0,Math.min(pasos-1,k))]
  const curva=Array.from(baja,(_,k)=>{
    let suma=0
    for(let j=-RAMPA;j<=RAMPA;j++) suma+=en(k+j)
    return suma/(2*RAMPA+1)
  })
  return i=>{
    const p=Math.max(0,Math.min(pasos-1,(i+.5)/PASO-.5)), k=Math.floor(p)
    return curva[k]+(p-k)*((curva[k+1]??curva[k])-curva[k])
  }
}

// Suma la música al audio, que no cambia. El volumen se mide solo donde hay voz.
export async function conMusica(l,audio,musica,config) {
  const total=audio.length
  const palabras=l.escenas.flatMap(e=>e.voz.flatMap(v=>v.palabras))
  const fondo=await repetir(musica,total,config)
  const {volumen,subida,entrada}=musica.ficha
  let nivel=1, tope=()=>0
  if(palabras.length) {
    const debajo=potencia(fondo,palabras)
    if(!(10*Math.log10(debajo)>PISO)) throw error('MUSICA_MUDA')
    nivel=Math.sqrt(potencia(audio,palabras)/debajo)*10**(volumen/20)
    tope=topes(fondo,debajo)
  }
  const sube=subidas(palabras,total), final=Math.min(FINAL,total/2)
  const abre=Math.min(entrada*TASA,total/2)
  for(let i=0;i<total;i++)
    audio[i]+=fondo[i]*nivel*10**((subida*sube(i)+tope(i))/20)*Math.min(1,i/FUNDIDO)*(i<abre ? suave(i/abre) : 1)*suave((total-1-i)/final)
  return audio
}
