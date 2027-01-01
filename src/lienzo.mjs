import { conjunto, deAjuste, diagnostico, error, errorTexto } from './errores.mjs'
import { createCanvas } from '@napi-rs/canvas'
import { FORMATOS, LUGARES, MARCA, colores } from './formatos.mjs'
import { recursos, cajas, visible } from './texto.mjs'
import { espiar, comparar, comprobarVisibles } from './espia.mjs'
import { MODULOS } from './modulos.mjs'
import { imagenDe } from './imagenes.mjs'
import { ajuste as ajusteFondo, crear as crearFondo, tramos } from './fondo.mjs'
import { revisarBandas, ubicarBandas } from './banda.mjs'
import { RENGLONES_DE_MAS, bajoSubtitulos } from './rotulos.mjs'

// La menor velocidad de movimiento que admite el guion.
const LENTA=1
// Los parámetros con todos sus movimientos a esa velocidad, también por formato y por plano.
const frenar=p=>Array.isArray(p) ? p.map(frenar) : p===null || typeof p!=='object' ? p :
  Object.fromEntries(Object.entries(p).map(([k,v])=>[k,k==='movimiento' ? {...v,velocidad:LENTA} : frenar(v)]))

// Los planos del fondo de una escena, si el módulo declara alguno, y los lugares
// libres de texto donde puede ir una región protegida.
function fondoDe(l,e,modulo,textos,rec) {
  const planos=modulo.fondo?.(e.parametros,l.formato)
  if (!planos?.length) return
  return {planos,franjas:()=>modulo.franjas?.(textos,l.zona,e,rec)??[{c:l.zona.y0,d:l.zona.y1}]}
}

function disponer(l,e,rec,modulos) {
  const componer = modulos[e.anim]?.componer[l.formato]
  if (!componer) throw error('COMPOSICION_FALTA',{salida:l.salida,escena:e.id,modulo:e.anim,formato:l.formato})
  // Dónde queda la región protegida con esos textos, para que la esquiven.
  const modulo = modulos[e.anim], planos = modulo.fondo?.(e.parametros,l.formato)
  let region = modulo.region && ((f,textos)=>modulo.region(f,textos,{linea:l,escena:e,rec})), recorridos
  if (!region && planos?.length) {
    const {lista,ordenados} = tramos(planos,e)
    if (ordenados && lista.some(p=>p.proteger)) {
      recorridos = lista.map(({desde,hasta})=>({desde,hasta}))
      region = (f,textos)=>crearFondo(l,e,planos,fondoDe(l,e,modulo,textos,rec).franjas).region(f)
    }
  }
  // Un módulo que no elige letra usa la del video.
  return componer({parametros:e.parametros,escena:e,fps:l.fps,linea:l,region,recorridos},l.zona,rec)
    .map(t=>({...t,familia:t.familia??rec.familia}))
}

const pisa = (p,q)=>p.a<q.b && p.b>q.a && p.c<q.d && p.d>q.c

