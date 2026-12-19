import { escribir, VISIBLE } from './texto.mjs'
import { colores } from './formatos.mjs'

const {fondo,enfasis} = colores
export { colores }

export function estado(linea,escena,f) {
  const activos = linea.eventos.filter(v=>v.cuadro<=f)
  return {sello:activos.find(v=>v.escena===escena.id)?.valor,
    puntos:activos.filter(v=>v.valor!=='?').length}
}

// Rebote de entrada, en píxeles respecto del lugar de lectura. Dura un segundo.
export function preparar(e,fps) {
  return Object.freeze(Array.from({length:e.duracion},(_,f)=>{
    const t = Math.min(1,f/fps)
    return Math.round(100*Math.sin(Math.PI*t)*(1-t)*2)
  }))
}

// Tramos del marcador y momento del sello: no dependen del formato.
function cambios(linea,e) {
  const cortes = [...new Set([e.inicio,
    ...linea.eventos.map(v=>v.cuadro).filter(c=>c>e.inicio && c<e.fin),e.fin])].sort((a,b)=>a-b)
  const marcador = !linea.eventos.some(v=>v.valor!=='?') ? [] : cortes.slice(1).map((hasta,i)=>({desde:cortes[i],hasta,
    texto:'PUNTOS   '+estado(linea,e,cortes[i]).puntos}))
  const evento = linea.eventos.find(v=>v.escena===e.id)
  return {marcador,sello:evento && {desde:evento.cuadro,hasta:e.fin,texto:evento.valor}}
}

// Un grupo de subtítulos en los renglones que pide el formato, con el último
// apoyado en y. Los grupos y sus tiempos vienen de la línea: acá solo se parten.
function grupo(s,i,{x,y,ancho,nominal,piso},rec) {
  const {size,renglones,pasos} = rec.ajustar(s.texto,{ancho,nominal,piso,maximo:s.renglones,partirSiempre:true})
  let base = y-pasos.reduce((a,b)=>a+b,0)
  let antes = 0
  return {id:'subtitulo-'+i,desde:s.inicio,hasta:s.fin,size,maximo:s.renglones,destacado:enfasis,
    renglones:renglones.map((texto,n)=>{
      const cantidad = texto.split(' ').length
      const ventanas = []
      for (const v of s.enfasis) if (v.palabra>=antes && v.palabra<antes+cantidad)
        ventanas[v.palabra-antes] = {desde:v.inicio,hasta:v.fin}
      antes += cantidad
      const renglon = {texto,x,y:base+=pasos[n-1]??0}
      return ventanas.length ? {...renglon,tramos:rec.tramos(texto,x,size,ventanas)} : renglon
    })}
}

// La disposición es una lista de textos: con qué id, cuándo se ven, con qué
// tamaño, en qué renglones, con qué fondo y por dónde se mueven. La usan el
// chequeo y el dibujo.
function horizontal({parametros,escena:e,fps,linea},zona,rec) {
  const cx = (zona.x0+zona.x1)/2, cy = (zona.y0+zona.y1)/2
  const uno = (id,texto,size,x,y,desde=e.inicio,hasta=e.fin)=>
    ({id,desde,hasta,size,renglones:[{texto,x,y}]})
  const {marcador,sello} = cambios(linea,e)
  const textos = [
    uno('etiqueta',parametros.rotulo,36,
      zona.x0+Math.max(184,Math.ceil(rec.anchoDe(parametros.rotulo,36)/2)),zona.y0+88),
    ...marcador.map((m,i)=>uno('marcador-'+i,m.texto,36,zona.x1-144,zona.y0+88,m.desde,m.hasta)),
    {...uno('texto',parametros.texto,174,cx,cy+2),dx:preparar(e,fps)},
    ...e.subtitulos.map((s,i)=>s.renglones
      ? grupo(s,i,{x:cx,y:zona.y1-78,ancho:Math.round((zona.x1-zona.x0)*0.8),nominal:62,piso:44},rec)
      : uno('subtitulo-'+i,s.texto,62,cx,zona.y1-78,s.inicio,s.fin))
  ]
  if (sello) textos.push({...uno('sello',sello.texto,50,cx,cy+159,sello.desde,sello.hasta),
    color:fondo,rect:{a:cx-136,b:cx+136,c:cy+92,d:cy+188}})
  return textos
}

// Una columna: rótulo y marcador arriba, el texto en varios renglones al centro,
// el sello debajo y el subtítulo al pie.
function vertical({parametros,escena:e,fps,linea},zona,rec) {
  const cx = Math.round((zona.x0+zona.x1)/2)
  const ancho = 2*Math.min(cx-zona.x0,zona.x1-cx), alto = zona.y1-zona.y0
  const alturas = y=>zona.y0+Math.round(alto*y)
  function bloque(id,texto,medidas,y,desde=e.inicio,hasta=e.fin) {
    const {size,renglones,pasos} = rec.ajustar(texto,{ancho,...medidas})
    let base = y-Math.round(pasos.reduce((suma,paso)=>suma+paso,0)/2)
    return {id,desde,hasta,size,maximo:medidas.maximo,renglones:renglones.map((r,i)=>({texto:r,x:cx,y:base+=pasos[i-1]??0}))}
  }
  const {marcador,sello} = cambios(linea,e)
  const textos = [
    bloque('etiqueta',parametros.rotulo,{nominal:56,piso:38},alturas(0.05)),
    ...marcador.map((m,i)=>bloque('marcador-'+i,m.texto,{nominal:60,piso:38},alturas(0.13),m.desde,m.hasta)),
    {...bloque('texto',parametros.texto,{nominal:176,piso:112,maximo:4,alto:alto*0.42},alturas(0.45)),
      dy:preparar(e,fps)},
    // Un grupo crece hacia arriba y usa menos letra: tiene que dejar libre el sello.
    ...e.subtitulos.map((s,i)=>s.renglones
      ? grupo(s,i,{x:cx,y:alturas(0.96),ancho,nominal:76,piso:48},rec)
      : bloque('subtitulo-'+i,s.texto,{nominal:104,piso:60},alturas(0.96),s.inicio,s.fin))
  ]
  if (sello) {
    const centro = alturas(0.78)
    textos.push({...bloque('sello',sello.texto,{nominal:80,piso:38},centro+29,sello.desde,sello.hasta),
      color:fondo,rect:{a:cx-220,b:cx+220,c:centro-72,d:centro+72}})
  }
  return textos
}

function dibujar(ctx,f,disposicion,{escena}) {
  for (const t of disposicion) escribir(ctx,t,f,escena)
}

// M3 saca las capas de la tarjeta y con ellas dibujaCapas.
const esquema = {type:'object',additionalProperties:false,required:['rotulo','texto'],properties:{
  rotulo:{type:'string',pattern:VISIBLE},texto:{type:'string',pattern:VISIBLE}
}}
const ejemplo = {rotulo:'Rótulo',texto:'Texto'}

export const tarjeta = Object.freeze({nombre:'tarjeta',version:1,dibujaCapas:true,esquema,ejemplo,
  componer:Object.freeze({horizontal,vertical}),dibujar})
