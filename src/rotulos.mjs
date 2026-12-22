import { caja, cajas, conBorde, VISIBLE } from './texto.mjs'
import { estiloDe, FORMATOS } from './formatos.mjs'
import { cambios } from './capas.mjs'
import { diagnostico } from './errores.mjs'

// Tamaño de partida de cada texto, en píxeles. Si no entra, se achica.
const MEDIDAS = {
  vertical:{titulo:172,subtitulo:112,marcador:48,etiqueta:56,valor:330,detalle:76,sello:84,centro:0.52},
  horizontal:{titulo:150,subtitulo:100,marcador:40,etiqueta:46,valor:260,detalle:60,sello:64}
}
const AIRE = 28
// Entre el bloque del módulo y los subtítulos, para que se lean como dos cosas.
const SEPARACION = 52
// Grosor del contorno, como parte del tamaño de la letra.
const CONTORNO = 0.075
const grosor = size=>Math.min(16,Math.max(3,Math.round(size*CONTORNO)))

// Entrada de un texto: sube unos píxeles y frena, sin pasarse.
export const SUBIDA = 24
const ENTRADA = {titulo:0.3,subtitulo:0.14,golpe:0.2}
// El golpe crece desde esta parte del tamaño: nunca pasa el lugar que ocupa quieto.
const GOLPE = 0.7
export function entrada(e,fps,desde,segundos=ENTRADA.titulo,subida=SUBIDA) {
  return Array.from({length:e.duracion},(_,i)=>{
    const t=Math.min(1,Math.max(0,(e.inicio+i-desde)/(fps*segundos)))
    return Math.round(subida*(1-t)**3)
  })
}

function golpe(e,fps,desde) {
  return Array.from({length:e.duracion},(_,i)=>{
    const t=Math.min(1,Math.max(0,(e.inicio+i-desde)/(fps*ENTRADA.golpe)))
    return 1-(1-GOLPE)*(1-t)**3
  })
}

const unir = cajas=>({a:Math.min(...cajas.map(r=>r.a)),b:Math.max(...cajas.map(r=>r.b)),
  c:Math.min(...cajas.map(r=>r.c)),d:Math.max(...cajas.map(r=>r.d))})

// Lo que ocupa un texto con su contorno, desde que entra hasta que queda quieto.
export function tinta(t,e,rec) {
  return unir([t.desde,t.hasta-1].flatMap(f=>cajas(t,f,e,rec.medir,t.borde)))
}

function mezclar(uno,otro,parte) {
  const canal=(c,i)=>parseInt(c.slice(1+2*i,3+2*i),16)
  return '#'+[0,1,2].map(i=>Math.round(canal(uno,i)*parte+canal(otro,i)*(1-parte)).toString(16).padStart(2,'0')).join('')
}

