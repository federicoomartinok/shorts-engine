// Dónde va una imagen que no cubre el alto del cuadro, con los textos. Los subtítulos y el
// crédito no se mueven: se corre la imagen, y el título o el número van pegados a ella, como
// un solo grupo. Ningún texto queda a caballo de su borde: va entero afuera o entero encima,
// siempre con AIRE.
import { FORMATOS } from './formatos.mjs'
import { encuadre, fuenteDe, tramos } from './fondo.mjs'
import { fijos, tinta } from './rotulos.mjs'
import { errorTexto } from './errores.mjs'

export const AIRE = 60
// Debajo de los subtítulos, desde qué parte de la imagen más allá de fin se la evita. El
// tercio es un criterio: hasta 156 px de sobra los cuadros mirados se veían bien, los datos no
// tienen un corte limpio y el tercio cae en el hueco más ancho (entre 31 % y 39 %).
const FUERA = 1/3

// Si una franja de alto h puesta en y deja a la caja r entera afuera o entera encima.
const afuera = (y,h,r,aire)=>y+h<=r.c-aire || y>=r.d+aire
const encima = (y,h,r,aire)=>y<=r.c-aire && y+h>=r.d+aire
export const libre = (y,h,r,aire=AIRE)=>afuera(y,h,r,aire) || encima(y,h,r,aire)

// Si una franja de alto h puesta en y manda la imagen debajo de los subtítulos con más de
// FUERA de ella pasada de fin.
const cae = (y,h,fin,subtitulos)=>!!subtitulos && y>=subtitulos.d && y+h-fin>h*FUERA

// El lugar de una franja de alto h en un cuadro de alto total. bloque es el alto del texto
// propio de la escena (título, o etiqueta y número) que se ve a la vez, o 0; fijos, las cajas
// que no se mueven; inicio y fin, entre dónde van los textos. La imagen sí puede pasar de
// ahí: no es texto. El grupo se arma contra los subtítulos, de abajo hacia arriba; sin
// ellos la imagen queda al medio. Con bloque hay tres
// maneras de armarlo: el bloque encima de la imagen, debajo de ella o sobre ella. Queda última
// la que manda la imagen debajo de los subtítulos con más de FUERA de ella pasada de fin. De las demás gana la que
// deja menos texto sobre la imagen; después, en ese orden; después, la más cercana a lo que
// quería. Devuelve y, dónde empieza el bloque y si quedó bien; sin lugar bueno devuelve el
// que quería, y lo dice el chequeo.
export function ubicar({alto,total,inicio,fin,bloque=0,fijos:cajas=[],subtitulos,aire=AIRE}) {
  const h=Math.ceil(alto), b=Math.ceil(bloque), topar=y=>Math.round(Math.max(0,Math.min(total-h,y)))
  const quietas=[...cajas,...(subtitulos ? [subtitulos] : [])]
  const piso=subtitulos ? subtitulos.c-aire : fin
  const bordes=quietas.flatMap(r=>[r.c-aire-h,r.d+aire,r.c-aire,r.d+aire-h])
  const sobre=y=>quietas.filter(r=>encima(y,h,r,aire)).length
  const caida=y=>cae(y,h,fin,subtitulos) ? 1 : 0
  const maneras=b ? [
    {quiere:subtitulos ? piso-h : (inicio+fin+b+aire-h)/2,caja:y=>y-aire-b,vale:y=>y>=inicio+b+aire},
    {quiere:piso-b-aire-h,caja:y=>y+h+aire,vale:y=>y+h+aire>=inicio && y+h+aire+b<=fin},
    {quiere:piso-h,caja:()=>inicio,vale:y=>encima(y,h,{c:inicio,d:inicio+b},aire),texto:1},
  ] : [{quiere:subtitulos ? piso-h : (total-h)/2,vale:()=>true}]
  const lugares=maneras.flatMap(({quiere,caja,vale,texto=0},orden)=>
    [...new Set([quiere,0,total-h,inicio+b+aire,inicio-aire,inicio+b+aire-h,...bordes,...bordes.map(y=>y-b-aire)].map(topar))]
      .filter(y=>vale(y) && quietas.every(r=>libre(y,h,r,aire) && (!caja || afuera(caja(y),b,r,aire))))
      .map(y=>({y,orden,textos:sobre(y)+texto,lejos:Math.abs(y-topar(quiere)),...(caja && {bloque:Math.round(caja(y))})})))
    .sort((p,q)=>caida(p.y)-caida(q.y) || p.textos-q.textos ||p.orden-q.orden || p.lejos-q.lejos || p.y-q.y)
  if (lugares.length) { const [{y,bloque:c}]=lugares; return {y,bien:true,...(c!==undefined && {bloque:c})} }
  return {y:topar(maneras[0].quiere),bien:false,...(b && {bloque:inicio})}
}

