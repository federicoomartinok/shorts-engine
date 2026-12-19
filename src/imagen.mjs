import { createCanvas } from '@napi-rs/canvas'
import { caja, escribir, trozos, VISIBLE } from './texto.mjs'
import { colores, FORMATOS } from './formatos.mjs'
import { diagnostico } from './errores.mjs'
import * as capas from './capas.mjs'

function ajuste({imagenes,formato,salida},{id,parametros:{imagen}}) {
  const {ancho,alto}=imagenes[imagen], destino=FORMATOS[formato]
  const minimo=Math.min(destino.ancho/ancho,destino.alto/alto)/2
  if (minimo>1) return diagnostico('IMAGEN_CHICA',{salida,escena:id,imagen,formato,ancho,alto,
    minAncho:Math.ceil(ancho*minimo),minAlto:Math.ceil(alto*minimo)})
}

// La línea reserva siempre el acento y el descendente, incluso sin placa.
function medidas(size,lineas) {
  const ascenso=Math.ceil(size*0.92), descenso=Math.ceil(size*0.24)
  const paso=ascenso+descenso
  return {base:ascenso+8,paso,alto:lineas*paso+16}
}

function componer(p,z,rec) {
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
      const cajas=trozos(t,t.desde,e).map(r=>caja(rec.medir(r.texto,t.size),r.x,r.y))
      t.rect={a:Math.floor(Math.min(...cajas.map(r=>r.a)))-24,b:Math.ceil(Math.max(...cajas.map(r=>r.b)))+24,
        c,d:c+alto}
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

function cuadro(foto,{width:w,height:h}) {
  const lienzo=createCanvas(w,h), ctx=lienzo.getContext('2d')
  const {width:a,height:b}=foto, escala=Math.min(w/a,h/b)
  const x=(w-a*escala)/2, y=(h-b*escala)/2
  ctx.fillStyle=colores.fondo
  ctx.fillRect(0,0,w,h)
  if (Math.max(x,y)<=1) ctx.drawImage(foto,0,0,w,h)
  else {
    // Desenfocar a 1/8 con margen de cuatro radios fuera del cuadro.
    const fondo=createCanvas(w/8,h/8), c=fondo.getContext('2d')
    const k=Math.max((w/8+32)/a,(h/8+32)/b)
    c.filter='blur(4px)'
    c.drawImage(foto,(w/8-a*k)/2,(h/8-b*k)/2,a*k,b*k)
    c.filter='none'
    c.globalCompositeOperation='source-atop'
    c.fillStyle='rgba(0,0,0,0.45)'
    c.fillRect(0,0,fondo.width,fondo.height)
    ctx.drawImage(fondo,0,0,w,h)
    ctx.drawImage(foto,x,y,a*escala,b*escala)
  }
  return lienzo
}

componer.campos={titulo:'titulo',subtitulos:true}

export const imagen=Object.freeze({
  nombre:'imagen',version:1,dibujaCapas:true,imagen:p=>p.imagen,ejemplo:{imagen:'foto'},
  esquema:{type:'object',additionalProperties:false,required:['imagen'],properties:{
    imagen:{type:'string',pattern:VISIBLE},titulo:{type:'string',pattern:VISIBLE},
    lugar:{enum:['arriba','centro','abajo']},placa:{type:'boolean'}
  }},
  ajuste,
  componer:{horizontal:componer,vertical:componer},
  dibujar(ctx,f,textos,{escena,imagen,cache}) {
    cache.cuadro??=cuadro(imagen,ctx.canvas)
    ctx.drawImage(cache.cuadro,0,0)
    for (const t of textos) escribir(ctx,t,f,escena)
  }
})
