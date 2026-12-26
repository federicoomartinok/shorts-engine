// Todas las formas de decir en español o en inglés un número que está en pantalla, y
// dónde las dice la voz. Solo se calla un tramo que coincide palabra por palabra con una
// de esas formas: lo que no está en la lista va en el subtítulo.
import { separar } from './subtitulos.mjs'

const lista = texto=>texto.split(' ')
// Cuántos decimales muestra un número: los que pide el guion o, si no, los que tiene, hasta
// 3. Con más no hay respuesta.
export const decimalesDe = ({valor,decimales})=>decimales ?? [0,1,2,3].find(d=>Number(valor.toFixed(d))===valor)
const CHICOS = {
  es:lista('cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve'),
  en:lista('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen')
}
const DECENAS = {es:lista('treinta cuarenta cincuenta sesenta setenta ochenta noventa'),en:lista('twenty thirty forty fifty sixty seventy eighty ninety')}
const CIENTOS = lista('ciento doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos')
// Los ceros de cada múltiplo y cómo se dicen uno y varios.
const MULTIPLOS = {
  es:[[12,'billon','billones'],[9,'mil millones','mil millones'],[6,'millon','millones'],[3,'mil','mil']],
  en:[[12,'trillion','trillion'],[9,'billion','billion'],[9,'thousand million','thousand million'],[6,'million','million'],[3,'thousand','thousand']]
}
const COMA = {es:['coma','punto'],en:['point']}, MENOS = {es:['menos'],en:['minus','negative']}

// Las tildes se perdonan: es común escribir un título en mayúsculas sin ellas. La ñ no,
// que es otra letra: un año no es un ano.
const sinTildes = texto=>texto.normalize('NFD').replace(/n\u0303/gi,m=>m.normalize('NFC')).replace(/\p{M}+/gu,'')

// Símbolos que dicen lo mismo con cualquier mayúscula. Los demás pueden ser otra
// unidad, como mW y MW o Pa y PA.
const SIN_OTRA = new Set(lista('km kg cm °c °f w kw gw tw kwh gwh twh hz khz ghz v kv j kj n kn l cl dl ft lb lbs mph rpm min us$ x p dr mr mrs sr tv vs'))
// Después de un número, todo lo que tenga hasta tres letras puede ser una unidad, menos esto.
const COMUNES_CORTAS = new Set(lista('y o de del al el la los las un uno una dos mil en con por sin que se es dia mes año vez of to in on at by or and the for per one two six ten day'))
// Las de más de tres letras que con otra mayúscula son otra unidad, como mbar y Mbar.
const CON_VOCAL = /^(?:[mp](?:rad|rem|bar|cal|gal|mol|ohm|osm|kat|ton|bit|byte|baud|watt|volt|gram|liter)s?|[kmgtp]ibps)$/
// Mezcla mayúsculas de otra forma que «Naves» o «NAVES», como mIU o MDa.
const mezclada = palabra=>/\p{Ll}/u.test(palabra) && /\p{Lu}/u.test(palabra) && !/^\p{Lu}\p{Ll}+$/u.test(palabra)
const esSimbolo = (palabra,exacta)=>palabra.replace(/^[^\p{L}\d]*\d[\d.,]*/u,'').split(/[/·]/).some((parte,i)=>{
  const tal = parte.replace(/[²³23]$/,''), u = tal.toLowerCase(), corta = u.match(/\p{L}/gu)?.length<=3
  // En «km/h» y «m/s» la hora y el segundo no se confunden.
  if (!/[a-z]/.test(u) || SIN_OTRA.has(u) || i && /^[hs]$/.test(u)) return false
  return !/[aeiouy]/.test(u) || CON_VOCAL.test(u) || (exacta || corta) && mezclada(tal) || exacta && corta && !COMUNES_CORTAS.has(u)
})
// Lo que se ve de un texto, sin los signos de los bordes. Los de adentro quedan. En los
// símbolos la mayúscula cuenta y en las palabras no; exacta es para la que sigue a un
// número, que puede ser una unidad.
export const vista = (texto,exacta=true)=>sinTildes(texto).trim().replace(/^[¿¡"'“”‘’«([]+|[.,;:!?…"'“”’»)\]]+$/gu,'').split(' ').map(p=>{
  const escrita = p.replace(/º(?=[cf]$)/i,'°'), baja = escrita.toLowerCase()
  return esSimbolo(escrita,exacta || /\d/.test(p)) ? escrita : baja
}).join(' ')

