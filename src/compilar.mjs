import { muestras } from './leer.mjs'
import { comprobar } from './tarjeta.mjs'

export const cuadro = muestra => Math.round(muestra/1600)
export function intervalos(largos) {
  let base = 0, inicio = 0
  return largos.map(n=>{
    const fin = cuadro(base+n)
    const tramo = {base,inicio,fin,duracion:fin-inicio}
    base += n
    inicio = fin
    return tramo
  })
}

function resolver(en, lista) {
  if (en.startsWith('fin-')) return muestras-Math.round(Number(en.slice(4))*48000)
  const [,texto,orden,ajuste] = /^@(\p{L}+)(#\d+|\$)?(.*)$/u.exec(en)
  const opciones = lista.filter(p=>p.palabra===texto)
  const p = opciones.at(orden==='$' ? -1 : orden ? Number(orden.slice(1))-1 : 0)
  return p ? p.inicio + Math.round(Number(ajuste)*48000) : NaN
}

export function compilar({escenas,total,palabras,huella,fuente}) {
  const tramos = intervalos(escenas.map(()=>muestras))
  const linea = {versionMotor:'0.1.0',huella,fuente,cuadros:tramos.at(-1).fin,
    escenas:[],eventos:[],marcas:[30,180,330]}
  const errores = []
  escenas.forEach(({id,anim,texto,toma,veredicto},i)=>{
    const tramo = tramos[i]
    const {base,inicio,fin} = tramo
    const instante = local=>cuadro(base+local)
    function validar(campo,desde,hasta) {
      if (!(inicio<=desde && desde<hasta && hasta<=fin))
        errores.push(id+' '+campo+' cuadro '+desde+' EVENTO_FUERA_DE_ESCENA ['+inicio+', '+fin+')')
    }
    const lista = palabras[toma]
    const subtitulos = lista.map(p=>{
      const desde = instante(p.inicio), hasta = instante(p.fin)
      validar('subtitulo '+p.palabra,desde,hasta)
      return {texto:p.palabra,inicio:desde,fin:hasta,muestra:base+p.inicio,largo:p.fin-p.inicio}
    })
    if (veredicto) {
      const {valor,en} = veredicto
      const f = instante(resolver(en,lista))
      if (Number.isNaN(f)) errores.push(id+' veredicto '+en+' cuadro '+inicio+' ANCLA_NO_ENCONTRADA')
      else {
        validar('veredicto '+en,f,fin)
        linea.eventos.push({escena:id,valor,cuadro:f})
      }
    }
    linea.escenas.push({...tramo,id,anim,version:1,texto,toma,subtitulos})
  })
  if (linea.eventos.filter(e=>e.valor!=='?').length!==total) errores.push('Total incorrecto')
  if (errores.length) throw Error(errores.join('\n'))
  comprobar(linea)
  return linea
}
