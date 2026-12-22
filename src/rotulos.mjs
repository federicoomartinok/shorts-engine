import { caja, trozos } from './texto.mjs'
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

export function componer(p,z,rec) {
  const {linea:{formato},escena:e,parametros:{titulo,lugar='arriba',placa=true}}=p
  const {marcador,sello}=capas[formato](p,z,rec)
  const vertical=formato==='vertical', piso=FORMATOS[formato].minimo
  const x=Math.round((z.x0+z.x1)/2), ancho=2*Math.min(x-z.x0,z.x1-x)-48
  const nominal=vertical?72:60, aire=16
  const textos=marcador(), sellos=sello()
  const pie=z.y1-medidas(nominal,2).alto
  const limite=Math.min(pie,...sellos.map(t=>t.rect.c))
  let inicio=z.y0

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

  for (const t of textos) {
    const borde=ubicar(t,t.renglones[0].y-medidas(t.size,1).base)
    inicio=Math.max(inicio,borde+aire)
  }
  if (titulo) {
    const {size,renglones}=rec.ajustar(titulo,{ancho,nominal:vertical?76:84,piso,maximo:2})
    const {alto}=medidas(size,renglones.length)
    const t={id:'titulo',desde:e.inicio,hasta:e.fin,size,maximo:2,renglones:renglones.map(texto=>({texto,x}))}
    ubicar(t,{arriba:inicio,centro:Math.round((z.y0+z.y1-alto)/2),abajo:limite-aire-alto}[lugar])
    textos.push(t)
  }
  e.subtitulos.forEach((s,i)=>{
    const t=capas.grupo({...s,renglones:s.renglones??1,enfasis:s.enfasis??[]},i,{x,y:z.y1,ancho,nominal,piso},rec)
    ubicar(t,z.y1-medidas(t.size,t.renglones.length).alto)
    textos.push(t)
  })
  return [...textos,...sellos]
}

componer.campos={titulo:'titulo',subtitulos:true}
