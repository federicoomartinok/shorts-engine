import { colores } from './formatos.mjs'

const {fondo,enfasis} = colores
// Lo que escribe el motor. El guion usa siempre CIERTO y FALSO.
const PALABRAS = {
  es:{puntos:'PUNTOS',CIERTO:'CIERTO',FALSO:'FALSO'},
  en:{puntos:'SCORE',CIERTO:'TRUE',FALSO:'FALSE'}
}

export function estado(linea,escena,f) {
  const activos = linea.eventos.filter(v=>v.cuadro<=f)
  return {sello:activos.find(v=>v.escena===escena.id)?.valor,
    puntos:activos.filter(v=>v.valor!=='?').length}
}

// Tramos del marcador y momento del sello: no dependen del formato.
function cambios(linea,e) {
  const palabras = PALABRAS[linea.idioma??'es']
  const cortes = [...new Set([e.inicio,
    ...linea.eventos.map(v=>v.cuadro).filter(c=>c>e.inicio && c<e.fin),e.fin])].sort((a,b)=>a-b)
  const marcador = !linea.eventos.some(v=>v.valor!=='?') ? [] : cortes.slice(1).map((hasta,i)=>({desde:cortes[i],hasta,
    texto:palabras.puntos+'   '+estado(linea,e,cortes[i]).puntos}))
  const evento = linea.eventos.find(v=>v.escena===e.id)
  return {marcador,sello:evento && {desde:evento.cuadro,hasta:e.fin,texto:palabras[evento.valor]??evento.valor}}
}

// Un grupo de subtítulos en los renglones que pide el formato, con el último
// apoyado en y. Los grupos y sus tiempos vienen de la línea: acá solo se parten.
export function grupo(s,i,{x,y,ancho,nominal,piso},rec) {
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

// Cada capa se compone al pedirla para respetar el orden de ajuste y dibujo.
export function horizontal({escena:e,linea},zona,rec) {
  const cx = (zona.x0+zona.x1)/2, cy = (zona.y0+zona.y1)/2
  const uno = (id,texto,size,x,y,desde=e.inicio,hasta=e.fin)=>
    ({id,desde,hasta,size,renglones:[{texto,x,y}]})
  const {marcador,sello} = cambios(linea,e)
  return {uno,cx,cy,
    marcador:()=>marcador.map((m,i)=>uno('marcador-'+i,m.texto,36,zona.x1-144,zona.y0+88,m.desde,m.hasta)),
    subtitulos:()=>e.subtitulos.map((s,i)=>s.renglones
      ? grupo(s,i,{x:cx,y:zona.y1-78,ancho:Math.round((zona.x1-zona.x0)*0.8),nominal:62,piso:44},rec)
      : uno('subtitulo-'+i,s.texto,62,cx,zona.y1-78,s.inicio,s.fin)),
    sello:()=>sello ? [{...uno('sello',sello.texto,50,cx,cy+159,sello.desde,sello.hasta),
      color:fondo,rect:{a:cx-136,b:cx+136,c:cy+92,d:cy+188}}] : []
  }
}

export function vertical({escena:e,linea},zona,rec) {
  const cx = Math.round((zona.x0+zona.x1)/2)
  const ancho = 2*Math.min(cx-zona.x0,zona.x1-cx), alto = zona.y1-zona.y0
  const alturas = y=>zona.y0+Math.round(alto*y)
  function bloque(id,texto,medidas,y,desde=e.inicio,hasta=e.fin) {
    const {size,renglones,pasos} = rec.ajustar(texto,{ancho,...medidas})
    let base = y-Math.round(pasos.reduce((suma,paso)=>suma+paso,0)/2)
    return {id,desde,hasta,size,maximo:medidas.maximo,renglones:renglones.map((r,i)=>({texto:r,x:cx,y:base+=pasos[i-1]??0}))}
  }
  const {marcador,sello} = cambios(linea,e)
  return {bloque,alturas,alto,
    marcador:()=>marcador.map((m,i)=>bloque('marcador-'+i,m.texto,{nominal:60,piso:38},alturas(0.13),m.desde,m.hasta)),
    // Un grupo crece hacia arriba y usa menos letra: tiene que dejar libre el sello.
    subtitulos:()=>e.subtitulos.map((s,i)=>s.renglones
      ? grupo(s,i,{x:cx,y:alturas(0.96),ancho,nominal:76,piso:48},rec)
      : bloque('subtitulo-'+i,s.texto,{nominal:104,piso:60},alturas(0.96),s.inicio,s.fin)),
    sello(){
      if (!sello) return []
      const centro = alturas(0.78)
      return [{...bloque('sello',sello.texto,{nominal:80,piso:38},centro+29,sello.desde,sello.hasta),
        color:fondo,rect:{a:cx-220,b:cx+220,c:centro-72,d:centro+72}}]
    }
  }
}
