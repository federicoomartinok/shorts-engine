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

// Costo mínimo de cada sufijo en décimas. En empate gana el primer
// bloque más largo y se aplica el mismo criterio al resto.
function repartir(tramo,maximo,grupos) {
  const n=tramo.length
  const signos=tramo.map(p=>/\p{P}$/u.test(p.palabra.trimEnd()))
  const cortes=tramo.map(({palabra},i)=>{
    const letras=palabra.match(/\p{L}/gu)?.length ?? 0
    return i<n-1 && !signos[i] && letras>0 && letras<=3 ? 15 : 0
  })
  const costo=[], siguiente=[]
  costo[n]=0
  for (let i=n-1;i>=0;i--) {
    costo[i]=Infinity
    let interior=0
    for (let j=i;j<n && j<i+maximo;j++) {
      const solo=i===j && n>1 ? 3 : 0
      const total=10+solo+interior+cortes[j]+costo[j+1]
      if (total<=costo[i]) {
        costo[i]=total
        siguiente[i]=j+1
      }
      if (signos[j]) interior=6
    }
  }
  for (let i=0;i<n;i=siguiente[i]) grupos.push(tramo.slice(i,siguiente[i]))
}

export function agrupar(palabras,{palabras:maximo,pausa=PAUSA}) {
  if (maximo===1) return palabras.map(p=>[p])
  const grupos = []
  let inicio=0
  for (let i=1;i<=palabras.length;i++) {
    const p=palabras[i], anterior=palabras[i-1]
    if (p && p.toma===anterior.toma && p.inicio-anterior.fin<pausa) continue
    repartir(palabras.slice(inicio,i),maximo,grupos)
    inicio=i
  }
  return grupos
}

// Los bloques de una escena, en muestras desde su comienzo. dichas son las
// palabras de la toma que entran en la escena. Sin configuración, cada palabra
// es un bloque.
export function bloquear(escena,dichas,errores,avisos) {
  const config = escena.subtitulos
  if (!config) return dichas.map(p=>({texto:p.palabra,inicio:p.inicio,fin:p.fin}))
  const {id} = escena
  const marcadas = new Set((config.enfasis??[]).map(v=>clave(separar(v).join(' '))))
  if (marcadas.has("")) errores.push(diagnostico('ENFASIS_INVALIDO',{escena:id}))
  const halladas = new Set()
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
  } else bloques = agrupar(dichas,config).map(g=>
    ({inicio:g[0].inicio,fin:g.at(-1).fin,palabras:g.flatMap(partes)}))
  const lista = bloques.map(b=>({
    texto:b.palabras.map(p=>p.palabra).join(' '), inicio:b.inicio, fin:b.fin,
    renglones:config.renglones??RENGLONES,
    enfasis:b.palabras.flatMap((p,palabra)=>{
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