// Un entero en palabras. En español, terminado en «uno», «un» o «una».
function entero(n,idioma,modo) {
  const sigue = (m,otro=modo)=>entero(m,idioma,otro), en = idioma==='en'
  if (n<CHICOS[idioma].length) return en ? CHICOS.en[n] : CHICOS.es[n].replace(/uno$/,modo)
  if (n<100) return DECENAS[idioma][Math.floor(n/10)-(en ? 2 : 3)]+(n%10 ? (en ? modo.une : ' y ')+sigue(n%10) : '')
  const resto = m=>m ? (en && modo.and && m<100 ? ' and ' : ' ')+sigue(m) : ''
  if (n<1000) return (en ? CHICOS.en[Math.floor(n/100)]+' hundred' : n===100 ? 'cien' : CIENTOS[Math.floor(n/100)-1].replace(/os$/,modo==='una' ? 'as' : 'os'))+resto(n%100)
  const [ceros,uno,varios] = MULTIPLOS[idioma].find(([c,nombre])=>n>=10**c && !nombre.includes(' ')), cuantos = Math.floor(n/10**ceros)
  const cabeza = uno==='mil' && cuantos===1 ? uno : sigue(cuantos,en ? modo : uno==='mil' && modo==='una' ? 'una' : 'un')+' '+(cuantos===1 ? uno : varios)
  return cabeza+resto(n%10**ceros)
}
const sinRepetir = lista=>[...new Set(lista)]
function enteros(n,idioma) {
  if (idioma==='es') return sinRepetir(['uno','un','una'].map(modo=>entero(n,'es',modo)))
  const modos = [{une:'-'},{une:' '},{une:'-',and:true},{une:' ',and:true}], dichos = modos.map(m=>entero(n,'en',m))
  // Los años van de a dos cifras: «twenty twenty-four», «nineteen hundred».
  const cola = n%100
  if (n>1000 && n<10000 && n%1000 && (!cola || cola>9)) dichos.push(...modos.map(m=>entero(Math.floor(n/100),'en',m)+' '+(cola ? entero(cola,'en',m) : 'hundred')))
  return sinRepetir(dichos).flatMap(d=>[d,...(/^one (?:hundred|thousand|\w+illion)/.test(d) ? [d.replace('one','a')] : [])])
}