// Cada texto, con su fondo, tiene que quedar en la zona segura en todos los
// cuadros en que se ve, sin pisar a otro ni a sus propios renglones y sin bajar
// del tamaño mínimo.
export async function comprobar(l,modulos=MODULOS,signal,originales) {
  const rec = recursos(l.fuente)
  const {minimo,credito} = FORMATOS[l.formato], {x0,y0,x1,y1} = l.zona
  const lienzo = dibujante(l,modulos)
  const ajeno = (ctx,texto)=>{ throw error('TEXTO_POR_OTRO_CAMINO',{salida:l.salida,texto}) }
  // Primero que todas las escenas tengan composición.
  const disposiciones = espiar(ajeno,()=>l.escenas.map(e=>disponer(l,e,rec,modulos)))
  const declarados = []
  const errores=[], fondos=[]
  l.escenas.forEach((e,i)=>{
    let r=revisarEscena(e,i,disposiciones[i])
    if (!r.errores.length && bajoSubtitulos(l,r.textos)) r=conMasRenglones(e,i,r)
    else r.errores=conRemedios(e,i,r.errores)
    disposiciones[i]=r.textos
    Object.assign(declarados,r.declarados)
    errores.push(...r.errores)
    fondos.push(r.franjas)
  })
  if (errores.length) throw conjunto(errores)
  try {
    await comparar(l,lienzo,declarados)
    await comprobarVisibles(l,lienzo,disposiciones,signal)
  } finally { await lienzo.cerrar() }
  return {disposiciones,fondos}

  // Todo lo que se revisa de la disposición de una escena.
  function revisarEscena(e,i,textos) {
    const modulo=modulos[e.anim]
    const {campos}=modulo.componer[l.formato]
    const errores=[...modulo.ajuste?.(l,e,textos,rec)??[]], declarados=[]
    const fondo=fondoDe(l,e,modulo,textos,rec)
    const ordenado=fondo && tramos(fondo.planos,e).ordenados
    if (fondo) errores.push(...ajusteFondo(l,e,fondo.planos,fondo.franjas))
    if (ordenado) errores.push(...revisarBandas(l,e,fondo,textos,rec))
    try {
      validar(e,textos,declarados)
    } catch(err) {
      if (err.codigo==='SOLAPE') throw acortar(modulos,campos,err,l,e,textos,originales?.[i],rec,validar)
      if (!deAjuste(err)) throw err
      // Solo en caso de error, aislar cada texto para que un bloque demasiado
      // grande no oculte los siguientes con solapes secundarios.
      for (const t of textos) {
        try { validar(e,[t],undefined,Math.max(e.inicio,t.desde),Math.min(e.fin,t.hasta)) }
        catch(fallo) {
          if (!deAjuste(fallo)) throw fallo
          const [{codigo,cuadro,lineas,maximo,size,minimo}]=fallo.errores
          const pista=campos && orientar(modulos,campos,t.id,l,e,originales?.[i],rec,validar)
          errores.push(pista ? errorTexto(l,e,t.id,cuadro,codigo,
            {lineas,maximo,size,minimo,...pista}).errores[0] : fallo.errores[0])
        }
      }
    }
    if (modulo.region) errores.push(...revisarRegion(modulo.region,e,textos))
    else if (ordenado) errores.push(...revisarRegion(crearFondo(l,e,fondo.planos,fondo.franjas).region,e,textos))
    return {textos,errores,declarados,franjas:fondo?.franjas}
  }

  // La foto y el bloque se vuelven a ubicar: dependen de cuánto ocupa el texto.
  function reubicar(e) {
    delete e.bandas
    delete e.bloque
    delete e.caidas
    ubicarBandas({...l,escenas:[e]},modulos,rec)
  }
  // La escena entera otra vez, desde dónde va cada cosa. Sin resultado si no pasa.
  function probar(e,i) {
    reubicar(e)
    try {
      const r=revisarEscena(e,i,espiar(ajeno,()=>disponer(l,e,rec,modulos)))
      if (!r.errores.length) return r
    } catch(err) {
      if (err.codigo!=='SOLAPE' && !deAjuste(err)) throw err
    }
  }

  // Más renglones solo para una escena que ya pasa en tres, y solo si sigue pasando: así
  // ningún guion deja de armarse, ni se acepta uno que antes no. Tampoco si con ellos una
  // foto cae debajo de los subtítulos y en tres no caía.
  function conMasRenglones(e,i,actual) {
    const letra=r=>r.textos.find(t=>t.id==='titulo').size
    const antes=e.caidas
    for (const n of RENGLONES_DE_MAS) {
      e.renglonesTitulo=n
      const r=probar(e,i)
      if (r && letra(r)>letra(actual) && !e.caidas?.some((cae,k)=>cae && !antes?.[k])) return r
    }
    delete e.renglonesTitulo
    reubicar(e)
    return actual
  }

  // Un título que tapa la región: se prueba cada lugar y un título más corto, y el error
  // nombra solo lo que pasa.
  function conRemedios(e,i,errores) {
    const tapa=errores.find(x=>x.codigo==='REGION_TAPADA' && ['titulo','pregunta'].includes(x.id))
    if (!tapa) return errores
    const campo=tapa.id, {lugar,...sinLugar}=e.parametros
    const pasa=parametros=>{
      const copia={...e,parametros}
      return !!probar(copia,i)
    }
    const lugares=[...LUGARES,undefined].filter(q=>q!==lugar && pasa({...sinLugar,...(q && {lugar:q})}))
    // Un título que calla subtítulos no se prueba más corto: volverían, y acá no están.
    const palabras=e.calla ? [] : e.parametros[campo].split(/\s+/).filter(Boolean)
    let letras
    for (let n=palabras.length-1;n>0 && letras===undefined;n--) {
      const corto=palabras.slice(0,n).join(' ')
      if (pasa({...e.parametros,[campo]:corto})) letras=[...corto].length
    }
    // Una región que se mueve se prueba además con la menor velocidad, si la de ahora es mayor.
    const rapida=tapa.movimiento && modulos[e.anim].fondo(e.parametros,l.formato)
      .some(p=>p.movimiento && (p.movimiento.velocidad??2)>LENTA)
    const remedios={lugares:lugares.map(q=>q??null),letras,velocidad:rapida && pasa(frenar(e.parametros)) ? LENTA : undefined}
    return errores.map(x=>x!==tapa ? x : errorTexto(l,e,x.id,x.cuadro,x.codigo,{movimiento:x.movimiento,remedios}).errores[0])
  }

  // La región que el módulo protege, cuadro por cuadro: entera en la zona segura
  // y sin textos ni placas encima. Cada problema sale una vez, en su primer cuadro.
  function revisarRegion(region,e,textos) {
    const problemas=new Map()
    for (let f=e.inicio;f<e.fin;f++) {
      const r=region(f,textos,{linea:l,escena:e,rec})
      if (!r) continue
      if (!problemas.has(r.imagen) && (r.a<x0 || r.b>x1 || r.c<y0 || r.d>y1)) {
        const largo=(a,b,desde,hasta)=>Math.max(0,Math.min(b,hasta)-Math.max(a,desde))/(b-a)
        problemas.set(r.imagen,diagnostico('REGION_FUERA',{salida:l.salida,escena:e.id,imagen:r.imagen,
          cuadro:f,fps:l.fps,formato:l.formato,modo:r.modo,movimiento:r.movimiento,
          porcentaje:Math.min(99,Math.floor(100*largo(r.a,r.b,x0,x1)*largo(r.c,r.d,y0,y1)))}))
      }
      for (const t of textos) {
        if (problemas.has(t) || !visible(t,f)) continue
        const propias=cajas(t,f,e,rec.medir,t.borde)
        if (t.rect) propias.push(t.rect)
        if (propias.some(p=>pisa(p,r))) problemas.set(t,errorTexto(l,e,t.id,f,'REGION_TAPADA',{movimiento:r.movimiento}).errores[0])
      }
    }
    return problemas.values()
  }

  function validar(e,textos,declarados,desde=e.inicio,hasta=e.fin) {
    const ids = textos.map(t=>t.id)
    const mal = ids.findIndex((id,n)=>!id || ids.indexOf(id)!==n)
    if (mal>=0) throw error('ID_DE_TEXTO',{salida:l.salida,escena:e.id,id:ids[mal]})
    const vistos = new Set()
    for (let f=desde;f<hasta;f++) {
      const puestas = []
      // De quién es cada caja, para decir con qué choca.
      const duenos = []
      if (declarados) declarados[f] = []
      for (const t of textos) {
        if (!visible(t,f)) continue
        const fallo = (...args)=>{ throw errorTexto(l,e,t.id,f,...args) }
        if (!vistos.has(t)) {
          vistos.add(t)
          // Solo el crédito tiene su propio mínimo.
          const piso = t.id==='fuente' ? Math.min(minimo,credito) : minimo
          if (!(t.size>=piso)) fallo('TEXTO_CHICO',{size:t.size,minimo:piso})
          if (!t.renglones.every(r=>rec.glifo(r.texto))) fallo('GLIFO_FALTA',
            {faltan:[...new Set(t.renglones.map(r=>r.texto).join(''))].filter(c=>!rec.glifo(c))})
          if (t.renglones.length>t.maximo)
            fallo('BLOQUE_NO_ENTRA',{lineas:t.renglones.length,maximo:t.maximo})
        }
        const letras = cajas(t,f,e,rec.medir)
        const propias = t.borde ? cajas(t,f,e,rec.medir,t.borde) : letras
        const declarar = (lista,trazo)=>declarados?.[f].push(...lista.map(caja=>({id:t.id,texto:caja.texto,trazo,caja})))
        declarar(letras,false)
        if (t.borde) declarar(propias,true)
        // Los contornos de un texto se tocan entre sí y van debajo de sus letras. Para
        // los demás textos y la zona cuentan enteros.
        if (letras.some((p,k)=>letras.slice(0,k).some(q=>pisa(p,q)))) fallo('SOLAPE')
        // El fondo va debajo de sus renglones: se suma después de compararlos.
        const enteras = t.rect ? [...propias,t.rect] : propias
        for (const p of enteras) {
          if (p.a<x0 || p.b>x1 || p.c<y0 || p.d>y1) fallo('TEXTO_DESBORDA')
          const otra = puestas.findIndex(r=>pisa(p,r))
          if (otra>=0) fallo('SOLAPE',{con:duenos[otra]})
        }
        puestas.push(...enteras)
        duenos.push(...enteras.map(()=>t.id))
      }
    }
  }
}

