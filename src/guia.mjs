// Qué dice la voz mientras un texto está en pantalla: cuándo se va el título y qué
// palabras no van en los subtítulos porque ya se ven en grande.
import { PAUSA } from './subtitulos.mjs'
import { cifras, menciones, vista } from './numeros.mjs'

const TASA = 48000
// El título dura hasta 2 s. Con menos de 1 s no se llega a leer.
const TITULO = {dura:2,minimo:1}
const FIN_DE_FRASE = /[.!?…]["'”’»)]*$/

// Suelta en una frase, una «A» es la preposición y no los amperios.
const igual = palabra=>vista(palabra).replace(/^A$/,'a')
const decir = palabras=>palabras.map(p=>p.palabra).join(' ')

// Una entrada de la toma puede traer varias palabras. de dice de cuál salió cada una.
const sueltas = entradas=>entradas.flatMap((p,de)=>p.palabra.split(' ').map(palabra=>({...p,palabra,de})))
// Si después de la palabra i la voz hace una pausa o cambia de toma.
const pausas = palabras=>i=>palabras[i+1]!==undefined && palabras[i+1].de!==palabras[i].de &&
  (palabras[i+1].toma!==palabras[i].toma || palabras[i+1].inicio-palabras[i].fin>=PAUSA)

// Qué entradas tienen algo que el título no contiene. Un número o un símbolo vale
// solo escrito igual, o si dice el mismo número. La palabra que sigue a un número puede
// ser su unidad: «20 min» también es «veinte minutos».
function ajenas(titulo,entradas,idioma) {
  const propias = titulo.split(/\s+/).filter(Boolean), palabras = sueltas(entradas), textos = palabras.map(p=>p.palabra)
  const escritas = new Set(propias.map(igual)), numeros = new Set()
  const valores = propias.flatMap((p,i)=>cifras(p,idioma) ? [p,p+' '+(propias[i+1]??'')] : [])
  for (const valor of valores)
    for (const {desde,hasta} of menciones(textos,{valor},idioma,{corta:pausas(palabras),repetidas:true}).tramos)
      for (let i=desde;i<hasta;i++) numeros.add(i)
  const esta = p=>!/[\p{L}\p{N}\p{S}%‰]/u.test(p) || escritas.has(igual(p))
  return new Set(palabras.filter((p,i)=>!numeros.has(i) && !esta(p.palabra)).map(p=>p.de))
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
  const enTiempo = lugares.filter(n=>comienzo(n)<=tope), fuera = ajenas(titulo,palabras,idioma), sobran = n=>palabras.slice(0,n).filter((_,i)=>fuera.has(i))
  const n = lugares.find(n=>corta(n) && (!n || palabras[n-1].fin<=tope)) ??
    enTiempo.findLast(n=>!sobran(n).length) ?? enTiempo.at(-1) ?? palabras.filter(p=>p.inicio<tope).length
  const sinDecir = sobran(n)
  return {tiempos:{titulo:instante(Math.min(tope,comienzo(n)))},callar:palabras.slice(0,n).map((_,i)=>i),
    avisos:sinDecir.length ? [['VOZ_SIN_SUBTITULO',{dicho:decir(sinDecir)}]] : []}
}

// Una cuenta más corta que esto no se ve.
const CUENTA_MINIMA = 0.2

// Mientras el número está en pantalla, no va el subtítulo que lo dice. Se busca en
// cifras o en palabras; dice lo nombra cuando no se reconoce. Repetirlo molesta poco y
// callar algo que nadie muestra es un error: ante la duda va en el subtítulo, con un aviso.
export function guiarNumero({parametros,palabras:entradas,bloques,instante,inicio,fps,idioma}) {
  const {dice,contar,en=inicio} = parametros
  const palabras = sueltas(entradas), textos = palabras.map(p=>p.palabra)
  // Un tramo se calla si se dice entero con el número ya en pantalla.
  const entero = t=>instante(palabras[t.desde].inicio)>=en, enParte = t=>instante(palabras[t.hasta-1].fin)>en
  const errores = [], avisos = []
  let tramos, dudas = false
  if (dice!==undefined) {
    const busca = dice.split(/\s+/).map(igual).filter(Boolean)
    tramos = textos.flatMap((_,i)=>busca.length && busca.every((q,k)=>i+k<textos.length && igual(textos[i+k])===q) ? [{desde:i,hasta:i+busca.length}] : [])
      .filter(entero)
    if (!tramos.length) errores.push(['DICE_NO_ENCONTRADO',{campo:'parametros.dice',dicho:dice}])
    // Dicho más de una vez, no se sabe cuál es el número.
    if (tramos.length>1) {
      tramos = []
      if (!bloques) avisos.push(['DICE_REPETIDO',{campo:'parametros.dice',dicho:dice,valor:String(parametros.valor)}])
    }
  } else {
    const hallado = menciones(textos,parametros,idioma,{corta:pausas(palabras)})
    tramos = hallado.tramos.filter(entero)
    dudas = !tramos.length && [...hallado.tramos,...hallado.dudosos].some(enParte)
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
