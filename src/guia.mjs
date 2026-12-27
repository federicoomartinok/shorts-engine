// Qué dice la voz mientras un texto está en pantalla: cuándo se va el título y qué
// palabras no van en los subtítulos porque ya se ven en grande.
import { PAUSA } from './subtitulos.mjs'
import { decimalesDe, esNumero, iguales, menciones, vista } from './numeros.mjs'

const TASA = 48000
// El título dura hasta 2 s. Con menos de 1 s no se llega a leer. Si dice entera la frase
// que suena, la acompaña hasta el doble.
const TITULO = {dura:2,minimo:1,frase:2}
const FIN_DE_FRASE = /[.!?…]["'”’»)]*$/
const FIN_DE_PREGUNTA = /\?["'”’»)]*$/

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
// «veinte minutos». Con alPrincipio, además tiene que empezar con la primera palabra del título.
function dentro(titulo,entradas,idioma,alPrincipio=false) {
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
    return alPrincipio ? seguir(0,0) : propias.some((_,t)=>seguir(0,t))
  }
}

// El título se va cuando empieza la frase que sigue o, si no llega ninguna a los 2 s, antes
// de la primera palabra que él no contiene. Lo dicho hasta ahí no se subtitula: de cada
// palabra, al menos la mitad se dice con él en pantalla. Si él no lo dice todo, los
// subtítulos salen igual, a la vez que él, y se avisa. Un título que dice lo que suena más
// allá de ese punto se queda hasta el último corte que todavía dice entero, si la voz
// llega ahí antes del doble de lo que dura: partir la frase entre él y un subtítulo la
// muestra dos veces, y una pausa en el medio no es motivo para sacarlo.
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
  const lugares = Array.from({length:palabras.length+1},(_,n)=>n).filter(n=>comienzo(n)>=minimo)
  const enTiempo = lugares.filter(n=>comienzo(n)<=tope), frases = lugares.filter(n=>corta(n) && (!n || palabras[n-1].fin<=tope))
  const seVe = dentro(titulo,palabras,idioma), final = instante(tope)
  const mitad = p=>instante(p.inicio)<final && 2*(Math.min(final,instante(p.fin))-instante(p.inicio))>=instante(p.fin)-instante(p.inicio)
  const largo = Math.min(limite,TITULO.frase*tope)
  // El último corte hasta el que él lo dice todo, si llega más lejos que el primero: una
  // pausa en medio de la frase no lo saca.
  const primera = frases.find(seVe), ultima = lugares.findLast(n=>n && corta(n) && palabras[n-1].fin<=largo && seVe(n))
  const entera = ultima!==undefined && (primera===undefined || ultima>primera) ? ultima : undefined
  const n = entera ?? primera ?? enTiempo.findLast(seVe) ?? frases[0] ?? enTiempo.at(-1) ?? palabras.filter(mitad).length
  const dichas = palabras.slice(0,n), tiempos = {titulo:entera!==undefined ? instante(Math.min(comienzo(n),Math.max(tope,palabras[n-1].fin))) :
    comienzo(n)<minimo ? final : instante(Math.min(tope,comienzo(n)))}, hasta = tiempos.titulo
  if (!seVe(n)) return {tiempos,avisos:[['VOZ_SIN_SUBTITULO',{dicho:decir(dichas)}]]}
  return {tiempos,callar:dichas.map((_,i)=>i),...(instante(comienzo(n))<hasta && {avisos:conviven})}
}

// La pregunta del cierre queda hasta el final de la escena. No se repite en los subtítulos
// lo que la voz dice de ella: desde un comienzo de frase, con ella ya en pantalla, desde su
// primera palabra, en orden y sin otras, hasta un signo de cierre de pregunta. El punto de
// una abreviatura y el fin de una toma no cortan ese tramo. Ante la duda, no se calla.
export function guiarPregunta({parametros:{pregunta,en},palabras,instante,inicio,idioma}) {
  const callar = []
  palabras.forEach((p,i)=>{
    if (i && !FIN_DE_FRASE.test(palabras[i-1].palabra) || instante(p.inicio)<(en??inicio)) return
    const resto = palabras.slice(i), seVe = dentro(pregunta,resto,idioma,true)
    const n = resto.findLastIndex((q,k)=>FIN_DE_PREGUNTA.test(q.palabra) && seVe(k+1))+1
    for (let k=0;k<n;k++) callar.push(i+k)
  })
  return {callar}
}