// Lo común a todos los módulos: cómo es un texto, el crédito abajo de todo, el
// marcador arriba, el sello y los subtítulos.
export function marco(p,zona,rec) {
  const {linea,escena:e,fps,parametros:{fuente}}=p
  const {formato}=linea, vertical=formato==='vertical', piso=FORMATOS[formato].minimo
  const {colores,escala,lugar:lugarSubtitulos,entrada:modo='golpe',captions}=estiloDe(linea)
  const medida={...MEDIDAS[formato]}
  for (const k of ['titulo','subtitulo']) medida[k]=Math.round(medida[k]*escala)
  const x=Math.round((zona.x0+zona.x1)/2), ancho=2*Math.min(x-zona.x0,zona.x1-x)
  const mayusculas=t=>t.toLocaleUpperCase(linea.idioma??'es')

  // Un texto con su tamaño y sus renglones. Falta ubicarlo: la línea de base del
  // primero queda en 0.
  function texto(id,contenido,{nominal,minimo=piso,maximo=2,interlineado=1.06,color=colores.texto,
    desde=e.inicio,hasta=e.fin,cx=x,w=ancho,dy,destacado,partirSiempre}={}) {
    const medir={ancho:w-2*grosor(nominal),piso:minimo,maximo,interlineado,partirSiempre}
    const {size,renglones,pasos}=(destacado && enPartes(contenido,destacado,{...medir,nominal})) ??
      rec.ajustar(contenido,{...medir,nominal})
    let y=0
    return {id,desde,hasta,size,maximo,familia:rec.familia,color,borde:grosor(size),contorno:colores.contorno,
      destacado:colores.resaltado,...(dy && {dy}),
      renglones:renglones.map((texto,i)=>({texto,x:cx,y:y+=pasos[i-1]??0}))}
  }
  // La parte destacada va en renglones propios, si entra.
  function enPartes(contenido,destacado,{nominal,piso,maximo,interlineado,...medir}) {
    const palabras=contenido.split(/\s+/).filter(Boolean), {desde,hasta}=destacado
    const partes=[palabras.slice(0,desde),palabras.slice(desde,hasta),palabras.slice(hasta)]
      .filter(q=>q.length).map(q=>q.join(' '))
    for (let size=nominal;size>=piso;size-=2) {
      const lista=partes.map(q=>rec.ajustar(q,{...medir,nominal:size,piso:size,maximo,interlineado}).renglones).flat()
      if (lista.length>maximo || lista.some(r=>rec.anchoDe(r,size)>medir.ancho)) continue
      return {size,renglones:lista,pasos:rec.interlinear(lista,size,interlineado)}
    }
  }
  // Pinta las palabras de una parte del texto con el color de resaltado.
  function resaltar(t,ventanas) {
    let antes=0
    for (const r of t.renglones) {
      const n=r.texto.split(' ').length, propias=[]
      for (const v of ventanas) if (v.palabra>=antes && v.palabra<antes+n) propias[v.palabra-antes]={desde:v.desde,hasta:v.hasta}
      antes+=n
      if (propias.length) r.tramos=rec.tramos(r.texto,r.x,t.size,propias)
    }
    return t
  }
  function mover(t,dy) {
    for (const r of t.renglones) r.y+=dy
    if (t.rect) t.rect={...t.rect,c:t.rect.c+dy,d:t.rect.d+dy}
    if (t.golpe) t.golpe={...t.golpe,y:t.golpe.y+dy}
  }
  // El alto de un texto quieto, con su contorno.
  function alto(t) {
    const cajas=t.renglones.map(r=>conBorde(caja(rec.medir(r.texto,t.size),r.x,r.y),t.borde))
    return {c:Math.floor(Math.min(...cajas.map(r=>r.c))),d:Math.ceil(Math.max(...cajas.map(r=>r.d)))}
  }
  // La entrada de lo principal, el título o el número: un golpe, o la suave de los
  // demás si el estilo lo apaga. Los textos de una cuenta entran como uno solo.
  function entrar(textos,desde) {
    if (modo!=='golpe') return textos
    const cs=textos.map(alto), escalas=golpe(e,fps,desde)
    const punto={x,y:(Math.min(...cs.map(r=>r.c))+Math.max(...cs.map(r=>r.d)))/2}
    for (const t of textos) { delete t.dy; t.golpe={...punto,escalas} }
    return textos
  }
  // Filas apiladas con su separación. Los textos de una fila comparten la altura.
  function apilar(filas) {
    let c=0
    const lista=filas.map(({textos,antes=0,relleno=0})=>{
      const altos=textos.map(alto), arriba=Math.min(...altos.map(r=>r.c))-relleno, abajo=Math.max(...altos.map(r=>r.d))+relleno
      c+=antes
      for (const t of textos) {
        if (t.placa) t.rect={a:t.renglones[0].x-t.ancho/2,b:t.renglones[0].x+t.ancho/2,c:arriba,d:abajo}
        mover(t,c-arriba)
      }
      c+=abajo-arriba
      return textos
    }).flat()
    return {textos:lista,alto:c}
  }

  const {marcador,sello}=cambios(linea,e)
  const marcas=marcador.map((m,i)=>{
    const t=texto('marcador-'+i,m.texto,{nominal:medida.marcador,maximo:1,...m})
    const {c}=alto(t)
    mover(t,zona.y0-c)
    if (!vertical) for (const r of t.renglones) r.x=zona.x1-Math.ceil(rec.anchoDe(r.texto,t.size)/2)-t.borde
    return t
  })
  // Prototipo: el título chico, igual en todas las escenas.
  if (linea.header) {
    const t=texto('header',mayusculas(linea.header),{nominal:60,maximo:1})
    mover(t,zona.y0-alto(t).c)
    marcas.push(t)
  }
  const inicio=Math.max(zona.y0,...marcas.map(t=>alto(t).d+AIRE))

  const credito=[]
  // El renglón del crédito se reserva siempre: los subtítulos no saltan entre
  // una escena con fuente y otra sin ella.
  const {credito:chico}=FORMATOS[formato]
  let fin=zona.y1-Math.ceil(chico*1.3)
  if (fuente!==undefined) {
    const t=texto('fuente',fuente,{nominal:chico,minimo:Math.min(piso,chico),color:mezclar(colores.texto,colores.contorno,0.83)})
    mover(t,zona.y1-alto(t).d)
    fin=Math.min(fin,alto(t).c)
    credito.push(t)
  }
  fin-=AIRE

  const altoSubtitulos=Math.ceil(medida.subtitulo*2.2)
  const centros={arriba:0.3,centro:0.52,abajo:0.68}
  const base=lugarSubtitulos??(vertical?'centro':'abajo')
  const limites=(c,h)=>Math.max(inicio,Math.min(fin-h,c))
  const ideal=h=>limites(!vertical && base==='abajo' ? fin-h :
    !vertical && base==='arriba' ? inicio : Math.round(FORMATOS[formato].alto*centros[base]-h/2),h)
  const cajon={c:ideal(altoSubtitulos),d:ideal(altoSubtitulos)+altoSubtitulos}

  const sellos=[]
  if (sello) {
    const t=texto('sello',sello.texto,{nominal:medida.sello,maximo:1,color:colores.contorno,...sello})
    delete t.borde
    const {c,d}=alto(t), h=d-c+56
    const arriba=vertical ? limites(cajon.d+AIRE,h) : cajon.c-AIRE-h
    mover(t,arriba+28-c)
    const medio=Math.ceil(rec.anchoDe(t.renglones[0].texto,t.size)/2)+44
    t.rect={a:x-medio,b:x+medio,c:arriba,d:arriba+h}
    t.placa=colores.resaltado
    sellos.push(t)
  }
  const limite=Math.min(cajon.c,...sellos.map(t=>t.rect.c))-AIRE

  // Los subtítulos, todos centrados en la misma línea, con la altura de la letra y
  // no la de cada palabra. El borde de arriba del más alto queda en 0.
  function subtitulos() {
    const textos=e.subtitulos.map((s,i)=>{
      const t=texto('subtitulo-'+i,s.texto,{nominal:captions?.size??medida.subtitulo,maximo:captions ? 1 : s.renglones??2,partirSiempre:true,
        desde:s.inicio,hasta:s.fin,dy:entrada(e,fps,s.inicio,ENTRADA.subtitulo,16)})
      const equis=rec.medir('x',t.size).actualBoundingBoxAscent
      mover(t,-Math.round((t.renglones[0].y-equis+t.renglones.at(-1).y)/2))
      return resaltar(t,(s.enfasis??[]).map(v=>({palabra:v.palabra,desde:v.inicio,hasta:v.fin})))
    })
    if (!textos.length) return {textos,alto:0}
    if (captions) {
      for (const t of textos) mover(t,Math.round(captions.y*FORMATOS[formato].alto))
      return {textos,alto:0,fijo:unir(textos.map(t=>tinta(t,e,rec)))}
    }
    const {c,d}=unir(textos.map(t=>tinta(t,e,rec)))
    for (const t of textos) mover(t,-c)
    return {textos,alto:d-c}
  }

  const correr=(textos,dy)=>textos.map(t=>{
    const copia={...t,renglones:t.renglones.map(r=>({...r}))}
    mover(copia,dy)
    return copia
  })
  const cajaDe=t=>t.rect??tinta(t,e,rec)
  const choca=(p,q)=>p.a<q.b && p.b>q.a && p.c<q.d && p.d>q.c

  // Todo junto: el bloque del módulo donde lo pide lugar y los subtítulos en lo que
  // queda libre. Sin lugar escrito, el bloque también se corre para no tapar la
  // región protegida. Si nada alcanza, queda el primer intento y el chequeo avisa.
  function cerrar(filas=[],lugar) {
    const bloque=apilar(filas), abajo=subtitulos()
    const lugares={arriba:vertical && !captions ? limites(inicio+Math.round(0.05*(limite-inicio)),bloque.alto) : inicio,
      medio:Math.round((inicio+limite-bloque.alto)/2),
      centro:Math.round((zona.y0+zona.y1-bloque.alto)/2),abajo:(captions ? fin : limite)-bloque.alto}
    const armar=(b,s)=>[...marcas,...correr(bloque.textos,b),...correr(abajo.textos,s),...sellos,...credito]
    // Todo el lugar por el que pasa la región en cada plano, con sus cuadros. Un
    // movimiento va siempre para el mismo lado: alcanza con las puntas.
    const regiones=textos=>!p.region ? [] : (p.recorridos??[{desde:e.inicio,hasta:e.fin}]).flatMap(({desde,hasta})=>{
      const pasos=[desde,Math.floor((desde+hasta-1)/2),hasta-1].map(f=>p.region(f,textos)).filter(Boolean)
      return pasos.length ? [{...unir(pasos),desde,hasta}] : []
    })
    const tapa=(t,r)=>t.desde<r.hasta && t.hasta>r.desde && choca(cajaDe(t),r)
    const bordes=(r,h)=>[Math.ceil(r.d+SEPARACION),Math.floor(r.c-SEPARACION-h)]
    const quiere=ideal(abajo.alto)
    // Sin foto, el bloque, los subtítulos y el sello van juntos al medio.
    function centrar() {
      if (!vertical || lugarSubtitulos) return armar(lugares.medio,quiere)
      const juntos=[...correr(bloque.textos,limite-SEPARACION+AIRE-bloque.alto),...correr(abajo.textos,quiere),...sellos]
      const {c,d}=unir(juntos.map(cajaDe)), dy=Math.round((inicio+fin-c-d)/2)
      return [...marcas,...correr(juntos,dy),...credito]
    }
    // Los lugares libres para los subtítulos, del más cercano al que les toca.
    function libres(b,extra) {
      if (abajo.fijo) {
        const cerca=(p,q)=>choca({...p,c:p.c-SEPARACION,d:p.d+SEPARACION},q)
        const juntos=correr(bloque.textos,b).some(t=>abajo.textos.some(s=>t.desde<s.hasta && t.hasta>s.desde && cerca(cajaDe(t),cajaDe(s))))
        return juntos ? [] : [0]
      }
      const ocupado=[...correr(bloque.textos,b),...sellos].map(cajaDe)
      const libre=c=>c>=inicio && c+abajo.alto<=fin && !ocupado.some(r=>c<r.d+SEPARACION && c+abajo.alto>r.c-SEPARACION)
      return [quiere,...[...ocupado,...extra].flatMap(r=>bordes(r,abajo.alto))].filter(libre)
        .sort((p,q)=>Math.abs(p-quiere)-Math.abs(q-quiere))
    }
    if (lugar==='conjunto') return centrar()
    const primero=lugares[lugar??'arriba'], base=armar(primero,captions ? 0 : libres(primero,[])[0]??quiere)
    const region=regiones(base)
    if (!region.length) return base
    // El bloque solo se acomoda por las regiones que se ven a la vez que él.
    const suyas=region.filter(r=>bloque.textos.some(t=>t.desde<r.hasta && t.hasta>r.desde))
    const bloques=lugar!==undefined || !bloque.alto ? [primero] :
      [primero,...suyas.flatMap(r=>bordes(r,bloque.alto)),lugares.centro,lugares.abajo]
        .filter(c=>c>=inicio && c+bloque.alto<=fin)
    for (const b of bloques) for (const s of abajo.alto || abajo.fijo ? libres(b,region) : [0]) {
      const textos=armar(b,s), protegidas=regiones(textos)
      if (!textos.some(t=>protegidas.some(r=>tapa(t,r)))) return textos
    }
    return base
  }
  return {x,ancho,piso,vertical,medida,colores,texto,entrar,resaltar,mayusculas,cerrar}
}

