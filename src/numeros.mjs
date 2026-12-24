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
  es:{mil:1e3,millon:1e6,millones:1e6,billon:1e12,billones:1e12},
  en:{thousand:1e3,million:1e6,billion:1e9,trillion:1e12}
}
const UNE = {es:'y',en:'and'}, COMA = {es:['coma','punto'],en:['point']}, MENOS = {es:['menos'],en:['minus','negative']}
// Palabras que hablan de una cantidad aunque no se sepa cuál. «Un» y «una» no: están
// en cualquier frase.
const CANTIDAD = new Set(['medio','media','decena','docena','centenar','millar','miles','half','dozen','hundred','hundreds','thousands','millions'])
const COMUNES = new Set(['un','una','uno','a','one'])

// La forma en que se comparan: sin mayúsculas, tildes ni puntuación en los bordes.
export const llana = palabra=>clave(palabra).normalize('NFD').replace(/\p{M}+/gu,'')
// Lo que se ve de una palabra. Los símbolos cuentan: un 40 en pantalla no muestra un «40%».
export const vista = palabra=>palabra.toLowerCase().normalize('NFD').replace(/\p{M}+/gu,'').replace(/º/g,'°')
  .replace(/^[¿¡"'“”‘’«([]+|[.,;:!?…"'“”’»)\]]+$/gu,'')

// Lo que puede valer una cifra escrita. El punto y la coma cambian de papel según el
// idioma; sin él, o si en él no se puede leer, vale cualquiera de las dos lecturas.
export function cifras(palabra,idioma) {
  const m = /^([-−]?)([^\p{L}\p{N}]*)(\d[\d.,]*)(.*)$/u.exec(vista(palabra).trim())
  if (!m) return
  const [,signo,antes,numero,resto] = m, limpio = numero.replace(/[.,]+$/,''), k = signo ? -1 : 1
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
    // «Menos -5» no se sabe qué es.
    return {valores:enCifras.valores.map(v=>signo<0 && v<0 ? NaN : signo*v*factor),hasta,resto,simbolo:enCifras.antes}
  }
  for (;k<trozos.length;k++) {
    const p = palabra(k)
    if (p===UNE[idioma] && visto && k+1<trozos.length && Object.hasOwn(uno,palabra(k+1)) && palabra(k+1)!=='a') continue
    if (Object.hasOwn(uno,p)) {
      const v = uno[p], base = grupo%100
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
    if (decimales) { valor += Number('0.'+decimales); fin = j }
  }
  return {valores:[signo*valor],hasta:fin}
}

// Cómo se dice cada unidad. Lo que sigue al número en la pantalla también está escrito ahí.
const GRADOS = ['grados celsius','grados centigrados','grados','degrees celsius','degrees']
const DICHO = {
  '%':['por ciento','percent','per cent'],'°':['grados','degrees'],'°c':GRADOS,'ºc':GRADOS,'°f':['grados fahrenheit','grados','degrees fahrenheit','degrees'],
  km:['kilometros','kilometro','kilometers','kilometer','kilometres','kilometre'],m:['metros','metro','meters','meter','metres','metre'],
  cm:['centimetros','centimetro','centimeters','centimeter','centimetres'],mm:['milimetros','milimetro','millimeters','millimeter','millimetres'],
  'km/h':['kilometros por hora','kilometers per hour','kilometres per hour'],mph:['millas por hora','miles per hour'],'m/s':['metros por segundo','meters per second','metres per second'],
  kg:['kilogramos','kilos','kilo','kilograms','kilogram'],g:['gramos','gramo','grams','gram'],t:['toneladas','tonelada','tons','tonnes'],
  s:['segundos','segundo','seconds','second'],h:['horas','hora','hours','hour'],min:['minutos','minuto','minutes','minute'],
  '$':['dolares','dolar','dollars','dollar'],'us$':['dolares','dolar','dollars','dollar'],'€':['euros','euro'],'£':['libras','libra','pounds','pound'],
  x:['veces','times']
}
// Lo que va pegado a un número y lo cambia: «cinco y medio», «dos tercios», «cuarenta y pico».
const PARTES = new Set(('medio media medios medias cuarto cuartos tercio tercios quinto quintos decimo decimos decima decimas centesimo centesimos centesima centesimas '+
  'milesimo milesimos milesima milesimas pico tantos tantas half halves quarter quarters third thirds fifth fifths tenth tenths hundredth hundredths thousandth thousandths odd').split(' '))
const UNEN = new Set(['y','and','con','coma','punto','point']), ARTICULOS = new Set(['un','una','a'])
// Sin saber el idioma, «once» y «ten» no son siempre un número.
const DE_DOS_IDIOMAS = new Set(['once','ten'])
const OTRA_UNIDAD = new Set(['fahrenheit','celsius','centigrados','kelvin','cuadrados','cubicos','squared','cubed'])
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
// - con unidad en pantalla, la voz dice esa unidad o la frase termina ahí;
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
  const iguales = (a,b)=>Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b))
  const [buscado] = buscados, por = multiplo(despues), unidad = formas(despues), moneda = formas(antes)
  const palabra = k=>trozos[k] ? llana(trozos[k].texto) : undefined, escrita = k=>trozos[k] ? vista(trozos[k].texto) : undefined
  const cierra = k=>CIERRA.test(trozos[k].texto)
  const termina = k=>k===trozos.length-1 || trozos[k+1].de!==trozos[k].de && (cierra(k) || corta(trozos[k].de))
  const cantidad = k=>{
    const p = palabra(k)
    return p!==undefined && (CON_CIFRAS.test(trozos[k].texto) || CANTIDAD.has(p) || PARTES.has(p) ||
      idiomas.some(id=>Object.hasOwn(MULTIPLOS[id],p) || Object.hasOwn(UNIDADES[id],p) && !ARTICULOS.has(p)))
  }
  function pegada(i,k) {
    const p = palabra(k)
    if (p!==undefined && !TERMINA.test(trozos[k-1].texto)) {
      if (cantidad(k) || OTRA_UNIDAD.has(p) || ['coma','punto','point'].includes(p)) return true
      if (UNEN.has(p) && (cantidad(k+1) || ARTICULOS.has(palabra(k+1)) && PARTES.has(palabra(k+2)))) return true
    }
    if (!i || TERMINA.test(trozos[i-1].texto)) return false
    return cantidad(i-1) || i>1 && UNEN.has(palabra(i-1)) && !TERMINA.test(trozos[i-2].texto) && cantidad(i-2)
  }
  // Dónde termina una de esas formas si se dice desde k, sin un signo en el medio.
  function sigue(k,lista) {
    // Después de un millón va un «de»: «tres millones de grados».
    const saltos = ['de','of'].includes(palabra(k)) && idiomas.some(id=>Object.hasOwn(MULTIPLOS[id],palabra(k-1))) ? [1,0] : [0]
    for (const forma of lista) for (const salto of saltos)
      if (forma.every((q,n)=>[palabra(k+salto+n),escrita(k+salto+n)].includes(q) && (n===forma.length-1 || !cierra(k+salto+n)))) return k+salto+forma.length
  }

  const candidatos = [], dudosos = []
  for (let i=0;i<trozos.length;) {
    // Un número no sigue después de un signo: «son novecientos. Treinta llegaron».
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
    let bien = !uno && !(!idioma && hasta===i+1 && DE_DOS_IDIOMAS.has(palabra(i)))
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
    bien &&= !pegada(i,k) && (!faltan.length || termina(k-1))
    candidatos.push(tramo(k,{bien,clara:bien && !faltan.length && (pedidas>0 || conMultiplo),mismo:true}))
    i = k
  }
  const claros = candidatos.filter(c=>c.clara), veces = [...candidatos,...dudosos].filter(c=>c.mismo).length
  const elegidos = repetidas ? candidatos.filter(c=>c.bien) : claros.length ? claros : veces===1 ? candidatos.filter(c=>c.bien) : []
  const otros = [...candidatos.filter(c=>!elegidos.includes(c)),...dudosos], limpio = ({desde,hasta})=>({desde,hasta})
  return {tramos:elegidos.map(limpio),dudosos:otros.map(limpio),dudas:otros.length>0}
}
