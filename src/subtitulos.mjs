// Qué palabras se muestran juntas y cuándo. No mira el formato: los grupos y sus
// tiempos son los mismos en todos; cada composición solo los parte en renglones.

// Silencio que corta un grupo: 0,4 s. Y los renglones que puede ocupar.
export const PAUSA = 19200
export const RENGLONES = 2

export const separar = texto => texto.split(/[ \t\r\n]+/).filter(Boolean)
// Solo se descarta la puntuación de frase en los bordes.
export const clave = palabra => palabra.toLocaleLowerCase('es').normalize('NFC')
  .replace(/^(?:\.{2,}|[\s,;:!?¿¡…"'“”‘’«»()]|\.(?![\p{L}\p{N}]))+|[\s.,;:!?¿¡…"'“”‘’«»()]+$/gu,'')

// Las comillas dejan los sufijos de selección y tiempo fuera de la palabra.
export const ancla = /^@(\p{L}[\p{L}\p{M}]*|'[^'\s]+')(#(?:[1-9]\d*)|\$)?([+-]\d+(?:\.\d+)?)?$/u
export const ayudaAncla = "Usá @cierto o comillas simples para signos y números, como @'C++'#2+0.3"

// Las palabras de una entrada de la toma, que puede traer varias.
const partes = p => separar(p.palabra).map(palabra=>({...p,palabra,entrada:p.palabra}))

// Corta al llegar al máximo de palabras o después de una pausa.
export function agrupar(palabras,{palabras:maximo,pausa=PAUSA}) {
  const grupos = []
  for (const p of palabras) {
    const g = grupos.at(-1)
    if (g && g.length<maximo && p.inicio-g.at(-1).fin<pausa) g.push(p)
    else grupos.push([p])
  }
  return grupos
}

// Los bloques de una escena, en muestras desde su comienzo. dichas son las
// palabras de la toma que entran en la escena. Sin configuración, cada palabra
// es un bloque.
export function bloquear(escena,dichas,errores) {
  const config = escena.subtitulos
  if (!config) return dichas.map(p=>({texto:p.palabra,inicio:p.inicio,fin:p.fin}))
  const {id} = escena
  const marcadas = new Set((config.enfasis??[]).map(v=>clave(separar(v).join(' '))))
  if (marcadas.has("")) errores.push(id+" ENFASIS_INVALIDO solo puntuación")
  const halladas = new Set()
  // Las palabras de cada bloque, cada una con sus tiempos si la toma los tiene.
  let bloques
  if (config.bloques) {
    const frase = separar(escena.frase.normalize('NFC'))
    const textos = config.bloques.map(b=>separar(b.texto.normalize('NFC')))
    const puestas = textos.flat()
    const n = frase.findIndex((p,i)=>p!==puestas[i])
    if (n>=0 || puestas.length!==frase.length) {
      const i = n<0 ? frase.length : n
      errores.push(id+' BLOQUES_NO_COINCIDEN palabra '+(i+1)+': se esperaba "'+(frase[i]??'')+
        '" y dice "'+(puestas[i]??'')+'"')
      return []
    }
    const dichos = dichas.flatMap(partes)
    const alineados = dichos.length===frase.length && dichos.every((p,i)=>p.palabra===frase[i])
    let k = 0, fin = 0
    bloques = config.bloques.map((b,i)=>{
      if (b.inicio<fin || b.fin<=b.inicio) errores.push(id+' bloque '+(i+1)+' tiempos desordenados')
      fin = b.fin
      return {inicio:b.inicio,fin:b.fin,
        palabras:textos[i].map(palabra=>{
          const d = alineados ? dichos[k++] : undefined
          // De una entrada de varias palabras solo se sabe cuándo se dice si
          // cabe entera en el bloque.
          const sabido = d && (d.entrada===d.palabra || (d.inicio>=b.inicio && d.fin<=b.fin))
          return sabido ? d : {palabra,entrada:d?.entrada}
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
        errores.push(id+' '+p.palabra+' ENFASIS_SIN_TIEMPO')
        return []
      }
      const inicio = Math.max(p.inicio,b.inicio), fin = Math.min(p.fin,b.fin)
      if (inicio>=fin) errores.push(id+' '+p.palabra+' ENFASIS_FUERA_DE_BLOQUE')
      return [{palabra,inicio,fin}]
    })
  }))
  for (const p of marcadas) if (!halladas.has(p)) errores.push(id+' '+p+' ENFASIS_NO_ENCONTRADO')
  return lista
}