// Un número positivo, escrito con punto decimal, en palabras y en cifras.
function enPalabras(numero,idioma) {
  const [parte,decimales] = numero.split('.'), cabezas = enteros(Number(parte),idioma)
  if (!decimales) return cabezas
  const colas = [[...decimales].map(d=>CHICOS[idioma][d]).join(' '),...(/^[1-9]\d/.test(decimales) ? enteros(Number(decimales),idioma) : [])]
  return cabezas.flatMap(c=>COMA[idioma].flatMap(coma=>colas.map(d=>c+' '+coma+' '+d)))
}
// «3.000» es tres mil en español y tres en inglés: solo vale en el idioma del guion.
const DOS_LECTURAS = /^[1-9]\d{0,2}(?:[.,]\d{3})+$/
function enCifras(numero,idioma) {
  const [parte,decimales] = numero.split('.')
  return sinRepetir([['es','.',','],['en',',','.']].flatMap(([id,miles,coma])=>[parte,parte.replace(/\B(?=(\d{3})+$)/g,miles)]
    .map(p=>p+(decimales ? coma+decimales : '')).filter(n=>id===idioma || !DOS_LECTURAS.test(n))))
}
// El mismo número con la coma corrida, sin pasar por la coma flotante.
function correr(numero,ceros) {
  const [parte,decimales=''] = numero.split('.'), cifras = parte.padStart(1-ceros,'0')+decimales.padEnd(ceros,'0'), corte = parte.padStart(1-ceros,'0').length+ceros
  return (cifras.slice(0,corte).replace(/^0+(?=\d)/,'')+'.'+cifras.slice(corte)).replace(/\.?0*$/,m=>m.startsWith('.') ? '' : m).replace(/(\.\d*?)0+$/,'$1')
}
// Con más de 15 cifras un Number redondea: solo vale escrito en cifras.
const esEnorme = numero=>numero.replace('.','').length>15
// Cada forma del número solo, si está en cifras y si termina en un múltiplo que pide «de».
function solos(numero,negativo,idiomas,idioma) {
  const enorme = esEnorme(numero)
  const formas = idiomas.flatMap(id=>{
    const justos = sinRepetir([numero,correr(numero,0)])
    const partidos = enorme ? [] : MULTIPLOS[id].flatMap(([ceros,uno,varios])=>{
      const cuantos = correr(numero,-ceros), [parte,decimales=''] = cuantos.split('.')
      if (decimales.length>3 || Number(cuantos)<0.1 || parte.length>(uno==='millon' ? 6 : 3)) return []
      const nombre = cuantos==='1' ? uno : varios
      return [...enCifras(cuantos,idioma).map(n=>[n+' '+nombre,true]),...(cuantos==='1' ? [] : enPalabras(cuantos,id).map(n=>[n+' '+nombre,false]))]
    })
    return [...justos.flatMap(n=>[...enCifras(n,idioma).map(t=>[t,true]),...(enorme ? [] : enPalabras(n,id)).map(t=>[t,false])]),...partidos]
      .flatMap(([t,cifra])=>!negativo ? [[t,cifra]] : [...MENOS[id].map(m=>[m+' '+t,false]),...(cifra ? [['-'+t,true],['−'+t,true]] : [])])
  })
  return formas.map(([texto,cifra])=>({texto,cifra,grande:/llon(?:es)?$|llion$/.test(texto)}))
}

// Cómo se dice cada unidad. Lo que acompaña al número en la pantalla también está escrito ahí.
const GRADOS = ['°','grados celsius','grados centigrados','grados','degrees celsius','degrees']
const DICHO = {
  __proto__:null,
  '%':['por ciento','percent','per cent'],'°':['grados','degrees'],'°c':GRADOS,'°f':['°','grados fahrenheit','grados','degrees fahrenheit','degrees'],
  km:['kilometros','kilometro','kilometers','kilometer','kilometres','kilometre'],m:['metros','metro','meters','meter','metres','metre'],
  cm:['centimetros','centimetro','centimeters','centimeter','centimetres','centimetre'],mm:['milimetros','milimetro','millimeters','millimeter','millimetres','millimetre'],
  'km/h':['kilometros por hora','kilometers per hour','kilometres per hour'],mph:['millas por hora','miles per hour'],'m/s':['metros por segundo','meters per second','metres per second'],
  kg:['kilogramos','kilogramo','kilos','kilo','kilograms','kilogram'],g:['gramos','gramo','grams','gram'],t:['toneladas','tonelada','ton','tons','tonne','tonnes'],
  s:['segundos','segundo','seconds','second'],h:['horas','hora','hours','hour'],min:['minutos','minuto','minutes','minute'],
  '$':['dolares','dolar','dollars','dollar'],'us$':['dolares','dolar','dollars','dollar'],'€':['euros','euro'],'£':['libras','libra','pounds','pound'],
  x:['veces','times']
}
// Un texto con sus números y unidades en letras, para saber cuánto se tarda en decirlo. De
// las formas de leer un número se usa siempre una: entero, con los decimales de a una cifra,
// y en inglés cuatro cifras seguidas como un año, de a dos. Con un cero adelante o más de 15
// cifras, de a una. tras dice si la palabra sigue a un número: ahí «km» es una unidad.
export function leer(texto,idioma,tras=false) {
  // En DICHO los nombres en español van primero y los que están en inglés, al final.
  const nombre = afijo=>DICHO[vista(afijo)]?.at(idioma==='en' ? -1 : 0).replace('°','grados')
  const deAUna = cifras=>[...cifras].map(c=>CHICOS[idioma][c]).join(' ')
  const entera = cifras=>{
    if (cifras.length>15 || /^0\d/.test(cifras)) return deAUna(cifras)
    const formas = enteros(Number(cifras),idioma)
    return cifras.length===4 && formas.find(f=>!f.includes('thousand')) || formas[0]
  }
  const cantidad = escrito=>{
    const miles = idioma==='en' ? /^[1-9]\d{0,2}(?:,\d{3})+(?![\d,])/ : /^[1-9]\d{0,2}(?:\.\d{3})+(?![\d.])/, [grande] = miles.exec(escrito) ?? []
    // Con sus miles separados no es un año: «1,999» se lee entero.
    if (grande) return enteros(Number(grande.replace(/\D/g,'')),idioma)[0]+(escrito.length>grande.length ? ' '+COMA[idioma][0]+' '+deAUna(escrito.slice(grande.length).replace(/\D/g,'')) : '')
    const partes = escrito.split(/[.,]/)
    return partes.length===2 ? entera(partes[0])+' '+COMA[idioma][0]+' '+deAUna(partes[1]) : partes.map(entera).join(' ')
  }
  const visto = vista(texto), numeros = /\d+(?:[.,]\d+)*/g, [numero,otro] = visto.match(numeros) ?? []
  if (!numero) return (tras || !/\p{L}/u.test(visto)) && nombre(visto) || texto
  if (otro) return visto.replace(numeros,cantidad)
  const [antes,despues] = visto.split(numero)
  return [/^[-−]$/.test(antes) ? MENOS[idioma][0] : nombre(antes) ?? antes,cantidad(numero),nombre(despues) ?? despues].join(' ').trim()
}

