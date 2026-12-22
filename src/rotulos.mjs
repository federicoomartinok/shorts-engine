import { caja, trozos, VISIBLE } from './texto.mjs'
import { colores, FORMATOS } from './formatos.mjs'
import * as capas from './capas.mjs'

// Lo que ocupa la tinta de un texto.
export function tinta(t,e,rec) {
  const cajas=trozos(t,t.desde,e).map(r=>caja(rec.medir(r.texto,t.size),r.x,r.y))
  const borde=(k,f)=>f(...cajas.map(r=>r[k]))
  return {a:borde('a',Math.min),b:borde('b',Math.max),c:borde('c',Math.min),d:borde('d',Math.max)}
}

// La línea reserva siempre el acento y el descendente, incluso sin placa.
export function medidas(size,lineas) {
  const ascenso=Math.ceil(size*0.92), descenso=Math.ceil(size*0.24)
  const paso=ascenso+descenso
  return {base:ascenso+8,paso,alto:lineas*paso+16}
}

// Lo común sobre una foto: el crédito abajo de todo, el marcador arriba, el
// subtítulo al pie y el sello. Devuelve además el lugar que queda libre.
export function marco(p,zona,rec) {
  const {linea:{formato},escena:e,parametros:{fuente,placa=true}}=p
  const vertical=formato==='vertical', piso=FORMATOS[formato].minimo
  const x=Math.round((zona.x0+zona.x1)/2), ancho=2*Math.min(x-zona.x0,zona.x1-x)-48
  const nominal=vertical?72:60, aire=16

  function ubicar(t,c) {
    const {base,paso,alto}=medidas(t.size,t.renglones.length)
    t.renglones.forEach((r,i)=>r.y=c+base+i*paso)
    if (placa) {
      const {a,b}=tinta(t,e,rec)
      t.rect={a:Math.floor(a)-24,b:Math.ceil(b)+24,c,d:c+alto}
      t.placa=colores.fondo+'eb'
      t.color=colores.tinta
    }
    return c+alto
  }

  // El crédito va en la letra más chica admitida y lo demás sube.
  const credito=[]
  let z=zona
  if (fuente!==undefined) {
    const {size,renglones}=rec.ajustar(fuente,{ancho,nominal:piso,piso,maximo:2})
    const t={id:'fuente',desde:e.inicio,hasta:e.fin,size,maximo:2,renglones:renglones.map(texto=>({texto,x}))}
    const c=zona.y1-medidas(size,renglones.length).alto
    ubicar(t,c)
    credito.push(t)
    z={...zona,y1:c-8}
  }
  const {marcador,sello}=capas[formato](p,z,rec)
  const marcas=marcador(), sellos=sello()
  const pie=z.y1-medidas(nominal,2).alto
  const limite=Math.min(pie,...sellos.map(t=>t.rect.c))-aire
  let inicio=z.y0
  for (const t of marcas) {
    const borde=ubicar(t,t.renglones[0].y-medidas(t.size,1).base)
    inicio=Math.max(inicio,borde+aire)
  }
  const subtitulos=()=>e.subtitulos.map((s,i)=>{
    const t=capas.grupo({...s,renglones:s.renglones??1,enfasis:s.enfasis??[]},i,{x,y:z.y1,ancho,nominal,piso},rec)
    ubicar(t,z.y1-medidas(t.size,t.renglones.length).alto)
    return t
  })
  return {x,ancho,piso,vertical,inicio,limite,ubicar,marcas,subtitulos,sellos,credito}
}

export function componer(p,zona,rec) {
  const {escena:e,parametros:{titulo,lugar='arriba'}}=p
  const {x,ancho,piso,vertical,inicio,limite,ubicar,marcas,subtitulos,sellos,credito}=marco(p,zona,rec)
  const textos=[...marcas]
  if (titulo) {
    const {size,renglones}=rec.ajustar(titulo,{ancho,nominal:vertical?76:84,piso,maximo:2})
    const {alto}=medidas(size,renglones.length)
    const t={id:'titulo',desde:e.inicio,hasta:e.fin,size,maximo:2,renglones:renglones.map(texto=>({texto,x}))}
    ubicar(t,{arriba:inicio,centro:Math.round((zona.y0+zona.y1-alto)/2),abajo:limite-alto}[lugar])
    textos.push(t)
  }
  return [...textos,...subtitulos(),...sellos,...credito]
}

componer.campos={titulo:'titulo',fuente:'fuente',subtitulos:true}

const fuente={type:'string',pattern:VISIBLE}
// El crédito es opcional en los módulos de foto.
export const conCredito=m=>Object.freeze({...m,esquema:{...m.esquema,properties:{...m.esquema.properties,fuente}}})

// Entrada de un texto: sube SUBIDA píxeles y frena, en SEGUNDOS.
export const SUBIDA=24
const SEGUNDOS=0.35
export function entrada(e,fps,desde) {
  return Array.from({length:e.duracion},(_,i)=>{
    const t=Math.min(1,Math.max(0,(e.inicio+i-desde)/(fps*SEGUNDOS)))
    return Math.round(SUBIDA*(1-t)**3)
  })
}
