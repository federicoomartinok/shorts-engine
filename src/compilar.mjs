import { comprobar } from './lienzo.mjs'
import { zonaSegura } from './formatos.mjs'
import { bloquear, separar } from './subtitulos.mjs'
import { porCuadro } from './reloj.mjs'
import { LUFS } from './volumen.mjs'

export function intervalos(largos,paso) {
  let base = 0, inicio = 0
  return largos.map(n=>{
    const fin = Math.round((base+n)/paso)
    const tramo = {base,inicio,fin,duracion:fin-inicio}
    base += n
    inicio = fin
    return tramo
  })
}

// Con ventana manda la ventana. Sin ella, la voz más la pausa declarada. No
// dependen de los fps: solo los cortes se redondean a cuadro. La última escena
// sin ventana se completa hasta un cuadro entero para no cortar el final.
export function largos(escenas,palabras,paso) {
  let base = 0
  return escenas.map((e,i)=>{
    let n = e.ventana ?? palabras[e.toma].at(-1).fin+(e.pausa??0)
    if (e.ventana===undefined && i===escenas.length-1) n = Math.ceil((base+n)/paso)*paso-base
    base += n
    return n
  })
}

function resolver(en, lista, muestras) {
  if (en.startsWith('fin-')) return muestras-Math.round(Number(en.slice(4))*48000)
  const [,texto,orden,ajuste] = /^@(\p{L}+)(#\d+|\$)?(.*)$/u.exec(en)
  const opciones = lista.filter(p=>p.palabra===texto)
  const p = opciones.at(orden==='$' ? -1 : orden ? Number(orden.slice(1))-1 : 0)
  return p ? p.inicio + Math.round(Number(ajuste)*48000) : NaN
}

export function compilar({escenas,total,fps,audio,palabras,salidas,huella,fuente},
  {salida=salidas[0],marcas=[],modulos}={}) {
  const zona = zonaSegura(salida)
  const paso = porCuadro(fps), cuadro = muestra=>Math.round(muestra/paso)
  const duraciones = largos(escenas,palabras,paso)
  const tramos = intervalos(duraciones,paso)
  const cuadros = tramos.at(-1).fin
  const linea = {versionMotor:'0.1.0',huella,fuente,fps,lufs:audio?.lufs??LUFS,salida:salida.id,formato:salida.formato,
    zona,cuadros,escenas:[],eventos:[],marcas:[...marcas]}
  const errores = []
  escenas.forEach((escena,i)=>{
    const {id,anim,rotulo,texto,toma,veredicto,recortarVoz} = escena
    const tramo = tramos[i], muestras = duraciones[i]
    const {base,inicio,fin} = tramo
    const instante = local=>cuadro(base+local)
    function validar(campo,desde,hasta,dentro) {
      if (!(dentro && inicio<=desde && desde<hasta && hasta<=fin))
        errores.push(id+' '+campo+' cuadro '+desde+' EVENTO_FUERA_DE_ESCENA ['+inicio+', '+fin+')')
    }
    // El último corte se redondea y puede quedar antes del fin de la ventana.
    const limite = Math.min(muestras,cuadros*paso-base)
    // Los espacios de más de una transcripción no cuentan.
    const lista = palabras[toma].map(p=>({...p,palabra:separar(p.palabra).join(' ')}))
    const dichas = !recortarVoz ? lista : lista.map(p=>({...p,fin:Math.min(p.fin,limite)}))
      .filter(p=>p.inicio<p.fin && instante(p.inicio)<instante(p.fin))
    if (!dichas.length) errores.push(id+' VOZ_NO_ENTRA en '+muestras+' muestras')
    // La voz va palabra por palabra; los subtítulos, como pida la escena.
    const voz = dichas.map(p=>{
      if (p.fin>limite && p.fin<=muestras) errores.push(id+' '+p.palabra+' VOZ_NO_ENTRA en el último cuadro')
      validar('voz '+p.palabra,instante(p.inicio),instante(p.fin),p.inicio<muestras && p.fin<=muestras)
      return {muestra:base+p.inicio,largo:p.fin-p.inicio}
    })
    const subtitulos = (dichas.length ? bloquear(escena,dichas,errores) : []).map(b=>{
      const desde = instante(b.inicio), hasta = instante(b.fin)
      validar('subtitulo '+b.texto,desde,hasta,b.inicio<muestras && b.fin<=limite)
      const enfasis = b.enfasis?.map(v=>{
        const marca = {palabra:v.palabra,inicio:instante(v.inicio),fin:instante(v.fin)}
        validar('enfasis '+b.texto,marca.inicio,marca.fin,true)
        return marca
      })
      return {texto:b.texto,inicio:desde,fin:hasta,muestra:base+b.inicio,largo:b.fin-b.inicio,
        ...(enfasis && {renglones:b.renglones,enfasis})}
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