// Un adorno, como «≈», no es una unidad: se puede decir el número sin él.
const esUnidad = afijo=>!!DICHO[afijo] || /[\p{L}\p{N}\p{Sc}]/u.test(afijo)

// Todo lo que se puede decir por lo que hay en pantalla: el número con lo que lo acompaña.
// valor es un número o el texto que se ve. Sin nada que se pueda decir, no hay formas.
function decibles({valor,decimales,prefijo='',sufijo=''},idioma) {
  const idiomas = idioma ? [idioma] : ['es','en']
  let numero, negativo, antes = vista(prefijo), despues = vista(sufijo)
  if (typeof valor==='number') {
    numero = Math.abs(valor).toFixed(decimalesDe({valor,decimales}))
    negativo = valor<0 && Number(numero)!==0
  } else {
    const escrito = vista(valor), [,signo,delante,cifras,detras] = /^([-−]?)([^\p{L}\p{N}]*)(\d[\d.,]*)(.*)$/u.exec(escrito) ?? []
    // El número que se lee en esas cifras: el que se escribe igual en el idioma del guion.
    const leidos = [[/\./g,','],[/,/g,'.']].map(([miles,coma])=>cifras?.replace(miles,'').replace(coma,'.')).filter(n=>/^\d+(?:\.\d+)?$/.test(n) && enCifras(n,idioma).includes(cifras))
    if (new Set(leidos).size!==1) return {formas:new Set(/\d/.test(valor) || separar(escrito).every(p=>nombra(p,idiomas)) ? [escrito] : []),solas:new Set()}
    ;[numero,negativo,antes,despues] = [leidos[0],!!signo,delante.trim(),detras.trim()]
  }
  // « millones» al lado del número es parte del número.
  const por = MULTIPLOS.es.concat(MULTIPLOS.en).flatMap(([ceros,...nombres])=>nombres.map(n=>[ceros,n])).sort((a,b)=>b[1].length-a[1].length)
    .find(([ceros,n])=>(despues+' ').startsWith(n+' ') && !esEnorme(correr(numero,ceros)))
  if (por) [numero,despues] = [correr(numero,por[0]),despues.slice(por[1].length).trim().replace(/^(?:de|of) /,'')]
  let formas = solos(numero,negativo,idiomas,idioma)
  const solas = new Set(por ? [] : formas.map(f=>f.texto))
  // Lo que va después: pegado a una cifra si es como está escrito, o con su nombre.
  const seguir = (afijo,nombres)=>formas.flatMap(f=>nombres.flatMap(n=>[...(f.cifra && (n===afijo || !/\p{L}/u.test(n)) ? [f.texto+n] : []),f.texto+' '+n,...(f.grande ? [f.texto+' de '+n,f.texto+' of '+n] : [])])
    .map(texto=>({...f,texto,cifra:false})))
  if (antes) formas = [...(esUnidad(antes) ? [] : formas),...formas.flatMap(f=>[antes+f.texto,antes+' '+f.texto].map(texto=>({...f,texto}))),...seguir(undefined,DICHO[antes]??[])]
  if (despues) formas = [...(esUnidad(despues) ? [] : formas),...seguir(despues,[despues,...(DICHO[despues]??[])])]
  return {formas:new Set(formas.map(f=>f.texto)),solas,unidad:!!por || [antes,despues].some(esUnidad)}
}