// Anota en cada escena dónde va cada franja (bandas) y dónde su bloque (bloque).
export function ubicarBandas(linea,modulos,rec) {
  const {alto:total}=FORMATOS[linea.formato]
  for (const e of linea.escenas) {
    const modulo=modulos[e.anim], planos=modulo.fondo?.(e.parametros,linea.formato)
    if (!planos?.length) continue
    const {lista,ordenados}=tramos(planos,e)
    // Con una región protegida manda ella: el bloque la esquiva como siempre.
    if (!ordenados || lista.some(p=>p.proteger)) continue
    const altos=lista.map(p=>{
      const fuente=fuenteDe(linea,p)
      if (!fuente || p.modo==='llena') return
      const {x,y,alto}=encuadre(linea,fuente,p,()=>[{c:0,d:total}])
      return x<=1 && y>1 ? alto : undefined
    })
    if (altos.every(h=>h===undefined)) continue
    const {inicio,fin,bloque,quietos,subtitulos,sello,movible}=fijos(linea,e,modulo,rec)
    // El sello y el marcador tienen su propio lugar: ahí la imagen queda al medio.
    if (sello) continue
    const juntos=(t,p)=>t.desde<p.hasta && t.hasta>p.desde
    const caja=lista=>lista.length ? {c:Math.min(...lista.map(r=>r.c)),d:Math.max(...lista.map(r=>r.d))} : undefined
    // El bloque lo ubica la primera franja que lo ve. Para las demás, y cuando tiene lugar
    // escrito, es una caja más que no se mueve.
    let puesto
    const caidas=[]
    const puestos=lista.map((p,i)=>{
      if (altos[i]===undefined) return
      const suyo=caja(bloque.filter(t=>juntos(t,p))), mueve=suyo && movible && puesto===undefined
      const quieto=suyo && !mueve ? [puesto===undefined ? suyo : {c:puesto,d:puesto+Math.ceil(suyo.d-suyo.c)}] : []
      const lugar=ubicar({alto:altos[i],total,inicio,fin,bloque:mueve ? suyo.d-suyo.c : 0,
        fijos:[...quietos.filter(t=>juntos(t,p)),...quieto],subtitulos:caja(subtitulos.filter(t=>juntos(t,p)))})
      if (mueve) puesto=lugar.bloque
      caidas[i]=cae(lugar.y,Math.ceil(altos[i]),fin,caja(subtitulos.filter(t=>juntos(t,p))))
      return lugar
    })
    e.bandas=puestos.map(l=>l ? l.y : null)
    if (puesto!==undefined) e.bloque=puesto
    // Qué fotos quedaron caídas, para el chequeo: no se guarda en la línea.
    Object.defineProperty(e,'caidas',{value:caidas,configurable:true})
  }
}

// Un texto a caballo del borde de una imagen que no cubre el alto, o pegado a él, se lee
// mal: mitad sobre la imagen y mitad sobre el relleno. BORDE es lo mínimo que se acepta;
// ubicar deja AIRE cuando hay lugar.
export const BORDE = 30
export function revisarBandas(linea,e,{planos,franjas},textos,rec) {
  const {alto:total}=FORMATOS[linea.formato], errores=[]
  for (const p of tramos(planos,e).lista) {
    const fuente=fuenteDe(linea,p)
    // Con sello la imagen queda al medio y el bloque donde iba: ahí no se controla.
    if (!fuente || p.modo==='llena' || textos.some(t=>t.id==='sello')) continue
    const {x,y,alto}=encuadre(linea,fuente,p,franjas)
    if (x>1 || total-alto<=1) continue
    for (const t of textos) {
      const desde=Math.max(t.desde,p.desde,e.inicio)
      if (desde>=Math.min(t.hasta,p.hasta,e.fin)) continue
      if (!libre(y,alto,t.rect??tinta(t,e,rec),BORDE)) errores.push(errorTexto(linea,e,t.id,desde,'TEXTO_SOBRE_BORDE',{imagen:p.imagen??p.clip}).errores[0])
    }
  }
  return errores
}
