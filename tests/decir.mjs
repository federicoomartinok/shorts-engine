// Números en palabras y azar con semilla para las pruebas, sin usar los del motor.
export const CHICOS={es:'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve'.split(' '),
  en:'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')}
export const DECENAS={es:'treinta cuarenta cincuenta sesenta setenta ochenta noventa'.split(' '),en:'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')}
export const CIENTOS='ciento doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos'.split(' ')
const GRANDES={es:[[1e12,'billón','billones'],[1e6,'millón','millones'],[1e3,'mil','mil']],en:[[1e12,'trillion','trillion'],[1e9,'billion','billion'],[1e6,'million','million'],[1e3,'thousand','thousand']]}
export function enPalabras(n,idioma) {
  if (n<CHICOS[idioma].length) return CHICOS[idioma][n]
  const primera=idioma==='es'?3:2
  if (n<100) return DECENAS[idioma][Math.floor(n/10)-primera]+(n%10 ? (idioma==='es'?' y ':'-')+CHICOS[idioma][n%10] : '')
  if (n===100 && idioma==='es') return 'cien'
  if (n<1000) return (idioma==='es' ? CIENTOS[Math.floor(n/100)-1] : CHICOS.en[Math.floor(n/100)]+' hundred')+(n%100 ? ' '+enPalabras(n%100,idioma) : '')
  const [vale,uno,varios]=GRANDES[idioma].find(([v])=>n>=v), cuantos=Math.floor(n/vale)
  const cabeza=idioma==='es' && cuantos===1 ? (vale===1e3 ? uno : 'un '+uno) : (idioma==='es' ? enPalabras(cuantos,idioma).replace(/uno$/,'un') : enPalabras(cuantos,idioma))+' '+(cuantos===1?uno:varios)
  return cabeza+(n%vale ? ' '+enPalabras(n%vale,idioma) : '')
}

export const sortear=semilla=>n=>{semilla=(Math.imul(semilla,1664525)+1013904223)>>>0;return Math.floor(semilla/2**32*n)}