// Palabras que hablan de una cantidad aunque no se sepa cuál. «Un» y «una» no: están en
// cualquier frase.
const NUMEROS = Object.fromEntries(['es','en'].map(id=>[id,new Set([...CHICOS[id],...DECENAS[id],...MULTIPLOS[id].flat().filter(n=>typeof n==='string').flatMap(lista),
  ...(id==='es' ? [...CIENTOS,...CIENTOS.map(c=>c.replace(/os$/,'as')),'cien','veintiun','veintiuna'] : [])])]))
const CANTIDAD = new Set(lista('medio media decena decenas docena docenas cientos centena centenas centenar centenares millar millares miles trillon trillones cuatrillon cuatrillones '+
  'par pares pair pairs half dozen dozens tens hundred hundreds thousands millions billions trillions quadrillion quadrillions'))
const COMUNES = new Set(['un','una','uno','a','one'])
// Sin saber el idioma, «once» y «ten» no son siempre un número.
const DE_DOS_IDIOMAS = new Set(['once','ten'])
const GUION = /[-‐‑‒–—―−]/, CON_CIFRAS = /^[^\p{L}\p{N}]*\p{N}/u
const nombra = (palabra,idiomas)=>palabra.split(GUION).some(p=>idiomas.some(id=>NUMEROS[id].has(p)))
// Si es un número, en cifras o en palabras: lo que sigue puede ser su unidad. «Un» no
// alcanza, porque también es un artículo.
export const esNumero = (palabra,idioma)=>{
  const p = vista(palabra).toLowerCase()
  return CON_CIFRAS.test(p) || !COMUNES.has(p) && nombra(p,idioma ? [idioma] : ['es','en'])
}

// Lo que va pegado a un número y lo cambia: «cinco y medio», «dos tercios», «cinco a
// siete», «cuarenta y pico», «dos metros por segundo» o «dos metros cuadrados».
const PARTES = /^(?:(?:medi|cuart|terci|tercer|quint|sext|septim|octav|noven|decim|.*esim)[oa]s?|pico|tant[oa]s|half|halves|quarters?|thirds?|odd|.*(?:four|fif|six|seven|eigh|nin|ten|eleven|twelf|teen|tie|hundred|thousand|llion)ths?)$/
const esParte = p=>PARTES.test(p) || ['','a'].some(fin=>/.avos?$/.test(p) && NUMEROS.es.has(p.replace(/avos?$/,fin)))
const UNEN = new Set(lista('y and con coma punto point a to hasta o u or por by x de of mas plus menos minus bajo below entre sobre over')), ARTICULOS = new Set(['un','una','a'])
// Lo que puede haber entre dos cantidades de una misma cuenta: «nueve de cada diez»,
// «nine out of ten», «dos y un cuarto», «tres de los cinco».
const NEXOS = new Set([...UNEN,...ARTICULOS,...lista('cada every each out in los las the')])
const OTRA_UNIDAD = new Set(lista('fahrenheit celsius centigrados kelvin cuadrado cuadrados cuadrada cuadradas cubico cubicos cubica cubicas squared cubed percent luz light'))
// «Diez dividido por dos» no dice ni diez ni dos.
const OPERA = new Set(lista('dividido dividida multiplicado multiplicada divided multiplied'))
// Con qué se arma otra unidad: «por segundo», «a la hora», «an hour» o «al cuadrado».
const RAZON = /^(?:(?:por|per|a)(?: (?:cada|el|la|un|una|a|each|every))?|al|an|cada|each|every) (\S+)/
const MEDIDAS = new Set([...Object.values(DICHO).flat().flatMap(lista).filter(d=>!['por','per'].includes(d)),
  ...lista('dia semana mes año day week month year square cubic cuadrado cubo')])
