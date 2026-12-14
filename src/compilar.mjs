import { comprobar } from './lienzo.mjs'
import { zonaSegura } from './formatos.mjs'
import { bloquear, separar, clave, ancla, ayudaAncla } from './subtitulos.mjs'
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
    let n = e.ventana ?? e.voz.reduce((s,v)=>s+palabras[v.toma].at(-1).fin+(v.pausa??0),0)
    if (e.ventana===undefined && i===escenas.length-1) n = Math.ceil((base+n)/paso)*paso-base
    base += n
    return n
  })
}

// Una palabra que no llega a un cuadro se muestra junto a la que sigue y, si es
// la última, junto a la anterior. El criterio son sus cuadros, no su duración.
export function agrupar(palabras,instante) {
  const grupos = []
  let espera = []
  for (const p of palabras) {
    espera.push(p)
    if (instante(p.inicio)<instante(p.fin)) { grupos.push(espera); espera = [] }
  }
  if (espera.length && grupos.length) grupos.at(-1).push(...espera)
  else if (espera.length) grupos.push(espera)
  return grupos
}

function resolver(en, lista, muestras, limite, id) {
  if (en.startsWith('fin-')) return muestras-Math.round(Number(en.slice(4))*48000)
  const coincidencia = ancla.exec(en)
  if (!coincidencia) throw Error(en+' ANCLA_INVALIDA '+ayudaAncla)
  const [,toma,nombre,orden,ajuste='0'] = coincidencia
  const texto = clave(nombre.startsWith("'") ? nombre.slice(1,-1) : nombre)
  if (!texto) throw Error(en+' ANCLA_INVALIDA solo puntuación')
  const opciones = lista.filter(p=>(!toma || p.toma===toma) && clave(p.palabra)===texto)
  const p = opciones.at(orden==='$' ? -1 : orden ? Number(orden.slice(1))-1 : 0)
  if (p && p.inicio>=limite) throw Error(id+' '+en+' ANCLA_RECORTADA')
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
    zona,cuadros,escenas:[],eventos:[],avisos:[],marcas:[...marcas]}
  const errores = []
  escenas.forEach((escena,i)=>{
    const {id,anim,rotulo,texto,veredicto,recortarVoz} = escena
    const tramo = tramos[i], muestras = duraciones[i]
    const {base,inicio,fin} = tramo
    const instante = local=>cuadro(base+local)
    function validar(campo,desde,hasta,dentro) {
      if (!(dentro && inicio<=desde && desde<hasta && hasta<=fin))
        errores.push(id+' '+campo+' cuadro '+desde+' EVENTO_FUERA_DE_ESCENA ['+inicio+', '+fin+')')
    }
    // El último corte se redondea y puede quedar antes del fin de la ventana.
    const limite = Math.min(muestras,cuadros*paso-base)
    const lista = [], voz = [], porToma = []
    let comienzo = 0
    for (const {toma,pausa=0} of escena.voz) {
      const completas = palabras[toma].map(p=>({
        toma,palabra:separar(p.palabra).join(' ').normalize('NFC'),
        inicio:comienzo+p.inicio,fin:comienzo+p.fin
      }))
      const dichas = []
      for (const p of completas) {
        lista.push(p)
        if (recortarVoz && p.inicio>=muestras) continue
        if (recortarVoz && p.inicio>=limite) {
          errores.push(id+' '+p.palabra+' PALABRA_SIN_CUADRO después del último cuadro')
          continue
        }
        if (!recortarVoz && p.fin>limite && p.fin<=muestras)
          errores.push(id+' '+p.palabra+' VOZ_NO_ENTRA en el último cuadro')
        if (!recortarVoz && p.fin>muestras) errores.push(id+' voz '+p.palabra+' EVENTO_FUERA_DE_ESCENA')
        dichas.push(recortarVoz ? {...p,fin:Math.min(p.fin,limite)} : p)
      }
      if (!dichas.length) errores.push(id+' '+toma+' VOZ_NO_ENTRA en '+muestras+' muestras')
      else {
        porToma.push(dichas)
        voz.push({toma,muestra:base+comienzo,largo:dichas.at(-1).fin-comienzo,
          palabras:dichas.map(p=>({muestra:base+p.inicio,largo:p.fin-p.inicio}))})
      }
      comienzo = completas.at(-1).fin+pausa
    }
    const bloques = escena.subtitulos ? bloquear(escena,porToma.flat(),errores,linea.avisos) :
      porToma.flatMap(grupo=>agrupar(grupo,instante)).map(g=>({
        texto:g.map(p=>p.palabra).join(' '),inicio:g[0].inicio,fin:g.at(-1).fin
      }))
    const subtitulos = bloques.map(b=>{
      const desde = instante(b.inicio), hasta = instante(b.fin)
      if (desde===hasta) errores.push(id+' '+b.texto+' PALABRA_SIN_CUADRO cuadro '+desde)
      else validar('subtitulo '+b.texto,desde,hasta,b.inicio<muestras && b.fin<=limite)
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
      const muestra = resolver(en,lista,muestras,recortarVoz ? limite : Infinity,id)
      const f = instante(muestra)
      if (Number.isNaN(f)) errores.push(id+' veredicto '+en+' cuadro '+inicio+' ANCLA_NO_ENCONTRADA '+ayudaAncla)
      else {
        // El límite se comprueba en muestras: el redondeo puede meterla adentro.
        validar('veredicto '+en,f,fin,muestra>=0 && muestra<muestras)
        linea.eventos.push({escena:id,valor,cuadro:f})
      }
    }
    linea.escenas.push({...tramo,muestras,id,anim,version:1,rotulo,texto,voz,subtitulos})
  })
  if (linea.eventos.filter(e=>e.valor!=='?').length!==total) errores.push('Total incorrecto')
  if (errores.length) throw Error(errores.join('\n'))
  comprobar(linea,modulos)
  for (const aviso of linea.avisos) console.warn(aviso)
  return linea
}
