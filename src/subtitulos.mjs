import { diagnostico, aviso } from './errores.mjs'
// Qué palabras se muestran juntas y cuándo. No mira el formato: los grupos y sus
// tiempos son los mismos en todos; cada composición solo los parte en renglones.

// Silencio que corta un grupo: 0,4 s. Y los renglones que puede ocupar.
export const PAUSA = 19200
export const RENGLONES = 2

export const separar = texto => texto.split(/[ \t\r\n]+/).filter(Boolean)
// Solo se descarta la puntuación de frase en los bordes. Lo que queda solo con
// puntuación, como una raya, no nombra ninguna palabra. #, %, & y @ sí.
const SOLO_PUNTUACION = /^(?:\s|(?![#%&@])\p{P})+$/u
export const clave = palabra => palabra.toLocaleLowerCase('es').normalize('NFC')
  .replace(/^(?:\.{2,}|[\s,;:!?¿¡…"'“”‘’«»()]|\.(?![\p{L}\p{N}]))+|[\s.,;:!?¿¡…"'“”‘’«»()]+$/gu,'')
  .replace(SOLO_PUNTUACION,'')

// Las comillas dejan los sufijos de selección y tiempo fuera de la palabra.
// Dentro, un apóstrofo recto va antes de una letra o cierra la palabra; al abrirla
// también va antes de un número, como en ’90s. Sin
// comillas no puede ir al principio: se confundiría con una sin cerrar.
export const ancla = /^@(?:([a-z0-9]+(?:-[a-z0-9]+)*):)?(’?\p{L}[\p{L}\p{M}]*(?:['’]\p{L}[\p{L}\p{M}]*)*['’]?|'(?:[^'\s]|'(?=\p{L})|(?<=^@(?:[a-z0-9-]+:)?')'(?=\p{N})|(?<=\p{L}\p{M}*)'(?='))+')(#(?:[1-9]\d*)|\$)?([+-]\d+(?:\.\d+)?)?$/u
export { ayudaAncla } from './errores.mjs'

// Las palabras de una entrada de la toma, que puede traer varias.
const partes = p => separar(p.palabra).map(palabra=>({...p,palabra,entrada:p.palabra}))

// Un grupo que se ve menos que esto no se llega a leer: 0,6 s. Con menos de 0,4 s
// casi no se ve.
const BREVE = 28800
const FUGAZ = 19200

// Palabras que quedan colgadas al final de un grupo porque piden la que sigue. Las
// que también cierran una idea, como «eso» o «solo», no van.
const ENLACES = new Set([
  // Conjunciones, preposiciones y relativos
  'y e o u ni que si como cuando donde mientras porque pero sino aunque de del a al en con por para sin sobre entre',
  'desde hasta hacia tras según ante bajo contra durante',
  'and or but nor that if than as when while where because until who which',
  'of to in on at by for from with without into onto about after before under over through between',
  // Artículos, demostrativos y posesivos
  'el la los las lo un una unos unas este esta estos estas ese esa esos esas aquel aquella aquellos aquellas',
  'mi mis tu tus su sus nuestro nuestra nuestros nuestras',
  'the a an this these those my your his her its our their',
  // Cantidad y grado, y los adjetivos que solo van delante
  'cada otro otra otros otras algún alguna algunos algunas ningún ninguna cualquier todo toda todos todas',
  'muy más menos tan casi gran buen primer tercer',
  'each every some any no all both another such very more most less so too',
  // Pronombres y auxiliares pegados al verbo
  'me te se nos le les no he ha han hemos i we she they'
].flatMap(v=>v.split(' ')))

// Costo mínimo de cada sufijo en décimas. En empate gana el primer
// bloque más largo y se aplica el mismo criterio al resto.
function repartir(tramo,maximo,grupos,entra=()=>true,extra=0) {
  const n=tramo.length
  const signos=tramo.map(p=>/\p{P}$/u.test(p.palabra.trimEnd()))
  const cortes=tramo.map(({palabra},i)=>{
    const letras=palabra.match(/\p{L}/gu)?.length ?? 0
    return i===n-1 || signos[i] || !letras ? 0 : ENLACES.has(clave(separar(palabra).at(-1))) ? 40 : letras<=3 ? 15 : 0
  })
  const costo=[], siguiente=[]
  costo[n]=0
  for (let i=n-1;i>=0;i--) {
    costo[i]=Infinity
    let interior=0, junto=''
    for (let j=i;j<n && j<i+maximo+extra;j++) {
      // Más de lo que entra, nunca; salvo una palabra que ya sola no entra.
      junto+=(junto && ' ')+tramo[j].palabra
      if (j>i && !entra(junto)) break
      const solo=i===j && n>1 ? 3 : 0
      const dura=(tramo[j+1]?.inicio??tramo[j].fin)-tramo[i].inicio
      const breve=n===j-i+1 || dura>=BREVE ? 0 : dura<FUGAZ ? 20 : 12
      const larga=j-i>=maximo ? 26 : 0
      const total=10+larga+solo+breve+interior+cortes[j]+costo[j+1]
      if (total<=costo[i]) {
        costo[i]=total
        siguiente[i]=j+1
      }
      if (signos[j]) interior=6
    }
  }
  for (let i=0;i<n;i=siguiente[i]) grupos.push(tramo.slice(i,siguiente[i]))
}

export function agrupar(palabras,{palabras:maximo,pausa=PAUSA,entra,extra}) {
  if (maximo===1) return palabras.map(p=>[p])
  const grupos = []
  let inicio=0
  for (let i=1;i<=palabras.length;i++) {
    const p=palabras[i], anterior=palabras[i-1]
    if (p && !p.corte && p.toma===anterior.toma && p.inicio-anterior.fin<pausa) continue
    repartir(palabras.slice(inicio,i),maximo,grupos,entra,extra)
    inicio=i
  }
  return grupos
}

// Un grupo muy corto se une al vecino con el que queda más chico, si no los separa
// una pausa y el resultado sigue entrando en un renglón.
function juntar(grupos,entra) {
  const lista = [...grupos]
  const dura = i=>(lista[i+1]?.[0].inicio??Infinity)-lista[i][0].inicio
  const seguidos = (a,b)=>a && b && b[0].inicio-a.at(-1).fin<PAUSA && a.length+b.length<=PALABRAS+1 &&
    entra([...a,...b].map(p=>p.palabra).join(' '))
  for (let i=0;i<lista.length;i++) {
    const propio = Math.min(dura(i),lista[i].at(-1).fin-lista[i][0].inicio+COLA)
    if (propio>=BREVE) continue
    const [antes,despues] = [i-1,i+1].map(k=>k>=0 ? lista[k] : undefined)
    const con = [seguidos(antes,lista[i]) && {en:i-1,n:antes.length},seguidos(lista[i],despues) && {en:i,n:despues.length}]
      .filter(Boolean).sort((a,b)=>a.n-b.n)[0]
    if (!con) continue
    lista.splice(con.en,2,[...lista[con.en],...lista[con.en+1]])
    i = con.en-1
  }
  return lista
}

// Una palabra que quedó sola va con un grupo vecino, en hasta dos renglones y sin achicarse. No
// se une por encima de una pausa. Entre los dos vecinos gana el que no cierra una frase
// antes de ella y, después, el que deja el texto más corto.
function rescatar(grupos,entra) {
  const lista = [...grupos], texto = g=>g.map(p=>p.palabra).join(' ')
  for (let i=0;i<lista.length;i++) {
    if (separar(texto(lista[i])).length>1) continue
    const [con] = [i-1,i].flatMap(en=>{
      const a = lista[en], b = lista[en+1]
      if (!a || !b || b[0].inicio-a.at(-1).fin>=PAUSA) return []
      const junto = texto([...a,...b])
      if (separar(junto).length>PALABRAS+1 || !entra(junto,RENGLONES)) return []
      return [{en,cierra:/\p{P}$/u.test(texto(a)),largo:junto.length}]
    }).sort((a,b)=>a.cierra-b.cierra || a.largo-b.largo)
    if (!con) continue
    lista.splice(con.en,2,[...lista[con.en],...lista[con.en+1]])
    i = con.en
  }
  return lista
}

// Un grupo queda en pantalla hasta que entra el que sigue. Si viene una pausa, se
// va un rato después de la última palabra: 0,4 s. Entre uno y otro, la pantalla
// queda vacía al menos ese tiempo o nada, así no parpadea.
const COLA = 19200
export const sostener = (bloques,limite)=>bloques.map((b,i)=>{
  const sigue = bloques[i+1]?.inicio??limite
  return {...b,visible:Math.max(b.fin,sigue-b.fin<2*COLA ? sigue : b.fin+COLA)}
})

// Sin configuración: de a dos o tres palabras, con la que se dice resaltada. Va una
// más si así el grupo no termina en una preposición o un artículo. Cada
// grupo que llega son palabras que se muestran juntas porque alguna no llega a un cuadro.
// Con rescate, una palabra que queda sola se une a su vecina; alRescatar avisa si pasó.
const PALABRAS = 3
export function automaticos(juntas,{resaltar=true,entra=()=>true,rescate=true,alRescatar}={}) {
  const entradas = juntas.map(g=>({...g[0],palabra:g.map(p=>p.palabra).join(' '),fin:g.at(-1).fin}))
  const armados = juntar(agrupar(entradas,{palabras:PALABRAS,extra:1,entra}),entra)
  const grupos = rescate ? rescatar(armados,entra) : armados
  if (grupos.length<armados.length) alRescatar?.()
  return grupos.map(g=>{
    const palabras = g.flatMap(partes)
    return {seguida:true,texto:palabras.map(p=>p.palabra).join(' '),inicio:g[0].inicio,fin:g.at(-1).fin,renglones:RENGLONES,maximo:palabras.length,
      enfasis:resaltar ? palabras.map(({inicio,fin},palabra)=>({palabra,inicio,fin})) : []}
  })
}

// Lo que no se subtitula porque ya lo muestra otro texto. fuera trae los números de
// las palabras calladas. Quedan los tramos que sí van, cada uno sin huecos, y las
// muestras en que empieza cada silencio: ahí se va el subtítulo anterior.
export function callar(tomas,fuera) {
  const tramos = [], cortes = []
  let n = 0, corte = false
  for (const dichas of tomas) {
    let tramo
    for (const p of dichas) {
      if (fuera.has(n++)) {
        if (!corte) cortes.push(p.inicio)
        corte = true
        tramo = undefined
        continue
      }
      if (!tramo) tramos.push(tramo=[])
      tramo.push(corte ? {...p,corte} : p)
      corte = false
    }
  }
  return {tramos,cortes}
}

// Los bloques de una escena, en muestras desde su comienzo. dichas son las
// palabras de la toma que entran en la escena. Sin configuración, cada palabra
// es un bloque. Sin enfasis escrito, y con resaltar, se destaca cada palabra
// mientras se dice, si se sabe cuándo.
export function bloquear(escena,dichas,errores,avisos,{resaltar=true,calladas=[],entra=()=>true}={}) {
  const config = escena.subtitulos
  if (!config) return dichas.map(p=>({texto:p.palabra,inicio:p.inicio,fin:p.fin}))
  const {id} = escena
  const marcadas = new Set((config.enfasis??[]).map(v=>clave(separar(v).join(' '))))
  if (marcadas.has("")) errores.push(diagnostico('ENFASIS_INVALIDO',{escena:id}))
  // Lo que se pidió resaltar y no se subtitula no es una palabra mal escrita.
  const halladas = new Set(calladas.flatMap(p=>[p.palabra,...separar(p.palabra)]).map(clave))
  // Las palabras de cada bloque, cada una con sus tiempos si la toma los tiene.
  let bloques
  if (config.bloques) {
    const dichos = dichas.flatMap(partes)
    const frase = dichos.map(p=>p.palabra)
    const textos = config.bloques.map(b=>separar(b.texto.normalize('NFC')))
    const puestas = textos.flat()
    const n = frase.findIndex((p,i)=>p!==puestas[i])
    if (n>=0 || puestas.length!==frase.length) {
      const i = n<0 ? frase.length : n
      errores.push(diagnostico('BLOQUES_NO_COINCIDEN',{escena:id,palabra:i+1,esperada:frase[i],actual:puestas[i]}))
      return []
    }
    let k = 0, fin = 0
    bloques = config.bloques.map((b,i)=>{
      if (b.inicio<fin || b.fin<=b.inicio) errores.push(diagnostico('TIEMPOS_BLOQUE',{escena:id,bloque:i+1}))
      fin = b.fin
      const tramo = dichos.slice(k,k+textos[i].length)
      k += tramo.length
      if (tramo[0].toma!==tramo.at(-1).toma) errores.push(diagnostico('BLOQUE_CRUZA_TOMAS',{escena:id,bloque:i+1}))
      else if (tramo.every(p=>p.entrada===p.palabra) && !tramo.some(p=>p.inicio<b.fin && b.inicio<p.fin))
        avisos.push(aviso('BLOQUE_LEJOS_DE_LA_VOZ',{escena:id,bloque:i+1,toma:tramo[0].toma}))
      return {inicio:b.inicio,fin:b.fin,
        palabras:tramo.map(d=>{
          // De una entrada de varias palabras solo se sabe cuándo se dice si
          // cabe entera en el bloque.
          const sabido = (d.entrada===d.palabra || (d.inicio>=b.inicio && d.fin<=b.fin))
          return sabido ? d : {palabra:d.palabra,entrada:d.entrada}
        })}
    })
  } else bloques = agrupar(dichas,{...config,entra:texto=>entra(texto,config.renglones)}).map(g=>
    ({inicio:g[0].inicio,fin:g.at(-1).fin,palabras:g.flatMap(partes)}))
  const seguir = resaltar && !config.enfasis
  const lista = bloques.map(b=>({
    ...(seguir && {seguida:true}),
    texto:b.palabras.map(p=>p.palabra).join(' '), inicio:b.inicio, fin:b.fin,
    renglones:config.renglones??RENGLONES,
    enfasis:b.palabras.flatMap((p,palabra)=>{
      if (seguir) {
        const inicio = Math.max(p.inicio,b.inicio), fin = Math.min(p.fin,b.fin)
        return inicio<fin ? [{palabra,inicio,fin}] : []
      }
      // Se pide una palabra o una entrada entera: entonces van todas las suyas.
      const pedidas = [p.palabra,p.entrada??p.palabra].map(clave).filter(c=>marcadas.has(c))
      if (!pedidas.length) return []
      for (const c of pedidas) halladas.add(c)
      if (p.inicio===undefined) {
        errores.push(diagnostico('ENFASIS_SIN_TIEMPO',{escena:id,palabra:p.palabra}))
        return []
      }
      const inicio = Math.max(p.inicio,b.inicio), fin = Math.min(p.fin,b.fin)
      if (inicio>=fin) errores.push(diagnostico('ENFASIS_FUERA_DE_BLOQUE',{escena:id,palabra:p.palabra}))
      return [{palabra,inicio,fin}]
    })
  }))
  for (const p of marcadas) if (!halladas.has(p)) errores.push(diagnostico('ENFASIS_NO_ENCONTRADO',{escena:id,palabra:p}))
  return lista
}
