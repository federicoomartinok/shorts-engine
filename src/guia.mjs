// Qué dice la voz mientras un texto está en pantalla: cuándo se va el título y qué
// palabras no van en los subtítulos porque ya se ven en grande.
import { PAUSA, cuelga } from './subtitulos.mjs'
import { decimalesDe, esNumero, iguales, menciones, vista } from './numeros.mjs'

const TASA = 48000
// El título dura hasta 2 s. Con menos de 1 s no se llega a leer.
const TITULO = {dura:2,minimo:1}
const FIN_DE_FRASE = /[.!?…]["'”’»)]*$/

// Suelta en una frase, una «A» es la preposición y no los amperios.
const igual = (palabra,exacta=false)=>vista(palabra,exacta).replace(/^A$/,'a')
// Un signo suelto no se parece a otro.
const misma = (a,b,exacta)=>a===b || igual(a,exacta)!=='' && igual(a,exacta)===igual(b,exacta)
const decir = palabras=>palabras.map(p=>p.palabra).join(' ')

// Una entrada de la toma puede traer varias palabras. de dice de cuál salió cada una.
const sueltas = entradas=>entradas.flatMap((p,de)=>p.palabra.split(' ').map(palabra=>({...p,palabra,de})))
// Si después de la palabra i la voz hace una pausa o cambia de toma.
const pausas = palabras=>i=>palabras[i+1]!==undefined && palabras[i+1].de!==palabras[i].de &&
  (palabras[i+1].toma!==palabras[i].toma || palabras[i+1].inicio-palabras[i].fin>=PAUSA)

// Si lo que se dice en las primeras n entradas está escrito en el título, en el mismo orden
// y seguido. Un número con la palabra que lo sigue, como «20 min», también se puede decir
// «veinte minutos».
function dentro(titulo,entradas,idioma) {
  const palabras = sueltas(entradas), textos = palabras.map(p=>p.palabra), propias = titulo.split(/\s+/).filter(Boolean), corta = pausas(palabras)
  const exacta = propias.map((_,t)=>t>0 && esNumero(propias[t-1],idioma)), formas = propias.map((p,t)=>/\d/.test(p) ? [2,1].map(n=>[n,iguales(textos,{valor:propias.slice(t,t+n).join(' ')},idioma,corta)]) : [])
  return n=>{
    // Cada par se prueba una sola vez: con números repetidos, los caminos se multiplican.
    const hasta = palabras.filter(p=>p.de<n).length, probados = new Set()
    const seguir = (i,t)=>{
      const par = i+' '+t
      if (i===hasta) return true
      if (i>hasta || t>=propias.length || probados.has(par)) return false
      probados.add(par)
      return misma(textos[i],propias[t],exacta[t]) && seguir(i+1,t+1) || formas[t].some(([n,f])=>f.desde(i).some(k=>seguir(i+k,t+n)))
    }
    return propias.some((_,t)=>seguir(0,t))
  }
}

// Si la voz corta antes de la palabra n: termina una frase, cambia de toma o hace una pausa.
const cortes = palabras=>n=>!n || n===palabras.length || FIN_DE_FRASE.test(palabras[n-1].palabra) ||
  palabras[n-1].toma!==palabras[n].toma || palabras[n].inicio-palabras[n-1].fin>=PAUSA
const COMA = /[,;:]["'”’»)]*$/

// Lo dicho mientras hay otro texto grande: de cada palabra, al menos la mitad.
const tapadas = (palabras,instante,{desde,hasta})=>palabras.flatMap((p,i)=>{
  const a=instante(p.inicio), b=instante(p.fin)
  return 2*(Math.min(hasta,b)-Math.max(desde,a))>=b-a && b>desde && a<hasta ? [i] : []
})

// Un solo texto grande a la vez: mientras está el título no hay subtítulos. Se va cuando
// empieza la frase que sigue o, si no llega ninguna a los 2 s, antes de una palabra que no
// deje cortado lo que se dice. Las palabras que él no muestra se avisan.
export function guiarTitulo({parametros:{titulo},palabras,bloques,estilo,limite,instante,inicio,idioma}) {
  if (!titulo) return
  const dura = estilo?.titulo?.dura??TITULO.dura, hay = bloques?.length || palabras.length
  const conviven = hay ? [['TITULO_CON_SUBTITULOS',{}]] : []
  // Lo que se escribe a mano manda: el título fijo y los tiempos de los bloques.
  if (dura==='escena') return {avisos:conviven}
  const tope = Math.min(limite,Math.round(dura*TASA)), minimo = Math.min(TITULO.minimo*TASA,tope)
  if (bloques) {
    // Los tiempos escritos a mano mandan: el título se corre si puede.
    const {inicio} = bloques[0]
    return inicio<minimo ? {tiempos:{titulo:instante(tope)},avisos:conviven} : {tiempos:{titulo:instante(Math.min(tope,inicio))}}
  }
  const comienzo = n=>palabras[n]?.inicio??Infinity, corta = cortes(palabras)
  const lugares = Array.from({length:palabras.length+1},(_,n)=>n).filter(n=>comienzo(n)>=minimo)
  const enTiempo = lugares.filter(n=>comienzo(n)<=tope), frases = lugares.filter(n=>corta(n) && (!n || palabras[n-1].fin<=tope))
  const seVe = dentro(titulo,palabras,idioma)
  // Sin una palabra suelta de este lado: «casi no | transfiere» diría lo contrario.
  const limpios = enTiempo.filter(n=>n && !cuelga(palabras[n-1].palabra))
  const n = frases.find(seVe) ?? enTiempo.findLast(seVe) ?? frases[0] ?? limpios.findLast(n=>COMA.test(palabras[n-1].palabra)) ??
    limpios.at(-1) ?? enTiempo.at(-1)
  const silencio = {desde:inicio,hasta:instante(n===undefined ? tope : Math.min(tope,comienzo(n)))}
  const callar = tapadas(palabras,instante,silencio), dicho = decir(callar.map(i=>palabras[i]))
  return {tiempos:{titulo:silencio.hasta},silencio,callar,
    ...(callar.length && !seVe(callar.length) && {avisos:[['VOZ_SIN_SUBTITULO',{dicho}]]})}
}

// Una cuenta más corta que esto no se ve.
const CUENTA_MINIMA = 0.2
// Lo que necesita para contar, y lo que no vale la pena dejar vacío al final.
const CUENTA = 0.6
const RESTO = 0.6

// Cuánto se ve el número: entra cuando la voz lo dice y queda hasta que termina la frase
// o, si sigue, entre 1,5 y 2 s. Si a la escena no le queda ese tiempo, entra antes,
// pero no más que ANTES.
const NUMERO = {minimo:1.5,dura:2,antes:0.5}

// Mientras el número está en pantalla no hay subtítulos. Las palabras que ese texto no dice
// se avisan. Lo que se dice antes y después va en los subtítulos, y también el número si
// se dice sin él en pantalla.
export function guiarNumero({parametros,palabras:entradas,bloques,limite,instante,inicio,fps,idioma}) {
  const {valor,dice,contar,en=inicio} = parametros, fijo = parametros.en!==undefined
  // Redondear sin que lo pidan mostraría otro dato.
  if (typeof valor==='number' && decimalesDe(parametros)===undefined)
    return {errores:[['DECIMALES_DE_MAS',{campo:'parametros.valor',valor:String(valor)}]]}
  const palabras = sueltas(entradas), textos = palabras.map(p=>p.palabra)
  // Un tramo cuenta si se dice entero desde que el número puede estar en pantalla.
  const entero = t=>instante(palabras[t.desde].inicio)>=en, enParte = t=>instante(palabras[t.hasta-1].fin)>en
  const errores = [], avisos = []
  let tramos, dudas = false
  if (dice!==undefined) {
    const busca = dice.split(/\s+/).map(p=>igual(p)).filter(Boolean)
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
  // Sin voz, o con los tiempos escritos a mano, se queda toda la escena como antes.
  if (bloques || !entradas.length || errores.length) {
    const dicho = tramos.length ? Math.max(en,instante(palabras[tramos[0].desde].inicio)) : undefined
    return {errores,avisos,...(contar && dicho!==undefined && {tiempos:{cuenta:dicho}})}
  }
  const primero = enteros[0] && palabras[enteros[0].desde].de, despues = enteros[0] && palabras[enteros[0].hasta-1].de+1
  const comienzo = n=>entradas[n]?.inicio??limite, corta = cortes(entradas), seg = f=>(f-inicio)*TASA/fps
  // Dónde empieza la frase que sigue al número.
  const sigue = despues===undefined ? undefined : Array.from({length:entradas.length+1},(_,n)=>n).find(n=>n>=despues && corta(n))
  let entra = fijo ? seg(en) : primero===undefined ? 0 : comienzo(primero)
  if (!fijo && primero!==undefined) {
    const falta = contar ? CUENTA : 0
    const fin = comienzo(sigue), llega = n=>fin-comienzo(n)>=NUMERO.minimo*TASA && comienzo(primero)-comienzo(n)>=falta*TASA
    const lugares = Array.from({length:primero+1},(_,k)=>primero-k).filter(n=>comienzo(primero)-comienzo(n)<=Math.max(falta+0.2,NUMERO.antes)*TASA)
    let n = lugares.find(llega)??(fin-comienzo(primero)>=NUMERO.minimo*TASA && !falta ? primero : lugares.at(-1))
    // Un artículo o una preposición sueltos antes del número no se llegan a leer.
    while (n<primero && lugares.includes(n-1) && cuelga(entradas[n-1].palabra)) n--
    entra = comienzo(n)
  }
  const dichoHasta = despues===undefined ? entra : entradas[despues-1].fin
  const minimo = Math.max(entra+NUMERO.minimo*TASA,dichoHasta), tope = Math.max(entra+NUMERO.dura*TASA,dichoHasta)
  const lugares = Array.from({length:entradas.length+1},(_,n)=>n).filter(n=>n>=(despues??0) && comienzo(n)>entra)
  const frase = lugares.find(n=>corta(n) && comienzo(n)>=Math.max(entra+TITULO.minimo*TASA,dichoHasta))
  const palabra = lugares.find(n=>comienzo(n)>=minimo && !cuelga(entradas[n-1].palabra))
  let sale = Math.min(tope,comienzo(frase),comienzo(palabra))
  // Si después no se dice nada más y queda poco, llega hasta el corte.
  if (!entradas.some(p=>p.inicio>=sale) && limite-sale<RESTO*TASA) sale = limite
  const silencio = {desde:fijo ? en : instante(entra),hasta:instante(sale)}
  const callar = tapadas(entradas,instante,silencio)
  const propias = new Set(enteros.flatMap(({desde,hasta})=>palabras.slice(desde,hasta).map(p=>p.de)))
  const otras = callar.filter(i=>!propias.has(i))
  if (otras.length) avisos.push(['VOZ_SIN_SUBTITULO',{dicho:decir(otras.map(i=>entradas[i]))}])
  const dicho = primero===undefined ? undefined : Math.max(silencio.desde,instante(comienzo(primero)))
  const lugar = dicho===undefined || dicho-silencio.desde>=CUENTA_MINIMA*fps
  if (contar && !lugar) avisos.push(['CUENTA_SIN_LUGAR',{campo:'parametros.en',valor:String(parametros.valor)}])
  return {errores,avisos,silencio,callar,
    tiempos:{entra:silencio.desde,sale:silencio.hasta,...(contar && dicho!==undefined && {cuenta:lugar ? dicho : silencio.desde})}}
}
