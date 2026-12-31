import { caja, cajas, conBorde, VISIBLE } from './texto.mjs'
import { contraste, CONTRASTE, ejeDe, estiloDe, FORMATOS } from './formatos.mjs'
import { cambios } from './capas.mjs'
import { diagnostico } from './errores.mjs'

// Tamaño de partida de cada texto, en píxeles. Si no entra, se achica.
const MEDIDAS = {
  vertical:{titulo:172,portada:104,subtitulo:88,marcador:48,etiqueta:56,valor:330,detalle:76,sello:84},
  horizontal:{titulo:150,portada:92,subtitulo:80,marcador:40,etiqueta:46,valor:260,detalle:60,sello:64}
}
// La altura del centro de los subtítulos, en porcentaje del alto. Es una sola en todo
// el video. Las palabras y la de fábrica se corren lo justo para quedar en la zona.
const CENTROS = {
  vertical:{fabrica:62,arriba:30,centro:52,abajo:68},
  horizontal:{fabrica:78,arriba:0,centro:52,abajo:100}
}
// Lo más que se achica cada uno. Los que no están llegan al mínimo del formato.
const MINIMOS = {vertical:{subtitulo:48,palabra:60},horizontal:{subtitulo:44,palabra:60,etiqueta:36}}
const AIRE = 28
// Entre el bloque del módulo y los subtítulos, para que se lean como dos cosas.
const SEPARACION = 52
// Entre el bloque del módulo y la región protegida, si hay lugar.
const HOLGURA = 96
// Grosor del contorno, como parte del tamaño de la letra.
const CONTORNO = 0.075
// Cuánto del color del texto lleva el crédito: apagado, para que no se note, pero que
// se lea en un teléfono si uno lo busca. El contorno es el de los demás. Con colores
// propios lleva lo justo para no bajar del contraste mínimo, que el del texto cumple.
const CREDITO = 0.83
// Una palabra de una o dos letras, con sus signos: sola en un renglón de un título queda
// colgada. Para juntarla con otra, la letra baja hasta esta parte del tamaño.
const CORTA = /^[^\p{L}\p{N}]*\p{L}{1,2}[^\p{L}\p{N}]*$/u
const JUNTAR = 0.8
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

export function colorCredito({texto,contorno}) {
  let color = texto
  for (let n=100*CREDITO;n<100;n++) if (contraste(color=mezclar(texto,contorno,n/100),contorno)>=CONTRASTE) return color
  return texto
}