const TERMINA = /[.!?]["'”’»)\]]*$/

// Si algo pegado al tramo de i a k hace dudar de que el número sea ese. No hace falta para
// no perder palabras: el número se ve igual y lo pegado queda en el subtítulo.
function pegada(palabras,i,k,idiomas) {
  const palabra = n=>palabras[n]===undefined ? undefined : vista(palabras[n]).toLowerCase(), suelto = n=>palabras[n]!==undefined && !palabras[n].replace(GUION,'')
  const cantidad = n=>{
    const p = palabra(n)
    return CON_CIFRAS.test(p) || CANTIDAD.has(p) || OPERA.has(p) || esParte(p) || !ARTICULOS.has(p) && nombra(p,idiomas)
  }
  // Si desde n, hacia un lado, hay otra cantidad sin que termine la frase.
  function otraCantidad(n,paso) {
    const acaba = ()=>TERMINA.test(palabras[n])
    for (;palabras[n]!==undefined && (paso>0 || !acaba());n+=paso) {
      if (cantidad(n)) return true
      if (!NEXOS.has(palabra(n)) || paso>0 && acaba()) return false
    }
    return false
  }
  // Un guion suelto adelante puede ser un menos, y uno atrás no separa.
  if (suelto(i-1) || idiomas.some(id=>MENOS[id].includes(palabra(i-1)))) return true
  const cerrada = TERMINA.test(palabras[k-1])
  while (suelto(k)) k++
  if (palabras[k]!==undefined && !cerrada) {
    if (otraCantidad(k,1) || OTRA_UNIDAD.has(palabra(k)) || ['coma','punto','point'].includes(palabra(k))) return true
    if (UNEN.has(palabra(k)) && ARTICULOS.has(palabra(k+1)) && MEDIDAS.has(palabra(k+2))) return true
    if (MEDIDAS.has(RAZON.exec([0,1,2].map(n=>palabra(k+n)).join(' '))?.[1])) return true
  }
  return otraCantidad(i-1,-1)
}

// Los largos de los tramos que, desde i, dicen justo lo que hay en pantalla, del más
// largo al más corto. corta(i) dice si después de la palabra i hay una pausa: adentro no va.
export function iguales(palabras,opciones,idioma,corta=()=>false) {
  const {formas,...mas} = decibles(opciones,idioma), largo = Math.max(0,...[...formas].map(f=>f.split(' ').length))
  return {...mas,hay:formas.size>0,desde(i) {
    const largos = []
    for (let n=1;n<=largo && i+n<=palabras.length && (n===1 || !corta(i+n-2));n++) if (formas.has(vista(palabras.slice(i,i+n).join(' ')))) largos.unshift(n)
    return largos
  }}
}

// Los tramos que la voz dice y ya se ven en el número de la pantalla, y si queda alguna
// otra cantidad de la que dudar. Sin unidad, el mismo valor dicho dos veces no se elige.
export function menciones(palabras,opciones,idioma,{corta}={}) {
  const idiomas = idioma ? [idioma] : ['es','en'], {hay,solas,unidad,desde} = iguales(palabras,opciones,idioma,corta), hallados = []
  if (!hay) return {tramos:[],dudosos:[],dudas:false}
  for (let i=0;i<palabras.length;) {
    const [n] = desde(i), sola = n===1 && vista(palabras[i])
    if (n) hallados.push({desde:i,hasta:i+n,bien:!(sola && (!unidad && COMUNES.has(sola) || !idioma && DE_DOS_IDIOMAS.has(sola))) && !pegada(palabras,i,i+n,idiomas)})
    i += n??1
  }
  const tramos = hallados.filter(t=>t.bien && (unidad || hallados.length===1)).map(({desde,hasta})=>({desde,hasta}))
  const dudosos = palabras.flatMap((palabra,i)=>{
    const p = vista(palabra).toLowerCase(), habla = CON_CIFRAS.test(p) || CANTIDAD.has(p) || solas.has(p) || !COMUNES.has(p) && nombra(p,idiomas)
    return habla && !tramos.some(t=>i>=t.desde && i<t.hasta) ? [{desde:i,hasta:i+1}] : []
  })
  return {tramos,dudosos,dudas:dudosos.length>0}
}
