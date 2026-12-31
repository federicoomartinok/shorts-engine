import { aviso, error, diagnostico, conjunto } from './errores.mjs'
import { readFileSync } from 'node:fs'
import { comprobar } from './lienzo.mjs'
import { zonaSegura } from './formatos.mjs'
import { automaticos, bloquear, callar, sostener, separar, clave, ancla } from './subtitulos.mjs'
import { porCuadro } from './reloj.mjs'
import { LUFS } from './volumen.mjs'
import { MODULOS } from './modulos.mjs'
import { alturaSubtitulos, medidor } from './rotulos.mjs'
import { recursos } from './texto.mjs'
import { ubicarBandas } from './banda.mjs'
import { describir } from './composicion.mjs'
import { convertir, revisarParametros, capasSinDibujo } from './registro.mjs'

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

// Los pares de tiempos de un objeto que tienen que estar en orden, y si pueden
// coincidir.
const ORDEN = [['desde','hasta',false],['hasta','sale',true],['en','sale',false],['desde','sale',false]]

// Los parámetros con cada ancla convertida en su cuadro. El guion no se toca.
function resolverParametros(parametros,esquema,{fps,id,lista,muestras,limite,inicio,fin,instante,errores}) {
  const enMuestras = new Map()
  function marcado(en,ruta) {
    const muestra = resolver(en,lista,muestras,limite,id,ruta)
    const f = instante(muestra)
    if (Number.isNaN(f)) {
      errores.push(diagnostico('ANCLA_NO_ENCONTRADA',{escena:id,campo:ruta,ancla:en}))
      return f
    }
    enMuestras.set(ruta,{muestra,f})
    // hasta y sale pueden ser el final; lo demás es un instante de la escena.
    // El límite se comprueba en muestras y en cuadros.
    const final = /\/(?:hasta|sale)$/.test(ruta)
    const dentro = final ? muestra<=muestras && f<=fin : muestra<muestras && f<fin
    if (!(muestra>=0 && f>=inicio && dentro)) errores.push(diagnostico('EVENTO_FUERA_DE_ESCENA',{escena:id,campo:ruta,fps,cuadro:f,inicio,fin,final}))
    return f
  }
  function ordenar(objeto,marcados,ruta) {
    // Sin sale, se va al terminar la escena.
    if (marcados.includes('sale') && objeto.sale===undefined) {
      objeto.sale = fin
      enMuestras.set(ruta+'/sale',{muestra:muestras,f:fin})
    }
    for (const [antes,despues,juntos] of ORDEN) {
      const a = enMuestras.get(ruta+'/'+antes), b = enMuestras.get(ruta+'/'+despues)
      if (!a || !b) continue
      const bien = juntos ? a.muestra<=b.muestra && a.f<=b.f : a.muestra<b.muestra && a.f<b.f
      if (!bien) errores.push(diagnostico('TIEMPOS_DESORDENADOS',{escena:id,campo:ruta+'/'+antes,despues:ruta+'/'+despues,juntos,fps,cuadro:a.f,hasta:b.f}))
    }
  }
  return convertir(esquema,parametros,'parametros',marcado,ordenar)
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

// Una palabra que no llega a un cuadro se resalta junto a la que sigue y, si es la
// última, junto a la anterior.
function conCuadro(marcas) {
  const llega = m=>m.inicio<m.fin
  return marcas.flatMap((m,i)=>{
    const con = llega(m) ? m : marcas.slice(i).find(llega)??marcas.slice(0,i).findLast(llega)
    return con ? [{...con,palabra:m.palabra}] : []
  })
}

// La muestra de un ancla, desde el comienzo de la escena. donde encabeza los
// errores.
function resolver(en, lista, muestras, limite, id, campo='veredicto.en') {
  const donde=campo==='veredicto.en'?id:id+' '+campo
  if (typeof en==='number') return Math.round(en*48000)
  if (en==='fin' || en.startsWith('fin-')) return muestras-Math.round(Number(en.slice(4))*48000)
  const coincidencia = ancla.exec(en)
  if (!coincidencia) throw error('ANCLA_INVALIDA',{donde,escena:id,campo,ancla:en})
  const [,toma,nombre,orden,ajuste='0'] = coincidencia
  // En un ancla, el apóstrofo recto y el tipográfico son el mismo.
  const comparable = palabra=>clave(palabra).replaceAll('’',"'")
  const texto = comparable(nombre.startsWith("'") ? nombre.slice(1,-1) : nombre)
  if (!texto) throw error('ANCLA_INVALIDA',{donde,escena:id,campo,ancla:en,puntuacion:true})
  const opciones = lista.filter(p=>(!toma || p.toma===toma) && comparable(p.palabra)===texto)
  const p = opciones.at(orden==='$' ? -1 : orden ? Number(orden.slice(1))-1 : 0)
  if (p && p.inicio>=limite) throw error('ANCLA_RECORTADA',{donde,escena:id,campo,ancla:en})
  return p ? p.inicio + Math.round(Number(ajuste)*48000) : NaN
}

export const VERSION=JSON.parse(readFileSync(new URL('../package.json',import.meta.url))).version

// Un subtítulo de dos renglones, el que rescata una palabra suelta, ocupa más y puede
// chocar con otro texto o con la imagen. Entonces esa escena vuelve a la palabra suelta. Si
// el error no nombra una escena con rescate, vuelven todas: un guion que pasa sin
// rescates nunca se rechaza por ellos, y el error que se ve es el de siempre.
export async function compilar(datos,opciones={}) {
  const sinRescate = new Set()
  for (;;) {
    const rescatadas = new Set()
    let armada
    try { armada = await armar(datos,opciones,sinRescate,rescatadas) }
    catch(e) {
      if (!rescatadas.size || opciones.signal?.aborted) throw e
      const suyas = (e.errores??[]).map(d=>d.escena).filter(id=>rescatadas.has(id))
      for (const id of suyas.length ? suyas : rescatadas) sinRescate.add(id)
      continue
    }
    for (const a of armada.avisos) await opciones.alAvisar?.(a)
    return armada.linea
  }
}

async function armar({escenas,total,fps,idioma,estilo,audio,palabras,salidas,huella,fuente,imagenes,musica,clips},
  {salida=salidas[0],marcas=[],modulos=MODULOS,signal},sinRescate,rescatadas) {
  const zona = zonaSegura(salida)
  const paso = porCuadro(fps), cuadro = muestra=>Math.round(muestra/paso)
  const duraciones = largos(escenas,palabras,paso)
  const tramos = intervalos(duraciones,paso)
  const cuadros = tramos.at(-1).fin
  const linea = {versionMotor:VERSION,huella,fuente,fps,lufs:audio?.lufs??LUFS,salida:salida.id,formato:salida.formato,
    zona,cuadros,escenas:[],eventos:[],avisos:[],marcas:[...marcas]}
  if (idioma) linea.idioma=idioma
  if (estilo) linea.estilo=estilo
  if (imagenes) linea.imagenes=imagenes
  if (musica) linea.musica=musica
  if (clips) linea.clips=clips
  const errores = [], avisos=[], deEscena=new Map()
  // Un grupo que no entra en sus renglones se corta en menos palabras, no se achica.
  let medir
  const entra = (texto,renglones=1)=>(medir??=medidor(linea,zona,recursos(fuente)))(texto,renglones)
  escenas.forEach((escena,i)=>{
    const {id,anim,veredicto,recortarVoz} = escena, avisados = avisos.length
    const modulo = Object.hasOwn(modulos,anim) ? modulos[anim] : undefined
    if (!modulo) throw error('COMPOSICION_FALTA',{salida:salida.id,escena:id,modulo:anim,formato:salida.formato})
    // Otra vez acá: el registro puede no ser el que validó el guion.
    const mal = [...revisarParametros(id,modulo,escena.parametros),...capasSinDibujo(escena,modulo)]
    if (mal.length) throw conjunto(mal)
    const tramo = tramos[i], muestras = duraciones[i]
    const {base,inicio,fin} = tramo
    const instante = local=>cuadro(base+local)
    function validar(campo,desde,hasta,dentro,valor) {
      if (!(dentro && inicio<=desde && desde<hasta && hasta<=fin))
        errores.push(diagnostico('EVENTO_FUERA_DE_ESCENA',{escena:id,campo,valor,fps,cuadro:desde,inicio,fin}))
    }
    // El último corte se redondea y puede quedar antes del fin de la ventana.
    const limite = Math.min(muestras,cuadros*paso-base)
    const lista = [], voz = [], porToma = []
    const duracionVoz=()=>escena.voz.reduce((n,v)=>n+palabras[v.toma].at(-1).fin+(v.pausa??0),0)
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
          errores.push(diagnostico('PALABRA_SIN_CUADRO',{escena:id,toma,palabra:p.palabra}))
          continue
        }
        if (!recortarVoz && p.fin>limite && p.fin<=muestras)
          errores.push(diagnostico('VOZ_NO_ENTRA',{escena:id,toma,voz:duracionVoz(),limite,palabra:p.palabra}))
        if (!recortarVoz && p.fin>muestras) errores.push(diagnostico('EVENTO_FUERA_DE_ESCENA',{escena:id,toma,palabra:p.palabra,inicio,fin,fps}))
        dichas.push(recortarVoz ? {...p,fin:Math.min(p.fin,limite)} : p)
      }
      if (!dichas.length) errores.push(diagnostico('VOZ_NO_ENTRA',{escena:id,toma,voz:duracionVoz(),limite,muestras}))
      else {
        porToma.push(dichas)
        voz.push({toma,muestra:base+comienzo,largo:dichas.at(-1).fin-comienzo,
          palabras:dichas.map(p=>({muestra:base+p.inicio,largo:p.fin-p.inicio}))})
      }
      comienzo = completas.at(-1).fin+pausa
    }
    const deParametros = []
    const parametros = resolverParametros(escena.parametros,modulo.esquema,{fps,id,lista,muestras,
      limite:recortarVoz ? limite : Infinity,inicio,fin,instante,errores:deParametros})
    // El módulo dice cuándo se va lo suyo y qué palabras ya muestra. Con los tiempos
    // escritos a mano en bloques no se calla nada.
    const escritos = escena.subtitulos?.bloques, todas = porToma.flat()
    const guia = !deParametros.length && modulo.guiar?.({parametros,palabras:todas,bloques:escritos,estilo,limite,instante,inicio,fps,idioma}) || {}
    avisos.push(...(guia.avisos??[]).map(([codigo,d])=>aviso(codigo,{salida:salida.id,escena:id,...d})))
    deParametros.push(...(guia.errores??[]).map(([codigo,d])=>diagnostico(codigo,{escena:id,...d})))
    const fuera = new Set(escritos ? [] : guia.callar), {tramos:sueltos,cortes} = callar(porToma,fuera)
    // Sin quien los dibuje no hay subtítulos automáticos; la voz queda igual.
    const bloques = !modulo.dibujaCapas ? [] :
      escena.subtitulos ? bloquear(escena,sueltos.flat(),errores,avisos,{resaltar:estilo?.resaltar,calladas:todas.filter((_,i)=>fuera.has(i)),entra}) :
      sueltos.flatMap(dichas=>automaticos(agrupar(dichas,instante),{resaltar:estilo?.resaltar,entra,
        rescate:!sinRescate.has(id),alRescatar:()=>rescatadas.add(id)}))
    // Los tiempos escritos a mano en bloques se respetan.
    const mostrados = escritos ? bloques : sostener(bloques,limite)
      .map(b=>({...b,visible:Math.min(b.visible,...cortes.filter(c=>c>=b.fin))}))
    const subtitulos = mostrados.map(b=>{
      const desde = instante(b.inicio), hasta = instante(b.visible??b.fin)
      // Cuenta lo que se dice, no el rato de más que queda en pantalla.
      if (desde===instante(b.fin)) errores.push(diagnostico('PALABRA_SIN_CUADRO',{escena:id,palabra:b.texto,fps,cuadro:desde}))
      else validar('subtitulos',desde,hasta,b.inicio<muestras && b.fin<=limite,b.texto)
      const marcas = b.enfasis?.map(v=>({palabra:v.palabra,inicio:instante(v.inicio),fin:instante(v.fin)}))
      const enfasis = b.seguida ? conCuadro(marcas) : marcas?.map(marca=>{
        validar('subtitulos/enfasis',marca.inicio,marca.fin,true,b.texto)
        return marca
      })
      return {texto:b.texto,inicio:desde,fin:hasta,muestra:base+b.inicio,largo:b.fin-b.inicio,
        ...(enfasis && {renglones:b.renglones,...(b.maximo>b.renglones && {maximo:b.maximo}),enfasis})}
    })
    if (veredicto) {
      const {valor,en} = veredicto
      const muestra = resolver(en,lista,muestras,recortarVoz ? limite : Infinity,id)
      const f = instante(muestra)
      if (Number.isNaN(f)) errores.push(diagnostico('ANCLA_NO_ENCONTRADA',{escena:id,campo:'veredicto.en',ancla:en,fps,cuadro:inicio}))
      else {
        // El límite se comprueba en muestras: el redondeo puede meterla adentro.
        validar('veredicto/en',f,fin,muestra>=0 && muestra<muestras,en)
        linea.eventos.push({escena:id,valor,cuadro:f})
      }
    }
    errores.push(...deParametros)
    for (const a of avisos.slice(avisados)) deEscena.set(a,id)
    const armada={...tramo,muestras,id,anim,version:modulo.version,parametros,voz,subtitulos,
      ...(guia.tiempos && {tiempos:guia.tiempos}),...(modulo.mueve?.(parametros,salida.formato) && {movimiento:true})}
    // Para el chequeo, sin guardarlo en la línea: esta escena calla palabras que ya se ven.
    if (fuera.size) Object.defineProperty(armada,'calla',{value:true})
    linea.escenas.push(armada)
  })
  const veredictos=linea.eventos.filter(e=>e.valor!=='?').length
  if (veredictos!==total) errores.push(diagnostico('TOTAL_INCORRECTO',{campo:'total',total,veredictos}))
  if (errores.length) throw conjunto(errores)
  const {centro,minimo,maximo,fuera} = alturaSubtitulos(linea,zona,recursos(fuente))
  if (fuera) throw error('LUGAR_FUERA',{salida:salida.id,campo:'estilo.lugar',lugar:estilo.lugar,minimo,maximo})
  linea.centroSubtitulos = centro
  ubicarBandas(linea,modulos,recursos(fuente))
  const {disposiciones,fondos}=await comprobar(linea,modulos,signal,escenas)
  linea.avisos=avisos.map(a=>a.mensaje)
  // La composición se deduce de la línea: no se guarda con ella ni cambia su huella.
  Object.defineProperty(linea,'composicion',{value:describir(linea,modulos,recursos(fuente),disposiciones,fondos,
    avisos.map(a=>({codigo:a.codigo,escena:deEscena.get(a),mensaje:a.mensaje,ingles:a.ingles})))})
  return {linea,avisos}
}
