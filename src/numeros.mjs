// Reconoce un número dicho en español o en inglés, en cifras o en palabras. Sirve
// para no escribir en los subtítulos el número que ya está grande en la pantalla.
import { clave, separar } from './subtitulos.mjs'

const lista = (texto,base,paso=1)=>texto.split(' ').map((p,i)=>[p,base+i*paso])
const UNIDADES = {
  es:Object.fromEntries([...lista('cero uno dos tres cuatro cinco seis siete ocho nueve',0),['un',1],['una',1],
    ...lista('diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve',10),
    ['veintiun',21],['veintiuna',21],...lista('treinta cuarenta cincuenta sesenta setenta ochenta noventa',30,10),
    ['cien',100],['ciento',100],
    ...lista('doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos',200,100),
    ...lista('doscientas trescientas cuatrocientas quinientas seiscientas setecientas ochocientas novecientas',200,100)]),
  en:Object.fromEntries([...lista('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty',0),
    ['a',1],...lista('thirty forty fifty sixty seventy eighty ninety',30,10)])
}
const MULTIPLOS = {
  es:{__proto__:null,mil:1e3,millon:1e6,millones:1e6,billon:1e12,billones:1e12},
  en:{__proto__:null,thousand:1e3,million:1e6,billion:1e9,trillion:1e12}
}
const UNE = {es:'y',en:'and'}, COMA = {es:['coma','punto'],en:['point']}, MENOS = {es:['menos'],en:['minus','negative']}
// Palabras que hablan de una cantidad aunque no se sepa cuál. «Un» y «una» no: están
// en cualquier frase.
const CANTIDAD = new Set(('medio media decena decenas docena docenas cientos centena centenas centenar centenares millar millares miles trillon trillones cuatrillon cuatrillones '+
  'par pares pair pairs half dozen dozens tens hundred hundreds thousands millions billions trillions quadrillion quadrillions').split(' '))
const COMUNES = new Set(['un','una','uno','a','one'])

// Las tildes se perdonan: es común escribir un título en mayúsculas sin ellas. La ñ no,
// que es otra letra: un año no es un ano.
const sinTildes = texto=>texto.normalize('NFD').replace(/n\u0303/gi,m=>m.normalize('NFC')).replace(/\p{M}+/gu,'')
// La forma en que se comparan: sin mayúsculas, tildes ni puntuación en los bordes.
export const llana = palabra=>sinTildes(clave(palabra))