// De los dos textos encimados, el que haya que recortar menos. Sin ninguno que
// salga del guion, alcance y deje al menos cinco letras, el error queda general.
function acortar(modulos,campos,err,l,e,textos,original,rec,validar) {
  const [{id,con,cuadro}] = err.errores
  if (!campos || !con) return err
  const opciones = [[id,con],[con,id]].map(([uno,otro])=>{
    const pista=orientar(modulos,campos,uno,l,e,original,rec,validar,otro)
    // Un subtítulo sale de lo que se dice: solo se puede cambiar su bloque escrito
    // o la cantidad de palabras por grupo.
    const cambiable=!uno.startsWith('subtitulo-') || pista?.bajar || pista?.partible
    return cambiable && pista?.entran>=5 && pista.entran<pista.letras && {id:uno,con:otro,pista}
  }).filter(Boolean).sort((a,b)=>b.pista.entran/b.pista.letras-a.pista.entran/a.pista.letras)
  if (!opciones.length) return err
  const [{id:uno,con:otro,pista}] = opciones
  return errorTexto(l,e,uno,cuadro,'SOLAPE',{con:otro,...pista})
}

// Probar prefijos con la misma fuente, cortes, rebote, sello y marcador, y con
// el texto contra el que choca.
function orientar(modulos,campos,id,l,e,original,rec,validar,otro) {
  const clave=campos[id]
  const i=Number(/^subtitulo-(\d+)$/.exec(id)?.[1])
  const sub=campos.subtitulos ? e.subtitulos[i] : undefined
  if (!clave && !sub) return
  const letras=[...(sub?.texto??e.parametros[clave])]
  const campo=clave?'parametros.'+clave:original?.subtitulos?.bloques
    ? 'subtitulos.bloques['+i+'].texto':'subtitulos'
  function entra(n) {
    const texto=letras.slice(0,n).join('').trimEnd()
    if (!texto) return true
    // El otro texto puede ser un subtítulo: entonces se quedan los que hay.
    const escena=clave ? {...e,parametros:{...e.parametros,[clave]:texto},
      subtitulos:otro?.startsWith('subtitulo-') ? e.subtitulos : []}
      : {...e,subtitulos:[{...sub,texto}]}
    const textos=disponer(l,escena,rec,modulos).filter(t=>
      t.id===(clave?id:'subtitulo-0') || t.id===otro || t.id==='sello' || t.id.startsWith('marcador-'))
    try { validar(escena,textos,undefined,sub?.inicio,sub?.fin); return true }
    catch(err) {
      if (deAjuste(err) || err.codigo==='SOLAPE') return false
      throw err
    }
  }
  let a=0,b=letras.length
  while (a+1<b) {
    const n=Math.floor((a+b)/2)
    if (entra(n)) a=n
    else b=n
  }
  const entran=[...letras.slice(0,a).join('').trimEnd()].length
  const larga=entran<[...letras.join('').match(/^\s*\S+/)[0]].length
  const bajar=!!sub && original?.subtitulos?.palabras>1 && !larga
  // Partir un bloque sirve si trae más de una palabra y la primera entra.
  const partible=!!sub && !!original?.subtitulos?.bloques && !larga && /\S\s+\S/.test(sub.texto)
  return {campo,letras:letras.length,entran,larga,bajar,partible}
}