// Una cuenta más corta que esto no se ve.
const CUENTA_MINIMA = 0.2

// Lo que necesita la cuenta antes de que la voz diga el número, y lo menos que se ve un
// número para llegar a leerlo con su etiqueta, en segundos.
const CUENTA = 0.5
const NUMERO = 0.6

// Mientras el número está en pantalla, no va el subtítulo que lo dice. Solo se
// calla lo que coincide palabra por palabra con lo que se ve; dice es la única excepción,
// porque lo elige la persona. Ante la duda va en el subtítulo, con un aviso.
// Sin en, el número entra cuando la voz lo dice y se va cuando empieza lo que sigue: un
// solo texto grande a la vez. Lo que se dice antes y después va en los subtítulos.
export function guiarNumero({parametros,palabras:entradas,bloques,instante,inicio,fps,idioma}) {
  const {valor,dice,contar,en=inicio} = parametros, fijo = parametros.en!==undefined
  // Redondear sin que lo pidan mostraría otro dato.
  if (typeof valor==='number' && decimalesDe(parametros)===undefined)
    return {errores:[['DECIMALES_DE_MAS',{campo:'parametros.valor',valor:String(valor)}]]}
  const palabras = sueltas(entradas), textos = palabras.map(p=>p.palabra)
  // Un tramo se calla si se dice entero con el número ya en pantalla.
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
  const dicho = tramos.length ? Math.max(en,instante(palabras[tramos[0].desde].inicio)) : undefined
  // Sin en, entra cuando la voz lo dice. Con o sin en, se va cuando empieza lo que sigue a
  // sus palabras, salvo que dura pida la escena entera. Sin voz reconocida que lo diga o
  // con los tiempos puestos a mano, queda hasta el final.
  let entra = en, sale
  if (!bloques && !errores.length && enteros.length) {
    const [{desde,hasta}] = enteros, lleva = contar ? Math.round(CUENTA*TASA) : 0
    if (!fijo) entra = Math.max(inicio,instante(palabras[desde].inicio-lleva))
    if (parametros.dura!=='escena') {
      // En muestras cuando se puede: sumar cuadros ya redondeados puede pasarse por uno.
      const leido = fijo ? entra+Math.round(NUMERO*fps) : instante(palabras[desde].inicio-lleva+NUMERO*TASA)
      const minimo = Math.max(instante(palabras[hasta-1].fin),leido)
      const despues = palabras.slice(hasta).map(p=>instante(p.inicio))
      if (despues.length) sale = despues.find(f=>f>=minimo)??minimo
    }
  }
  // Si lo que sigue llega antes de que se pueda leer, se ven los dos un momento.
  if (sale!==undefined && palabras.slice(enteros[0].hasta).some(p=>instante(p.inicio)<sale))
    avisos.push(['NUMERO_CON_SUBTITULOS',{valor:String(parametros.valor)}])
  // El número se va antes de que empiece lo que sigue: dicho otra vez, ya no está en
  // pantalla y va en los subtítulos. Solo se calla la vez que lo trajo.
  const callar = (sale===undefined ? enteros : enteros.slice(0,1)).flatMap(({desde,hasta})=>palabras.slice(desde,hasta).map(p=>p.de))
  const lugar = dicho===undefined || dicho-entra>=CUENTA_MINIMA*fps
  if (contar && !lugar) avisos.push(['CUENTA_SIN_LUGAR',{campo:'parametros.en',valor:String(parametros.valor)}])
  const tiempos = {...(entra!==en && {entra}),...(sale!==undefined && {sale}),...(contar && dicho!==undefined && {cuenta:lugar ? dicho : entra})}
  return {errores,avisos,callar,...(Object.keys(tiempos).length && {tiempos})}
}