// El lugar que ocupa una parte del texto, en palabras. Sin ella, nada.
export function parte(contenido,trozo) {
  if (trozo===undefined) return
  const palabras=t=>t.split(/\s+/).filter(Boolean), todas=palabras(contenido), busca=palabras(trozo)
  const desde=!busca.length ? -1 : todas.findIndex((_,i)=>busca.every((q,k)=>todas[i+k]===q))
  return desde<0 ? undefined : {desde,hasta:desde+busca.length}
}

// El título grande, en mayúsculas, con una parte destacada si se pide.
export function titular(m,id,contenido,trozo,tiempos) {
  const texto=m.mayusculas(contenido), destacado=parte(texto,trozo && m.mayusculas(trozo))
  const t=m.texto(id,texto,{nominal:m.medida.titulo,maximo:3,interlineado:1,destacado,...tiempos})
  m.entrar([t],t.desde)
  if (!destacado) return t
  return m.resaltar(t,Array.from({length:destacado.hasta-destacado.desde},(_,i)=>
    ({palabra:destacado.desde+i,desde:t.desde,hasta:t.hasta})))
}

export function componer(p,zona,rec) {
  const {escena:e,fps,parametros:{titulo,destacado,lugar,titleEnd:hasta=e.fin,titleSize}}=p
  const m=marco(p,zona,rec)
  return m.cerrar(titulo ? [{textos:[titular(m,'titulo',titulo,destacado,{dy:entrada(e,fps,e.inicio),hasta,...(titleSize && {nominal:titleSize})})]}] : [],lugar)
}

componer.campos={titulo:'titulo',fuente:'fuente',subtitulos:true}

const texto={type:'string',pattern:VISIBLE}
// El título de un módulo puede llevar una parte destacada, escrita igual que en él.
export const conDestacado=(campo,m)=>Object.freeze({...m,
  esquema:{...m.esquema,properties:{...m.esquema.properties,destacado:texto}},
  ajuste(l,e,...resto) {
    const {destacado,[campo]:contenido=''}=e.parametros
    const mal=destacado!==undefined && !parte(contenido,destacado)
    return [...m.ajuste?.(l,e,...resto)??[],...(mal ? [diagnostico('DESTACADO_NO_ENCONTRADO',
      {salida:l.salida,escena:e.id,campo:'parametros.destacado',trozo:destacado,en:campo})] : [])]
  }})

// El crédito es opcional en los módulos de foto.
// placa era la caja detrás del texto, que ya no existe.
export function conCredito(m) {
  const {placa,...properties}=m.esquema.properties
  return Object.freeze({...m,esquema:{...m.esquema,properties:{...properties,fuente:texto}}})
}