// Símbolos que dicen lo mismo con cualquier mayúscula. Los demás pueden ser otra
// unidad, como mW y MW o Mb y MB. De los que tienen vocales, solo los de la lista.
const SIN_OTRA = new Set('km kg cm °c °f w kw gw tw kwh gwh twh hz khz ghz v kv j kj n kn l cl dl ft lb lbs mph rpm us$ x p dr mr mrs sr tv vs'.split(' '))
const CON_VOCAL = /^(?:a|ma|cal|[mp](?:ah|va|pa|ev|bar|cal|mol|ohm|bit)|[kmgtp]ib(?:ps)?)$/
const conOtraLectura = palabra=>palabra.replace(/^[^\p{L}\d]*\d[\d.,]*/u,'').split(/[/·]/).some((parte,i)=>{
  const u = parte.replace(/[²³23]$/,'')
  // En «km/h» y «m/s» la hora y el segundo no se confunden.
  return /[a-z]/.test(u) && !SIN_OTRA.has(u) && !(i && /^[hs]$/.test(u)) && (!/[aeiouy]/.test(u) || CON_VOCAL.test(u))
})
// Lo que se ve de una palabra. Los símbolos cuentan: un 40 en pantalla no muestra un
// «40%», ni «2°» un «2º».
export const vista = texto=>sinTildes(texto).split(' ').map(p=>{
  const escrita = p.replace(/^[¿¡"'“”‘’«([]+|[.,;:!?…"'“”’»)\]]+$/gu,'').replace(/º(?=[cf]$)/i,'°'), baja = escrita.toLowerCase()
  return conOtraLectura(baja) ? escrita : baja
}).join(' ')

// Lo que puede valer una cifra escrita. El punto y la coma cambian de papel según el
// idioma; sin él, o si en él no se puede leer, vale cualquiera de las dos lecturas.
// Con más cifras de las que se guardan exactas, o con ceros adelante, no se lee.
const EXACTAS = 15
export function cifras(palabra,idioma) {
  const m = /^([-−]?)([^\p{L}\p{N}]*)(\d[\d.,]*)(.*)$/u.exec(vista(palabra).trim())
  if (!m) return
  const [,signo,antes,numero,resto] = m, limpio = numero.replace(/[.,]+$/,''), k = signo ? -1 : 1
  if (/^0\d/.test(limpio) || limpio.replace(/[.,]/g,'').length>EXACTAS) return
  const leidos = [['es','.',','],['en',',','.']].flatMap(([id,miles,coma])=>{
    const [entero,decimales,...sobra] = limpio.split(coma), grupos = entero.split(miles)
    if (sobra.length || decimales?.includes(miles) || grupos.length>1 && (!/^[1-9]\d{0,2}$/.test(grupos[0]) || grupos.slice(1).some(g=>g.length!==3))) return []
    return [{id,valor:k*Number(grupos.join('')+(decimales ? '.'+decimales : ''))}]
  })
  const propios = leidos.filter(l=>l.id===idioma), valores = new Set((propios.length ? propios : leidos).map(l=>l.valor))
  return valores.size ? {valores:[...valores],antes:antes.trim(),resto:resto.trim()} : undefined
}

// Las palabras con cada parte de «twenty-two» por separado, y de cuál salió cada una.
const partirGuiones = palabras=>palabras.flatMap((p,de)=>(/\d/.test(p) ? [p] : p.split(/[-‐‑]/).filter(Boolean)).map(texto=>({texto,de})))

// El número más largo que empieza en i: cuánto vale y dónde termina. pares son los
// años en inglés, como «twenty twenty-four».
function leer(trozos,i,idioma) {
  const uno = UNIDADES[idioma], por = MULTIPLOS[idioma]
  const palabra = k=>k<trozos.length ? llana(trozos[k].texto) : undefined
  let k = i, signo = 1
  if (MENOS[idioma].includes(palabra(k))) { signo = -1; k++ }
  let total = 0, miles = 0, grupo = 0, visto = false, tope = Infinity, pares, fin
  const enCifras = k<trozos.length && cifras(trozos[k].texto,idioma)
  if (enCifras) {
    const {resto} = enCifras
    // En cifras hay hasta dos lecturas: la que sigue multiplicada es cualquiera.
    let factor = 1, hasta = k+1
    while (!resto && Object.hasOwn(por,palabra(hasta)??'')) factor *= por[palabra(hasta++)]
    // «Menos -5» y «0 mil» no se sabe qué son.
    return {valores:enCifras.valores.map(v=>signo<0 && v<0 || !v && factor>1 ? NaN : signo*v*factor),hasta,resto,simbolo:enCifras.antes}
  }
  for (;k<trozos.length;k++) {
    const p = palabra(k)
    // «Treinta y cinco» y «a hundred and five» son un número; «cien y cinco», dos.
    const sigue = Object.hasOwn(uno,palabra(k+1)??'') && palabra(k+1)!=='a' ? uno[palabra(k+1)] : 0
    if (p===UNE[idioma] && sigue && (idioma==='es' ? grupo%100>=20 && grupo%10===0 && sigue<10 : total+miles+grupo>0 && grupo%100===0)) continue
    // Nada sigue a un cero.
    if (visto && !(total+miles+grupo)) break
    if (Object.hasOwn(uno,p)) {
      const v = uno[p], base = grupo%100
      // Nada menor sigue a «cien», y en español las decenas piden una «y».
      if (visto && (p==='a' || palabra(k-1)==='cien' || idioma==='es' && base>=20 && palabra(k-1)!==UNE.es)) break
      if (grupo && !(v<10 && v>0 && base%10===0 && base!==10 || v>=10 && v<100 && base===0 && grupo>=100)) {
        if (idioma==='en' && !total && !miles && grupo>=10 && grupo<100 && v>=10 && v<100 && pares===undefined) { pares = grupo; grupo = v; visto = true; fin = k+1; continue }
        break
      }
      if (visto && v===0) break
      grupo += v
    } else if (idioma==='en' && p==='hundred' && pares===undefined && grupo>0 && grupo<100) grupo *= 100
    else if (Object.hasOwn(por,p) && pares===undefined && (visto || p==='mil')) {
      const f = por[p]
      if (f===1e3) {
        if (miles) break
        miles = (grupo||1)*1e3
      } else {
        if (f>=tope || !(miles+grupo)) break
        total += (miles+grupo)*f
        miles = 0
        tope = f
      }
      grupo = 0
    } else break
    visto = true
    fin = k+1
  }
  if (!visto) return
  let valor = (pares??0)*100+total+miles+grupo
  if (COMA[idioma].includes(palabra(fin))) {
    // «Ocho coma cinco», «cero coma ochenta y cinco» o «point eight five».
    let j = fin+1, decimales = ''
    while (j<trozos.length && uno[palabra(j)]<10 && palabra(j)!=='a') decimales += uno[palabra(j++)]
    const junto = !decimales && j<trozos.length ? leer(trozos,j,idioma) : undefined
    if (junto?.valores[0]>=10 && junto.valores[0]<1000) { decimales = String(junto.valores[0]); j = junto.hasta }
    if (decimales) { valor = String(valor).length+decimales.length>EXACTAS ? NaN : valor+Number('0.'+decimales); fin = j }
  }
  return {valores:[valor<10**EXACTAS ? signo*valor : NaN],hasta:fin}
}

// Cómo se dice cada unidad. Lo que sigue al número en la pantalla también está escrito ahí.
const GRADOS = ['grados celsius','grados centigrados','grados','degrees celsius','degrees']
const DICHO = {
  __proto__:null,
  '%':['por ciento','percent','per cent'],'°':['grados','degrees'],'°c':GRADOS,'°f':['grados fahrenheit','grados','degrees fahrenheit','degrees'],
  km:['kilometros','kilometro','kilometers','kilometer','kilometres','kilometre'],m:['metros','metro','meters','meter','metres','metre'],
  cm:['centimetros','centimetro','centimeters','centimeter','centimetres','centimetre'],mm:['milimetros','milimetro','millimeters','millimeter','millimetres','millimetre'],
  'km/h':['kilometros por hora','kilometers per hour','kilometres per hour'],mph:['millas por hora','miles per hour'],'m/s':['metros por segundo','meters per second','metres per second'],
  kg:['kilogramos','kilos','kilo','kilograms','kilogram'],g:['gramos','gramo','grams','gram'],t:['toneladas','tonelada','ton','tons','tonne','tonnes'],
  s:['segundos','segundo','seconds','second'],h:['horas','hora','hours','hour'],min:['minutos','minuto','minutes','minute'],
  '$':['dolares','dolar','dollars','dollar'],'us$':['dolares','dolar','dollars','dollar'],'€':['euros','euro'],'£':['libras','libra','pounds','pound'],
  x:['veces','times']
}
// Lo que va pegado a un número y lo cambia: «cinco y medio», «dos tercios», «cinco a
// siete», «cuarenta y pico», «dos metros por segundo» o «dos metros cuadrados».
const PARTES = /^(?:(?:medi|cuart|terci|tercer|quint|sext|septim|octav|noven|decim|.*esim)[oa]s?|pico|tant[oa]s|half|halves|quarters?|thirds?|odd|.*(?:four|fif|six|seven|eigh|nin|ten|eleven|twelf|teen|tie|hundred|thousand|llion)ths?)$/
const esParte = p=>{
  const avo = /^(.+?)avos?$/.exec(p)?.[1]
  return PARTES.test(p) || avo!==undefined && [avo,avo+'a'].some(n=>Object.hasOwn(UNIDADES.es,n))
}
const UNEN = new Set('y and con coma punto point a to hasta o u or por by x de of mas plus menos minus bajo below entre sobre over'.split(' ')), ARTICULOS = new Set(['un','una','a'])
// Sin saber el idioma, «once» y «ten» no son siempre un número.
const DE_DOS_IDIOMAS = new Set(['once','ten'])
const OTRA_UNIDAD = new Set('fahrenheit celsius centigrados kelvin cuadrado cuadrados cuadrada cuadradas cubico cubicos cubica cubicas squared cubed percent luz light'.split(' '))
// Con qué se arma otra unidad: «por segundo», «a la hora», «an hour» o «al cuadrado».
const RAZON = /^(?:(?:por|per|a)(?: (?:cada|el|la|un|una|a|each|every))?|al|an|cada|each|every) (\S+)/
const MEDIDAS = new Set([...Object.values(DICHO).flat().flatMap(d=>d.split(' ')).filter(d=>!['por','per'].includes(d)),
  ...'dia semana mes año day week month year square cubic cuadrado cubo'.split(' ')])
// Una cifra, con su símbolo si lo tiene. «CO2» y «km²» no son una cantidad.
const CON_CIFRAS = /^[^\p{L}\p{N}]*\p{N}/u
const CIERRA = /[.,;:!?…]["'”’»)\]]*$/, TERMINA = /[.!?]["'”’»)\]]*$/

// Las formas de decir lo que acompaña al número en la pantalla. Un adorno, como «≈»,
// no es una unidad.
function formas(afijo) {
  const junto = vista(afijo??'').trim()
  if (!DICHO[junto] && !/[\p{L}\p{N}\p{Sc}]/u.test(junto)) return
  return [...(DICHO[junto]??[]).map(d=>d.split(' ')),separar(junto).map(vista)].sort((a,b)=>b.length-a.length)
}
// «Tres millones» cuando en la pantalla dice 3 y al lado « millones»: por cuánto
// multiplica y lo que queda por decir.
function multiplo(sufijo) {
  const palabras = separar(vista(sufijo??'')), por = p=>MULTIPLOS.es[p]??MULTIPLOS.en[p]
  let n = 0, factor = 1
  while (por(palabras[n])) factor *= por(palabras[n++])
  if (['de','of'].includes(palabras[n])) n++
  return factor>1 ? {factor,resto:formas(palabras.slice(n).join(' '))} : undefined
}

// Los tramos de palabras que dicen lo que muestra la pantalla, con su unidad, y los
// dudosos. valor es un número o el texto que se ve; un texto sin números no se busca.
// Sin idioma se prueban los dos. Un tramo solo vale si callarlo no pierde nada:
// - con unidad en pantalla, la voz dice esa unidad;
// - no tiene pegada otra cantidad, ni un símbolo que no se ve;
// - si el valor se dice más de una vez, la unidad aclara cuál es. Con repetidas, valen todos.
// corta(i) dice si después de la palabra i hay una pausa.
export function menciones(palabras,{valor,decimales=0,prefijo,sufijo},idioma,{corta=()=>false,repetidas=false}={}) {
  const trozos = partirGuiones(palabras), idiomas = idioma ? [idioma] : ['es','en']
  let buscados = [], antes = prefijo, despues = sufijo
  if (typeof valor==='number') buscados = [Number(valor.toFixed(decimales))]
  else if (/\d/.test(valor)) {
    const leido = cifras(valor,idioma)
    // Con dos lecturas no se sabe qué número es.
    if (leido?.valores.length!==1) return {tramos:[],dudosos:[],dudas:false}
    buscados = leido.valores
    antes = leido.antes
    despues = leido.resto
  } else {
    // «Nueve mil» escrito así también es un número.
    const escrito = partirGuiones(separar(valor))
    buscados = idiomas.map(id=>leer(escrito,0,id)).find(l=>l?.hasta===escrito.length)?.valores ?? []
  }
  if (!buscados.length) return {tramos:[],dudosos:[],dudas:false}
  // Lo único que se perdona es el redondeo de la coma flotante: 5,3 millones es 5300000.
  const iguales = (a,b)=>Number.isFinite(a) && a.toPrecision(EXACTAS)===b.toPrecision(EXACTAS)
  const [buscado] = buscados, por = multiplo(despues), unidad = formas(despues), moneda = formas(antes)
  const palabra = k=>trozos[k] ? llana(trozos[k].texto) : undefined, escrita = k=>trozos[k] ? vista(trozos[k].texto) : undefined
  // Un signo, una pausa o un cambio de toma.
  const cierra = k=>CIERRA.test(trozos[k].texto) || trozos[k+1]?.de!==trozos[k].de && corta(trozos[k].de)
  const cantidad = k=>{
    const p = palabra(k)
    return p!==undefined && (CON_CIFRAS.test(trozos[k].texto) || CANTIDAD.has(p) || esParte(p) ||
      idiomas.some(id=>Object.hasOwn(MULTIPLOS[id],p) || Object.hasOwn(UNIDADES[id],p) && !ARTICULOS.has(p)))
  }
  function pegada(i,k) {
    const p = palabra(k)
    if (p!==undefined && !TERMINA.test(trozos[k-1].texto)) {
      if (cantidad(k) || OTRA_UNIDAD.has(p) || ['coma','punto','point'].includes(p)) return true
      if (UNEN.has(p) && (cantidad(k+1) || ARTICULOS.has(palabra(k+1)) && (esParte(palabra(k+2)??'') || MEDIDAS.has(palabra(k+2))))) return true
      if (MEDIDAS.has(RAZON.exec([0,1,2].map(n=>palabra(k+n)).join(' '))?.[1])) return true
    }
    if (!i || TERMINA.test(trozos[i-1].texto)) return false
    return cantidad(i-1) || i>1 && UNEN.has(palabra(i-1)) && !TERMINA.test(trozos[i-2].texto) && cantidad(i-2)
  }
  // Dónde termina una de esas formas si se dice desde k, sin un signo en el medio.
  function sigue(k,lista) {
    // Después de un millón va un «de»: «tres millones de grados».
    const saltos = ['de','of'].includes(palabra(k)) && idiomas.some(id=>Object.hasOwn(MULTIPLOS[id],palabra(k-1))) ? [1,0] : [0]
    for (const forma of lista) for (const salto of saltos)
      if (forma.every((q,n)=>escrita(k+salto+n)===q && (n===forma.length-1 || !cierra(k+salto+n)))) return k+salto+forma.length
  }

  const candidatos = [], dudosos = []
  for (let i=0;i<trozos.length;) {
    // Un número no sigue después de un signo o una pausa: «son novecientos. Treinta llegaron».
    let tope = i
    while (tope<trozos.length-1 && !cierra(tope)) tope++
    const todas = idiomas.map(id=>leer(trozos.slice(0,tope+1),i,id)).filter(Boolean)
    // La lectura más larga manda: «tres mil» no es un tres.
    const hasta = Math.max(i+1,...todas.map(l=>l.hasta)), lecturas = todas.filter(l=>l.hasta===hasta)
    const uno = hasta===i+1 && COMUNES.has(palabra(i))
    const tramo = (k,mas)=>({desde:trozos[i].de,hasta:trozos[k-1].de+1,...mas})
    if (!lecturas.length) {
      if (CANTIDAD.has(palabra(i)) || CON_CIFRAS.test(trozos[i].texto)) dudosos.push(tramo(i+1))
      i++
      continue
    }
    const valores = lecturas.flatMap(l=>l.valores), {resto,simbolo} = lecturas[0]
    const conMultiplo = !!por && valores.every(v=>iguales(v,buscado*por.factor))
    // Con « millones» en pantalla, un «tres» solo es otra cantidad.
    if (!conMultiplo && (por || !valores.every(v=>iguales(v,buscado)))) {
      if (!uno) dudosos.push(tramo(hasta,{mismo:valores.some(v=>iguales(v,buscado))}))
      i = hasta
      continue
    }
    // Lo que la voz tiene que decir además del número.
    let faltan = [por ? por.resto : unidad,moneda].filter(Boolean), k = hasta
    let bien = !(!idioma && hasta===i+1 && DE_DOS_IDIOMAS.has(palabra(i)))
    const pedidas = faltan.length
    if (simbolo) {
      bien &&= simbolo===vista(antes??'').trim()
      faltan = faltan.filter(u=>u!==moneda)
    }
    if (resto) {
      bien &&= !por && unidad!==undefined && (unidad.some(u=>u.join('')===resto) || resto===vista(despues).trim() || resto==='°' && vista(despues).trim().startsWith('°'))
      faltan = faltan.filter(u=>u!==unidad)
    }
    while (faltan.length && k<trozos.length && !cierra(k-1)) {
      const dicha = faltan.find(u=>sigue(k,u)!==undefined)
      if (!dicha) break
      k = sigue(k,dicha)
      faltan = faltan.filter(u=>u!==dicha)
    }
    // Con «twenty-two» partido, la palabra entera tiene que quedar adentro.
    bien &&= trozos[i-1]?.de!==trozos[i].de && trozos[k]?.de!==trozos[k-1].de
    // «Un» y «una» son un número solo si la voz dice la unidad: «un metro».
    bien &&= !pegada(i,k) && !faltan.length && !(uno && !pedidas)
    candidatos.push(tramo(k,{bien,clara:bien && (pedidas>0 || conMultiplo),mismo:true}))
    i = k
  }
  const claros = candidatos.filter(c=>c.clara), veces = [...candidatos,...dudosos].filter(c=>c.mismo).length
  const elegidos = repetidas ? candidatos.filter(c=>c.bien) : claros.length ? claros : veces===1 ? candidatos.filter(c=>c.bien) : []
  const otros = [...candidatos.filter(c=>!elegidos.includes(c)),...dudosos], limpio = ({desde,hasta})=>({desde,hasta})
  return {tramos:elegidos.map(limpio),dudosos:otros.map(limpio),dudas:otros.length>0}
}
