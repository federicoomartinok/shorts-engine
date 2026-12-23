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
const CANTIDAD = new Set(['medio','media','decena','docena','centenar','millar','miles','half','dozen','hundreds','thousands','millions'])
const COMUNES = new Set(['un','una','uno','a','one'])

// La forma en que se comparan: sin mayúsculas, tildes ni puntuación en los bordes.
export const llana = palabra=>clave(palabra).normalize('NFD').replace(/\p{M}+/gu,'')

// Lo que puede valer una cifra escrita: el punto y la coma cambian de papel según el idioma.
export function cifras(palabra) {
  const m = /^([-−+]?)[^\p{L}\p{N}]*(\d[\d.,]*)(.*)$/u.exec(palabra.trim())
  if (!m) return
  const [,signo,numero,resto] = m, limpio = numero.replace(/[.,]+$/,''), k = signo && signo!=='+' ? -1 : 1
  const valores = new Set()
  for (const [miles,coma] of [['.',','],[',','.']]) {
    const [entero,decimales,...sobra] = limpio.split(coma)
    const grupos = entero.split(miles)
    if (sobra.length || decimales?.includes(miles) || grupos.slice(1).some(g=>g.length!==3)) continue
    valores.add(k*Number(grupos.join('')+(decimales ? '.'+decimales : '')))
  }
  return valores.size ? {valores:[...valores],resto:resto.replace(/^[\s.,;:!?…]+|[\s.,;:!?…]+$/gu,'')} : undefined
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
  let total = 0, miles = 0, grupo = 0, visto = false, tope = Infinity, pares, resto = '', fin
  const enCifras = k<trozos.length && cifras(trozos[k].texto)
  if (enCifras) {
    ({resto} = enCifras)
    // En cifras hay hasta dos lecturas: la que sigue multiplicada es cualquiera.
    let factor = 1, hasta = k+1
    while (!resto && Object.hasOwn(por,palabra(hasta)??'')) factor *= por[palabra(hasta++)]
    return {valores:enCifras.valores.map(v=>signo*v*factor),hasta,resto}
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
  return {valores:[signo*valor],hasta:fin,resto}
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
const texto = t=>separar(t??'').map(p=>llana(p)||p.toLowerCase()).filter(Boolean)
const formas = afijo=>{
  const junto = (afijo??'').trim().toLowerCase()
  return [...(DICHO[junto]??[]).map(d=>d.split(' ')),texto(afijo)].filter(l=>l.length)
}

// Los tramos de palabras que dicen ese valor, con su unidad si la nombran, y si hay
// alguna otra cantidad. valor es un número o el texto que se ve; un texto que no es
// un número no se busca. Sin idioma, se prueban los dos.
export function menciones(palabras,{valor,decimales=0,prefijo,sufijo},idioma) {
  const trozos = partirGuiones(palabras), hallados = []
  let dudas = false
  const numero = typeof valor==='number' ? valor : undefined
  const idiomas = idioma ? [idioma] : ['es','en']
  // «Nueve mil» escrito así también es un número.
  const escrito = numero===undefined && !/\d/.test(valor) ? partirGuiones(separar(valor)) : undefined
  const enLetras = escrito && idiomas.map(id=>leer(escrito,0,id)).find(l=>l?.hasta===escrito.length)
  if (escrito && !enLetras) return {tramos:[],dudas:false}
  if (numero===undefined) {
    const busca = texto(valor)
    if (busca.length) for (let i=0;i+busca.length<=palabras.length;i++)
      if (busca.every((q,k)=>(llana(palabras[i+k])||palabras[i+k].toLowerCase())===q)) hallados.push({desde:i,hasta:i+busca.length})
  }
  // Un texto que es solo un número, como un año, se busca además como número.
  const leido = numero===undefined ? cifras(valor) : undefined
  const afijo = leido ? leido.resto : sufijo
  const buscados = numero!==undefined ? [numero,Number(numero.toFixed(decimales))] : enLetras ? enLetras.valores : leido && !/\s\S+\s\S/.test(leido.resto) ? leido.valores : []
  const iguales = (a,b)=>Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b))
  const unidades = [...formas(afijo),...formas(prefijo)]
  for (let i=0;i<trozos.length;) {
    // La lectura más larga manda: «tres mil» no es un tres.
    const lecturas = idiomas.map(id=>leer(trozos,i,id)).filter(Boolean).sort((a,b)=>b.hasta-a.hasta)
    if (!lecturas.length) {
      if (CANTIDAD.has(llana(trozos[i].texto))) dudas = true
      i++
      continue
    }
    let final
    for (const {valores,hasta,resto} of lecturas) {
      if (!valores.some(v=>buscados.some(b=>iguales(v,b) || (hasta-i>0 && conMultiplo(v,b,afijo))))) continue
      if (resto && !unidades.some(u=>u.join('')===texto(resto).join('') || resto.toLowerCase()===(afijo??'').trim().toLowerCase()) && !DICHO[resto.toLowerCase()]) continue
      final = hasta
      // Después de un millón va un «de»: «tres millones de grados».
      const llano = k=>k<trozos.length ? llana(trozos[k].texto) : undefined
      const sigue = [final,...(['de','of'].includes(llano(final)) ? [final+1] : [])]
      const unidad = sigue.flatMap(k=>unidades.filter(u=>u.every((q,n)=>llano(k+n)===q)).map(u=>k+u.length))
      final = Math.max(final,...unidad)
      break
    }
    if (final===undefined) {
      const {hasta} = lecturas[0]
      if (!(hasta===i+1 && COMUNES.has(llana(trozos[i].texto)))) dudas = true
      i = hasta
    } else if (final===i+1 && COMUNES.has(llana(trozos[i].texto))) {
      // Un 1 dicho «un» o «a» puede ser un artículo.
      dudas = true
      i = final
    } else {
      // Con «twenty-two» partido, la palabra entera tiene que quedar adentro.
      const desde = trozos[i].de, ultimo = trozos[final-1].de
      if (trozos[i-1]?.de===desde || trozos[final]?.de===ultimo) dudas = true
      else hallados.push({desde,hasta:ultimo+1})
      i = final
    }
  }
  const unicos = hallados.sort((a,b)=>a.desde-b.desde || b.hasta-a.hasta).filter((h,i,l)=>!i || h.desde>=l[i-1].hasta)
  return {tramos:unicos,dudas}
}

// «Tres millones» cuando en la pantalla dice 3 y al lado « millones».
function conMultiplo(dicho,valor,sufijo) {
  const factor = texto(sufijo).reduce((n,p)=>n*(MULTIPLOS.es[p]??MULTIPLOS.en[p]??1),1)
  return factor>1 && Math.abs(dicho-valor*factor)<=1e-9*Math.abs(dicho)
}
