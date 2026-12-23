// Qué dice la voz mientras un texto está en pantalla: cuándo se va el título y qué
// palabras no van en los subtítulos porque ya se ven en grande.
import { PAUSA } from './subtitulos.mjs'
import { cifras, llana, menciones } from './numeros.mjs'

const TASA = 48000
// El título dura hasta 2 s. Con menos de 1 s no se llega a leer.
const TITULO = {dura:2,minimo:1}
const FIN_DE_FRASE = /[.!?…]["'”’»)]*$/

const decir = palabras=>palabras.map(p=>p.palabra).join(' ')

// Las palabras dichas que el título no contiene.
function faltan(titulo,dichas,idioma) {
  const propias = titulo.split(/\s+/).filter(Boolean), escritas = new Set(propias.map(llana))
  const textos = dichas.map(p=>p.palabra), numeros = new Set()
  for (const valor of propias.filter(cifras))
    for (const {desde,hasta} of menciones(textos,{valor},idioma).tramos) for (let i=desde;i<hasta;i++) numeros.add(i)
  return dichas.filter((p,i)=>!numeros.has(i) && p.palabra.split(' ').some(q=>llana(q) && !escritas.has(llana(q))))
}

// El título se va cuando empieza la frase que sigue. Si no llega ninguna a los 2 s,
// antes de la primera palabra que él no contiene o, si tampoco, a los 2 s. Lo dicho
// hasta ahí no se subtitula.
export function guiarTitulo({parametros:{titulo},palabras,bloques,estilo,limite,instante,idioma}) {
  if (!titulo) return
  const dura = estilo?.titulo?.dura??TITULO.dura, hay = bloques?.length || palabras.length
  const conviven = hay ? [['TITULO_CON_SUBTITULOS',{}]] : []
  if (dura==='escena') return {avisos:conviven}
  const tope = Math.min(limite,Math.round(dura*TASA)), minimo = Math.min(TITULO.minimo*TASA,tope)
  if (bloques) {
    // Los tiempos escritos a mano mandan: el título se corre si puede.
    const {inicio} = bloques[0]
    return inicio<minimo ? {tiempos:{titulo:instante(tope)},avisos:conviven} : {tiempos:{titulo:instante(Math.min(tope,inicio))}}
  }
  const comienzo = n=>palabras[n]?.inicio??Infinity
  const corta = n=>!n || n===palabras.length || FIN_DE_FRASE.test(palabras[n-1].palabra) ||
    palabras[n-1].toma!==palabras[n].toma || comienzo(n)-palabras[n-1].fin>=PAUSA
  const lugares = Array.from({length:palabras.length+1},(_,n)=>n).filter(n=>comienzo(n)>=minimo && (!n || palabras[n-1].inicio<tope))
  const enTiempo = lugares.filter(n=>comienzo(n)<=tope), sobran = n=>faltan(titulo,palabras.slice(0,n),idioma)
  const n = lugares.find(n=>corta(n) && (!n || palabras[n-1].fin<=tope)) ??
    enTiempo.findLast(n=>!sobran(n).length) ?? enTiempo.at(-1) ?? palabras.filter(p=>p.inicio<tope).length
  const sinDecir = sobran(n)
  return {tiempos:{titulo:instante(Math.min(tope,comienzo(n)))},callar:palabras.slice(0,n).map((_,i)=>i),
    avisos:sinDecir.length ? [['VOZ_SIN_SUBTITULO',{dicho:decir(sinDecir)}]] : []}
}

// Una cuenta más corta que esto no se ve.
const CUENTA_MINIMA = 0.2

// Mientras el número está en pantalla, no va el subtítulo que lo dice. Se busca en
// cifras o en palabras; dice lo nombra cuando no se reconoce.
export function guiarNumero({parametros,palabras:entradas,bloques,instante,inicio,fps,idioma}) {
  const {dice,contar,en=inicio} = parametros
  // Una entrada de la toma puede traer varias palabras.
  const palabras = entradas.flatMap((p,de)=>p.palabra.split(' ').map(palabra=>({...p,palabra,de})))
  const textos = palabras.map(p=>p.palabra), seVe = i=>instante(palabras[i].fin)>en
  const errores = [], avisos = []
  let tramos, dudas = false
  if (dice!==undefined) {
    const busca = dice.split(/\s+/).map(llana).filter(Boolean)
    tramos = textos.flatMap((_,i)=>busca.length && busca.every((q,k)=>i+k<textos.length && llana(textos[i+k])===q) ? [{desde:i,hasta:i+busca.length}] : [])
      .filter(t=>seVe(t.hasta-1))
    if (!tramos.length) errores.push(['DICE_NO_ENCONTRADO',{campo:'parametros.dice',dicho:dice}])
  } else {
    tramos = menciones(textos,parametros,idioma).tramos.filter(t=>seVe(t.hasta-1))
    const primera = textos.findIndex((_,i)=>seVe(i))
    dudas = !tramos.length && primera>=0 && menciones(textos.slice(primera),parametros,idioma).dudas
  }
  // De una entrada con otras palabras no se sabe cuándo se dice el número.
  const enteros = tramos.filter(({desde,hasta})=>palabras[desde-1]?.de!==palabras[desde].de && palabras[hasta]?.de!==palabras[hasta-1].de)
  if (enteros.length<tramos.length) dudas = true
  if (dudas && !bloques) avisos.push(['NUMERO_SIN_RECONOCER',{valor:String(parametros.valor),dicho:decir(entradas.filter(p=>instante(p.fin)>en))}])
  const dicho = tramos.length ? Math.max(en,instante(palabras[tramos[0].desde].inicio)) : undefined
  const lugar = dicho===undefined || dicho-en>=CUENTA_MINIMA*fps
  if (contar && !lugar) avisos.push(['CUENTA_SIN_LUGAR',{campo:'parametros.en',valor:String(parametros.valor)}])
  return {errores,avisos,callar:enteros.flatMap(({desde,hasta})=>palabras.slice(desde,hasta).map(p=>p.de)),
    ...(contar && dicho!==undefined && {tiempos:{cuenta:lugar ? dicho : en}})}
}
