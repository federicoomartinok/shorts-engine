// Qué palabras se muestran juntas y cuándo. No mira el formato: los grupos y sus
// tiempos son los mismos en todos; cada composición solo los parte en renglones.

// Silencio que corta un grupo: 0,4 s. Y los renglones que puede ocupar.
export const PAUSA = 19200
export const RENGLONES = 2

export const separar = texto => texto.split(/[ \t\r\n]+/).filter(Boolean)
const clave = palabra => palabra.toLocaleLowerCase('es').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,'')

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
  const marcadas = new Set((config.enfasis??[]).map(clave))
  const halladas = new Set()
  // Las palabras de cada bloque, cada una con sus tiempos si la toma los tiene.
  let bloques
  if (config.bloques) {
    const frase = separar(escena.frase)
    const textos = config.bloques.map(b=>separar(b.texto))
    const puestas = textos.flat()
    const n = frase.findIndex((p,i)=>p!==puestas[i])
    if (n>=0 || puestas.length!==frase.length) {
      const i = n<0 ? frase.length : n
      errores.push(id+' BLOQUES_NO_COINCIDEN palabra '+(i+1)+': se esperaba "'+(frase[i]??'')+
        '" y dice "'+(puestas[i]??'')+'"')
      return []
    }
    // Con una entrada de la toma por palabra de la frase se sabe cuándo se dice.
    const porPalabra = dichas.length===frase.length && dichas.every((p,i)=>p.palabra===frase[i])
    let k = 0, fin = 0
    bloques = config.bloques.map((b,i)=>{
      if (b.inicio<fin || b.fin<=b.inicio) errores.push(id+' bloque '+(i+1)+' tiempos desordenados')
      fin = b.fin
      return {inicio:b.inicio,fin:b.fin,
        palabras:textos[i].map(texto=>({...(porPalabra ? dichas[k++] : {}),palabra:texto}))}
    })
  } else bloques = agrupar(dichas,config).map(g=>({inicio:g[0].inicio,fin:g.at(-1).fin,palabras:g}))
  const lista = bloques.map(b=>({
    texto:b.palabras.map(p=>p.palabra).join(' '), inicio:b.inicio, fin:b.fin,
    renglones:config.renglones??RENGLONES,
    enfasis:b.palabras.flatMap((p,palabra)=>{
      if (!marcadas.has(clave(p.palabra))) return []
      halladas.add(clave(p.palabra))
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