export function dibujante(l,modulos=MODULOS) {
  const rec = recursos(l.fuente)
  const {ancho,alto} = FORMATOS[l.formato], marca = FORMATOS[l.formato].marca(l.zona)
  const canvas = createCanvas(ancho,alto), ctx = canvas.getContext('2d')
  let actual, disposicion, imagen, cache, preparada, fondo, profundidad=0
  // Las dimensiones previas a decode() pueden ignorar la orientación EXIF.
  // Esperar fuera del espía, incluso al volver a muestrear el último cuadro.
  // Con f, además deja listo ese cuadro del fondo: un clip se lee hasta ahí.
  // With onward, a clip is read up to f however far it is: the caller only goes forwards.
  async function preparar(e,f=e.inicio,onward) {
    if (preparada!==e) {
      await fondo?.cerrar()
      cache={}
      imagen=fondo=preparada=undefined
      const modulo=modulos[e.anim], declarado=fondoDe(l,e,modulo,disponer(l,e,rec,modulos),rec)
      if (declarado) fondo=crearFondo(l,e,declarado.planos,declarado.franjas)
      else imagen=await imagenDe(l,modulo,e)
      preparada=e
    }
    await fondo?.preparar(f,onward)
  }
  const save = ctx.save.bind(ctx), restore = ctx.restore.bind(ctx)
  ctx.save = ()=>{ profundidad++; save() }
  ctx.restore = ()=>{
    if (!profundidad) throw error('RESTORE_SIN_SAVE',{salida:l.salida,escena:actual.id})
    profundidad--
    restore()
  }
  function dibujar(f) {
    ctx.reset()
    const e = l.escenas.find(s=>s.inicio<=f && f<s.fin)
    if (actual!==e) {
      disposicion = disponer(l,e,rec,modulos)
      actual = e
    }
    ctx.fillStyle = colores.fondo
    ctx.fillRect(0,0,ancho,alto)
    if (preparada===e) fondo?.dibujar(ctx,f)
    ctx.fillStyle = colores.tinta
    modulos[e.anim].dibujar(ctx,f,disposicion,{escena:e,linea:l,rec,imagen,cache})
    if (l.marcas.includes(f)) {
      ctx.resetTransform()
      ctx.fillStyle=colores.tinta
      ctx.fillRect(marca.x,marca.y,MARCA,MARCA)
    }
    if (profundidad) throw error('SAVE_SIN_RESTORE',{salida:l.salida,escena:actual.id})
    if (f===e.fin-1) disposicion = actual = undefined
    return canvas
  }
  return {dibujar,ctx,preparar,cerrar:async()=>{ await fondo?.cerrar() }}
}
