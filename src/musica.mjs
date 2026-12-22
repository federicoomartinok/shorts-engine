// La música de fondo: se lee de a partes, se repite si no alcanza y su volumen
// sigue los tiempos de las palabras, que ya se conocen.
import { resolve } from 'node:path'
import { error } from './errores.mjs'
import { huella } from './huella.mjs'
import { decodificar, medidor, FUNDIDO, PISO, TRAMO } from './grabacion.mjs'
import { TASA } from './reloj.mjs'
import { MUSICA } from './volumen.mjs'

const MINIMO=TASA // lo que tiene que quedar del archivo
const CRUCE=TASA
const FINAL=1.5*TASA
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
  return {ruta:resolve(ruta),inicio,vuelta,fin,ficha:{sha256,...ajustes}}
}

// La música sola, del largo del video. Solo se guarda lo que suena.
export async function repetir({ruta,inicio,vuelta,fin,ficha},total,config) {
  const intacta=async()=>{
    if(await huella(ruta).catch(()=>null)!==ficha.sha256) throw error('MUSICA_MODIFICADA')
  }
  const fondo=new Float32Array(total)
  const n=fin-inicio, salto=vuelta-inicio
  const cruce=n<total ? Math.min(CRUCE,(n-salto)>>1) : 0, periodo=n-salto-cruce
  let leidas=-inicio
  await intacta()
  await decodificar(ruta,config,x=>{
    for(let j=Math.max(0,-leidas);j<x.length && leidas+j<Math.min(n,total);j++) {
      const i=leidas+j
      // Con igual potencia, el volumen no cae en el cruce.
      const sale=cruce && i>=n-cruce ? Math.cos(Math.PI/2*(i-n+cruce)/cruce) : 1
      const entra=i-salto<cruce ? Math.sin(Math.PI/2*(i-salto)/cruce) : 1
      fondo[i]+=x[j]*sale
      if(cruce && i>=salto) for(let p=i+periodo;p<total;p+=periodo) fondo[p]+=x[j]*sale*entra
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
  const {volumen,subida}=musica.ficha
  let nivel=1, tope=()=>0
  if(palabras.length) {
    const debajo=potencia(fondo,palabras)
    if(!(10*Math.log10(debajo)>PISO)) throw error('MUSICA_MUDA')
    nivel=Math.sqrt(potencia(audio,palabras)/debajo)*10**(volumen/20)
    tope=topes(fondo,debajo)
  }
  const sube=subidas(palabras,total), final=Math.min(FINAL,total/2)
  for(let i=0;i<total;i++)
    audio[i]+=fondo[i]*nivel*10**((subida*sube(i)+tope(i))/20)*Math.min(1,i/FUNDIDO)*suave((total-1-i)/final)
  return audio
}