// Cómo se arma y se mueve un texto en una escena, y los que no dependen del módulo:
// el marcador arriba, el crédito abajo de todo y los subtítulos, con el centro en 0.
function letras(linea,e,zona,rec) {
  const {formato,fps}=linea, vertical=formato==='vertical', piso=FORMATOS[formato].minimo
  const {colores,escala}=estiloDe(linea)
  const medida={...MEDIDAS[formato]}, minimos={etiqueta:piso,...MINIMOS[formato]}
  for (const k of ['titulo','portada','subtitulo']) medida[k]=Math.round(medida[k]*escala)
  // Lo que no entra en ese ancho se achica o se parte, pero no se corre.
  const {x,ancho}=ejeDe(formato,zona)

  // Un texto con su tamaño y sus renglones. Falta ubicarlo: la línea de base del
  // primero queda en 0.
  function texto(id,contenido,{nominal,minimo=piso,maximo=2,interlineado=1.06,alto=Infinity,color=colores.texto,
    desde=e.inicio,hasta=e.fin,cx=x,w=ancho,dy,destacado,partirSiempre,juntar}={}) {
    // De alto, los renglones llevan además el contorno, un acento y un descendente.
    const medir={ancho:w-2*grosor(nominal),alto:alto-2*grosor(nominal)-Math.round(nominal*0.12),
      piso:minimo,maximo,interlineado,partirSiempre}
    const acabar=partido=>juntar ? sinSueltas(contenido,partido,destacado,medir) : partido
    const normal=acabar(rec.ajustar(contenido,{...medir,nominal}))
    // Lo destacado va en renglones propios solo si la letra no queda mucho más chica.
    const suelto=destacado && enPartes(contenido,destacado,{...medir,nominal}), aparte=suelto && acabar(suelto)
    const {size,renglones,pasos}=aparte && aparte.size>=normal.size*JUNTAR ? aparte : normal
    let y=0
    return {id,desde,hasta,size,maximo,familia:rec.familia,color,borde:grosor(size),contorno:colores.contorno,
      destacado:colores.resaltado,...(dy && {dy}),
      renglones:renglones.map((texto,i)=>({texto,x:cx,y:y+=pasos[i-1]??0}))}
  }
  // La disposición con la parte destacada en renglones propios, si entra.
  function enPartes(contenido,destacado,{nominal,piso,maximo,interlineado,alto,...medir}) {
    const palabras=contenido.split(/\s+/).filter(Boolean), {desde,hasta}=destacado
    const partes=[palabras.slice(0,desde),palabras.slice(desde,hasta),palabras.slice(hasta)]
      .filter(q=>q.length).map(q=>q.join(' '))
    for (let size=nominal;size>=piso;size-=2) {
      const lista=partes.map(q=>rec.ajustar(q,{...medir,nominal:size,piso:size,maximo,interlineado}).renglones).flat()
      if (lista.length>maximo || (lista.length*size*interlineado>alto && size>piso) || lista.some(r=>rec.anchoDe(r,size)>medir.ancho)) continue
      return {size,renglones:lista,pasos:rec.interlinear(lista,size,interlineado)}
    }
  }
  // Los mismos renglones o menos, sin una palabra corta sola si se puede evitar: con otro
  // reparto o con la letra un poco más chica. Parte lo destacado solo si no hay otra.
  function sinSueltas(contenido,partido,destacado,{ancho,alto,piso,interlineado}) {
    const palabras=contenido.split(/\s+/).filter(Boolean)
    const sueltas=lista=>lista.filter(r=>CORTA.test(r)).length
    const antes=sueltas(partido.renglones)
    if (!antes || palabras.length<2) return partido
    const ocupa=(size,pasos)=>pasos.reduce((suma,paso)=>suma+paso,size*interlineado)
    const tope=Math.max(alto,ocupa(partido.size,partido.pasos))
    // En cuántos renglones queda lo destacado.
    const partes=lista=>{
      let i=0
      return lista.filter(r=>{ const desde=i; i+=r.split(' ').length; return destacado && desde<destacado.hasta && i>destacado.desde }).length
    }
    for (const cortes of [partes(partido.renglones),Infinity]) for (let size=partido.size;size>=Math.max(piso,partido.size*JUNTAR);size-=2) {
      const repartos=(i,quedan)=>{
        if (i===palabras.length) return [[]]
        const lista=[]
        for (let j=i+1;quedan && j<=palabras.length;j++) {
          const r=palabras.slice(i,j).join(' ')
          if (rec.anchoDe(r,size)>ancho) break
          lista.push(...repartos(j,quedan-1).map(otros=>[r,...otros]))
        }
        return lista
      }
      const [mejor]=repartos(0,partido.renglones.length).map(renglones=>({renglones,pasos:rec.interlinear(renglones,size,interlineado),
        solas:sueltas(renglones),ancho:Math.max(...renglones.map(r=>rec.anchoDe(r,size)))}))
        .filter(q=>q.solas<antes && partes(q.renglones)<=cortes && ocupa(size,q.pasos)<=tope)
        .sort((p,q)=>p.solas-q.solas || p.ancho-q.ancho)
      if (mejor) return {size,renglones:mejor.renglones,pasos:mejor.pasos}
    }
    return partido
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
  const marcas=()=>cambios(linea,e).marcador.map((m,i)=>{
    const t=texto('marcador-'+i,m.texto,{nominal:medida.marcador,maximo:1,...m})
    mover(t,zona.y0-alto(t).c)
    if (!vertical) for (const r of t.renglones) r.x=zona.x1-Math.ceil(rec.anchoDe(r.texto,t.size)/2)-t.borde
    return t
  })
  const {credito:chico}=FORMATOS[formato]
  function credito(fuente) {
    if (fuente===undefined) return []
    const t=texto('fuente',fuente,{nominal:chico,minimo:Math.min(piso,chico),color:colorCredito(colores)})
    mover(t,zona.y1-alto(t).d)
    return [t]
  }
  // Un renglón de subtítulos, a la altura del medio de una minúscula: así no salta
  // entre una palabra y otra, ni entre uno y dos renglones.
  function centrar(t) {
    mover(t,-Math.round((t.renglones[0].y-rec.medir('x',t.size).actualBoundingBoxAscent+t.renglones.at(-1).y)/2))
    return t
  }
  const subtitulos=()=>e.subtitulos.map((s,i)=>{
    const minimo=s.texto.includes(' ') ? minimos.subtitulo : minimos.palabra
    const armar=maximo=>texto('subtitulo-'+i,s.texto,{nominal:medida.subtitulo,minimo,maximo,partirSiempre:true,
      desde:s.inicio,hasta:s.fin,dy:entrada(e,fps,s.inicio,ENTRADA.subtitulo,16)})
    let t=armar(s.renglones??2)
    // Sin configurar no hay cantidad que bajar: palabras muy largas van de a una por renglón.
    if (s.maximo && t.renglones.length>t.maximo) t=armar(s.maximo)
    return resaltar(centrar(t),(s.enfasis??[]).map(v=>({palabra:v.palabra,desde:v.inicio,hasta:v.fin})))
  })
  // El lugar de los subtítulos aunque la escena no tenga: un renglón de fábrica.
  const renglon=()=>{
    const {c,d}=alto(centrar(texto('subtitulo','ÁÑgj',{nominal:medida.subtitulo,maximo:1})))
    return {c,d}
  }
  return {formato,vertical,piso,colores,medida,minimos,x,ancho,texto,resaltar,mover,alto,marcas,credito,subtitulos,renglon}
}

// Si un texto entra en esa cantidad de renglones de subtítulo sin achicarse.
export function medidor(linea,zona,rec) {
  const {medida:{subtitulo:nominal},ancho:total}=letras(linea,{},zona,rec), ancho=total-2*grosor(nominal)
  return (contenido,maximo)=>{
    const {renglones}=rec.ajustar(contenido,{ancho,nominal,piso:nominal,maximo,interlineado:1.06,partirSiempre:true})
    return renglones.length<=maximo && renglones.every(r=>rec.anchoDe(r,nominal)<=ancho)
  }
}

// El centro de los subtítulos de todo el video, en píxeles, y entre qué porcentajes
// puede ir: sin salir de la zona ni tocar el marcador o el crédito de ninguna escena.
export function alturaSubtitulos(linea,zona,rec) {
  const {alto:total}=FORMATOS[linea.formato]
  let c=zona.y0, d=zona.y1, sobre=0, bajo=0
  for (const e of linea.escenas) {
    const m=letras(linea,e,zona,rec), cajas=[m.renglon(),...m.subtitulos().map(t=>tinta(t,e,rec))]
    sobre=Math.max(sobre,...cajas.map(r=>-r.c))
    bajo=Math.max(bajo,...cajas.map(r=>r.d))
    c=Math.max(c,...m.marcas().map(t=>m.alto(t).d+AIRE))
    d=Math.min(d,...m.credito(e.parametros?.fuente).map(t=>m.alto(t).c-AIRE))
  }
  const primero=Math.ceil(c+sobre), ultimo=Math.floor(d-bajo)
  const {lugar='fabrica'}=estiloDe(linea), escrito=typeof lugar==='number'
  const pedido=Math.round(total*(escrito ? lugar : CENTROS[linea.formato][lugar])/100)
  return {centro:Math.max(primero,Math.min(ultimo,pedido)),minimo:Math.ceil(100*primero/total),maximo:Math.floor(100*ultimo/total),
    fuera:escrito && primero<=ultimo && (pedido<primero || pedido>ultimo)}
}

// Lo que una imagen más baja que el cuadro tiene que esquivar en una escena: el bloque del
// módulo, con el lugar y el tamaño que tendría sin ella, y lo que no se mueve.
export function fijos(linea,e,modulo,rec) {
  const {zona,formato}=linea, m=letras(linea,e,zona,rec), fila=m.renglon(), centro=linea.centroSubtitulos
  const {bandas,bloque,...sola}=e
  const textos=modulo.componer[formato]({parametros:e.parametros,escena:sola,fps:linea.fps,linea},zona,rec)
  // Hacia afuera, a píxeles enteros: son las cajas que informa la composición.
  const cajas=textos.map(t=>{ const r=t.rect??tinta(t,sola,rec); return {id:t.id,desde:t.desde,hasta:t.hasta,...r,c:Math.floor(r.c),d:Math.ceil(r.d)} })
  const de=nombre=>cajas.filter(t=>t.id.startsWith(nombre)), ajenos=['subtitulo-','marcador-','fuente','sello']
  const marcas=m.marcas()
  // El renglón de fábrica se reserva mientras haya un subtítulo: así la imagen no cambia de
  // lugar entre uno de un renglón y otro de dos.
  const subtitulos=de('subtitulo-').map(t=>({...t,c:Math.min(t.c,centro+fila.c),d:Math.max(t.d,centro+fila.d)}))
  return {inicio:Math.max(zona.y0,...marcas.map(t=>m.alto(t).d+AIRE)),fin:Math.min(zona.y1,...de('fuente').map(t=>t.c)),
    bloque:cajas.filter(t=>!ajenos.some(o=>t.id.startsWith(o))),quietos:[...de('fuente'),...de('marcador-')],subtitulos,
    sello:de('sello')[0],movible:e.parametros?.lugar===undefined}
}

// Lo común a todos los módulos: el bloque propio, donde lo pide lugar, y lo demás.
export function marco(p,zona,rec) {
  const {linea,escena:e,fps,parametros:{fuente}}=p
  const base=letras(linea,e,zona,rec), {formato,vertical,piso,colores,medida,minimos,x,ancho,texto,resaltar,mover,alto}=base
  const {entrada:modo='golpe'}=estiloDe(linea)
  const mayusculas=t=>t.toLocaleUpperCase(linea.idioma??'es')
  // La entrada de lo principal, el título o el número: un golpe, o la suave de los
  // demás si el estilo lo apaga. Los textos de una cuenta entran como uno solo.
  function entrar(textos,desde) {
    if (modo!=='golpe') return textos
    const cs=textos.map(alto), escalas=golpe(e,fps,desde)
    const punto={x,y:(Math.min(...cs.map(r=>r.c))+Math.max(...cs.map(r=>r.d)))/2}
    for (const t of textos) { delete t.dy; t.golpe={...punto,escalas} }
    return textos
  }
  const correr=(textos,dy)=>textos.map(t=>{
    const copia={...t,renglones:t.renglones.map(r=>({...r}))}
    mover(copia,dy)
    return copia
  })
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

  const marcas=base.marcas(), credito=base.credito(fuente), {sello}=cambios(linea,e)
  const inicio=Math.max(zona.y0,...marcas.map(t=>alto(t).d+AIRE))
  // El renglón del crédito se reserva siempre: nada salta entre una escena con
  // fuente y otra sin ella.
  const fin=Math.min(zona.y1-Math.ceil(FORMATOS[formato].credito*1.3),...credito.map(t=>alto(t).c))-AIRE

  // Los subtítulos no se corren por nadie. Lo demás los esquiva, si están a la vez.
  const centro=linea.centroSubtitulos??alturaSubtitulos(linea,zona,rec).centro
  const subtitulos=base.subtitulos()
  for (const t of subtitulos) mover(t,centro)
  const juntos=(p,q)=>p.desde<q.hasta && p.hasta>q.desde
  const cajaDe=t=>t.rect??tinta(t,e,rec)
  // Las franjas ocupadas mientras se ve algo, con su aire.
  const ocupadas=(cuando,sellos)=>[
    ...subtitulos.filter(t=>juntos(t,cuando)).map(t=>({...tinta(t,e,rec),aire:SEPARACION})),
    ...sellos.filter(t=>juntos(t,cuando)).map(t=>({...t.rect,aire:AIRE}))]

  // El sello va debajo de los subtítulos o, si no entra, encima. El lugar es el
  // mismo los haya o no.
  const sellos=[]
  if (sello) {
    const t=texto('sello',sello.texto,{nominal:medida.sello,maximo:1,color:colores.contorno,...sello})
    delete t.borde
    const {c,d}=alto(t), h=d-c+56, medio=Math.ceil(rec.anchoDe(t.renglones[0].texto,t.size)/2)+44
    const {c:sobre,d:bajo}=base.renglon(), suyos=ocupadas(t,[])
    const debajo=Math.ceil(Math.max(centro+bajo,...suyos.map(r=>r.d))+AIRE)
    const encima=Math.floor(Math.min(centro+sobre,...suyos.map(r=>r.c))-AIRE-h)
    mover(t,28-c)
    t.rect={a:x-medio,b:x+medio,c:0,d:h}
    t.placa=colores.resaltado
    const lugares=[debajo,encima].filter(y=>y>=inicio && y+h<=fin)
    for (const y of lugares.length ? lugares : [encima]) sellos.push(correr([t],y)[0])
  }

  // Los huecos que quedan de arriba a abajo mientras se ve algo.
  function huecos(cuando) {
    const lista=[]
    let c=inicio
    for (const r of [...ocupadas(cuando,sellos.slice(0,1)).map(r=>({c:r.c-r.aire,d:r.d+r.aire})),{c:fin,d:fin}].sort((p,q)=>p.c-q.c)) {
      if (r.c>c) lista.push({c,d:r.c})
      c=Math.max(c,r.d)
    }
    return lista.sort((p,q)=>q.d-q.c-p.d+p.c)
  }
  // El alto que le queda a un texto en el hueco más grande, junto a las otras filas.
  function sobra(filas,{antes=0,desde=e.inicio,hasta=e.fin}={}) {
    const {c,d}=huecos({desde,hasta})[0]??{c:0,d:0}
    return d-c-antes-apilar(filas).alto
  }

  // La región protegida de cada plano, con los cuadros en que se ve.
  function regiones(textos) {
    if (!p.region) return []
    return (p.recorridos??[{desde:e.inicio,hasta:e.fin}]).flatMap(({desde,hasta})=>
      [...new Set([desde,Math.floor((desde+hasta-1)/2),hasta-1])].map(f=>{
        const r=p.region(f,textos)
        return r && {...r,desde,hasta}
      }).filter(Boolean))
  }
  // Lo que separa a unos textos de las regiones que se ven a la vez. Negativo, las tapan.
  function distancia(textos,regiones) {
    return Math.min(Infinity,...textos.flatMap(t=>{
      const q=cajaDe(t)
      return regiones.filter(r=>juntos(t,r) && q.a<r.b && q.b>r.a).map(r=>Math.max(r.c-q.d,q.c-r.d))
    }))
  }

  // Todo junto: el bloque del módulo lo más cerca de donde lo pide lugar que se pueda
  // sin tocar lo demás. Sin lugar escrito, también se corre para no tapar la región
  // protegida y para no quedar pegado a ella. Si nada alcanza, el chequeo avisa.
  function cerrar(filas=[],lugar) {
    const {textos,alto:h}=apilar(filas)
    const cuando={desde:Math.min(...textos.map(t=>t.desde)),hasta:Math.max(...textos.map(t=>t.hasta))}
    const armar=(c,sello)=>{
      const bloque=correr(textos,c), otros=sello ? [sello] : []
      return {bloque,sello:otros,todos:[...marcas,...bloque,...subtitulos,...otros,...credito]}
    }
    const [mayor]=huecos(cuando), topar=c=>Math.max(inicio,Math.round(c))
    // Con una imagen más baja que el cuadro, el lugar del bloque sale junto con el de ella.
    if (e.bloque!==undefined && textos.length && lugar===undefined && !p.region) return armar(e.bloque,sellos[0]).todos
    if (lugar==='conjunto') return armar(mayor ? topar((mayor.c+mayor.d-h)/2) : inicio,sellos[0]).todos
    const quiere=topar({arriba:inicio,centro:(zona.y0+zona.y1-h)/2,abajo:fin-h}[lugar??'arriba'])
    const bordes=(r,aire)=>[Math.ceil(r.d+aire),Math.floor(r.c-aire-h)]
    let mejor
    for (const sello of sellos.length ? sellos : [undefined]) {
      const ocupado=textos.length ? ocupadas(cuando,sello ? [sello] : []) : []
      const libre=c=>c===inicio && !ocupado.length || c>=inicio && c+h<=fin && !ocupado.some(r=>c<Math.ceil(r.d+r.aire) && c>Math.floor(r.c-r.aire-h))
      const cercanos=lista=>[...new Set(lista)].filter(libre).sort((p,q)=>Math.abs(p-quiere)-Math.abs(q-quiere))
      const propios=ocupado.flatMap(r=>bordes(r,r.aire))
      // Donde no choca con nada o, si no hay dónde, donde menos le falta.
      const primero=cercanos([quiere,...propios])[0]??mayor?.c??inicio
      const vistas=regiones(armar(primero,sello).todos)
      const lugares=lugar!==undefined || !textos.length ? [primero] :
        [primero,...cercanos([...propios,fin-h,...vistas.flatMap(r=>[HOLGURA,SEPARACION,0].flatMap(aire=>bordes(r,aire)))])]
      for (const c of lugares) {
        const puesto=armar(c,sello), protegidas=vistas.length ? regiones(puesto.todos) : []
        const aire=distancia(puesto.bloque,protegidas), tapa=aire<0 || distancia(puesto.sello,protegidas)<0
        // Vale la pena alejarse de la región, pero no cruzar la pantalla por eso.
        const costo=Math.abs(c-quiere)+4*Math.max(0,HOLGURA-aire)+(tapa ? 1e6 : 0)
        if (!mejor || costo<mejor.costo) mejor={costo,todos:puesto.todos}
      }
    }
    return mejor.todos
  }
  return {x,ancho,piso,vertical,medida,minimos,colores,texto,sobra,entrar,resaltar,mayusculas,cerrar}
}

// El lugar que ocupa una parte del texto, en palabras, sin mirar mayúsculas. Sin ella, nada.
export function parte(contenido,trozo) {
  if (trozo===undefined) return
  const palabras=t=>t.toLocaleUpperCase('es').split(/\s+/).filter(Boolean), todas=palabras(contenido), busca=palabras(trozo)
  const desde=!busca.length ? -1 : todas.findIndex((_,i)=>busca.every((q,k)=>todas[i+k]===q))
  return desde<0 ? undefined : {desde,hasta:desde+busca.length}
}

// Cuántos renglones puede probar un título sobre una foto, en vertical, cuando en tres
// queda más chico que los subtítulos. Los prueba el chequeo, de más a menos.
export const RENGLONES_DE_MAS=[5,4]
export const bajoSubtitulos=(linea,textos)=>linea.formato==='vertical' &&
  textos.some(t=>t.id==='titulo' && t.size<Math.round(MEDIDAS.vertical.subtitulo*estiloDe(linea).escala))

// El título grande, en mayúsculas, con una parte destacada si se pide.
// Va en tres renglones o menos; en más, solo si el módulo lo admite y no hay otra.
export function titular(m,id,contenido,trozo,{maximo=3,renglonesDeMas=3,...otros}) {
  const texto=m.mayusculas(contenido), destacado=parte(contenido,trozo)
  const armar=(maximo,cambios)=>m.texto(id,texto,{nominal:m.medida.titulo,maximo,interlineado:1,destacado,juntar:true,...otros,...cambios})
  let t=armar(3)
  if (t.renglones.length>3 && maximo>3) t=armar(maximo)
  // Con renglones de más: la menor cantidad que da la letra más grande, hasta la del subtítulo.
  const tope=m.medida.subtitulo
  for (let n=4;n<=renglonesDeMas && t.size<tope;n++) {
    const q=armar(n,{nominal:tope})
    if (q.size>t.size && q.renglones.length<=n) t=q
  }
  m.entrar([t],t.desde)
  if (!destacado) return t
  return m.resaltar(t,Array.from({length:destacado.hasta-destacado.desde},(_,i)=>
    ({palabra:destacado.desde+i,desde:t.desde,hasta:t.hasta})))
}

export function componer(p,zona,rec) {
  const {escena:e,fps,parametros:{titulo,destacado,lugar}}=p
  const m=marco(p,zona,rec), hasta=e.tiempos?.titulo??e.fin
  return m.cerrar(titulo ? [{textos:[titular(m,'titulo',titulo,destacado,
    {nominal:m.medida.portada,dy:entrada(e,fps,e.inicio),hasta,alto:m.sobra([],{hasta}),renglonesDeMas:e.renglonesTitulo})]}] : [],lugar)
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
export const conCredito=m=>Object.freeze({...m,esquema:{...m.esquema,properties:{...m.esquema.properties,fuente:texto}}})
