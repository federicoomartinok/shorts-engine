import { comprobar } from './lienzo.mjs'
import { zonaSegura } from './formatos.mjs'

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

// Con ventana manda la ventana. Sin ella, la voz más la pausa declarada,
// completada hasta un cuadro entero para no cortar el final de la toma.
export const largo = (escena,palabras) =>
  escena.ventana ?? Math.ceil((palabras.at(-1).fin+(escena.pausa??0))/1600)*1600

function resolver(en, lista, muestras) {
  if (en.startsWith('fin-')) return muestras-Math.round(Number(en.slice(4))*48000)
  const [,texto,orden,ajuste] = /^@(\p{L}+)(#\d+|\$)?(.*)$/u.exec(en)
  const opciones = lista.filter(p=>p.palabra===texto)
  const p = opciones.at(orden==='$' ? -1 : orden ? Number(orden.slice(1))-1 : 0)
  return p ? p.inicio + Math.round(Number(ajuste)*48000) : NaN
}

export function compilar({escenas,total,fps,palabras,salidas,huella,fuente},
  {salida=salidas[0],marcas=[],modulos}={}) {
  const zona = zonaSegura(salida)
  const largos = escenas.map(e=>largo(e,palabras[e.toma]))
  const tramos = intervalos(largos)
  const cuadros = tramos.at(-1).fin
  const linea = {versionMotor:'0.1.0',huella,fuente,fps,salida:salida.id,formato:salida.formato,
    zona,cuadros,escenas:[],eventos:[],marcas:[...marcas]}
  const errores = []
  escenas.forEach(({id,anim,rotulo,texto,toma,veredicto,recortarVoz},i)=>{
    const tramo = tramos[i], muestras = largos[i]
    const {base,inicio,fin} = tramo
    const instante = local=>cuadro(base+local)
    function validar(campo,desde,hasta,dentro) {
      if (!(dentro && inicio<=desde && desde<hasta && hasta<=fin))
        errores.push(id+' '+campo+' cuadro '+desde+' EVENTO_FUERA_DE_ESCENA ['+inicio+', '+fin+')')
    }
    // El último corte se redondea y puede quedar antes del fin de la ventana.
    const limite = Math.min(muestras,cuadros*1600-base)
    const lista = palabras[toma]
    const dichas = !recortarVoz ? lista : lista.map(p=>({...p,fin:Math.min(p.fin,limite)}))
      .filter(p=>p.inicio<p.fin && instante(p.inicio)<instante(p.fin))
    if (!dichas.length) errores.push(id+' VOZ_NO_ENTRA en '+muestras+' muestras')
    // La voz va palabra por palabra, aparte de lo que se muestra.
    const voz = dichas.map(p=>({muestra:base+p.inicio,largo:p.fin-p.inicio}))
    const subtitulos = dichas.map(p=>{
      if (p.fin>limite && p.fin<=muestras) errores.push(id+' '+p.palabra+' VOZ_NO_ENTRA en el último cuadro')
      const desde = instante(p.inicio), hasta = instante(p.fin)
      validar('subtitulo '+p.palabra,desde,hasta,p.inicio<muestras && p.fin<=muestras)
      return {texto:p.palabra,inicio:desde,fin:hasta,muestra:base+p.inicio,largo:p.fin-p.inicio}
    })
    if (veredicto) {
      const {valor,en} = veredicto
      const muestra = resolver(en,lista,muestras)
      const f = instante(muestra)
      if (Number.isNaN(f)) errores.push(id+' veredicto '+en+' cuadro '+inicio+' ANCLA_NO_ENCONTRADA')
      else {
        // El límite se comprueba en muestras: el redondeo puede meterla adentro.
        validar('veredicto '+en,f,fin,muestra>=0 && muestra<muestras)
        linea.eventos.push({escena:id,valor,cuadro:f})
      }
    }
    linea.escenas.push({...tramo,muestras,id,anim,version:1,rotulo,texto,toma,voz,subtitulos})
  })
  if (linea.eventos.filter(e=>e.valor!=='?').length!==total) errores.push('Total incorrecto')
  if (errores.length) throw Error(errores.join('\n'))
  comprobar(linea,modulos)
  return linea
}
