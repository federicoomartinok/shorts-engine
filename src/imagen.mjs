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

function componer(p,z,rec) {
  const {linea:{formato},escena:e,parametros:{titulo,lugar='arriba',placa=true}}=p
  const {marcador,sello}=capas[formato](p,z,rec)
  const vertical=formato==='vertical', piso=FORMATOS[formato].minimo
  const x=Math.round((z.x0+z.x1)/2), ancho=2*Math.min(x-z.x0,z.x1-x)-40
  const textos=marcador()
  if (titulo) {
    const {size,renglones,pasos}=rec.ajustar(titulo,{ancho,nominal:vertical?76:84,piso,maximo:2})
    const altura={arriba:0.31,centro:0.5,abajo:0.74}[lugar]
    let y=Math.round(z.y0+(z.y1-z.y0)*altura+size*0.34-pasos.reduce((a,b)=>a+b,0)/2)
    textos.push({id:'titulo',desde:e.inicio,hasta:e.fin,size,maximo:2,
      renglones:renglones.map((texto,i)=>({texto,x,y:y+=pasos[i-1]??0}))})
  }
  e.subtitulos.forEach((s,i)=>textos.push(capas.grupo({...s,renglones:s.renglones??1,enfasis:s.enfasis??[]},
    i,{x,y:z.y1-48,ancho,nominal:vertical?58:48,piso},rec)))
  if (placa) for (const t of textos) {
    const cajas=trozos(t,t.desde,e).map(r=>caja(rec.medir(r.texto,t.size),r.x,r.y))
    t.rect={a:Math.floor(Math.min(...cajas.map(r=>r.a)))-18,b:Math.ceil(Math.max(...cajas.map(r=>r.b)))+18,
      c:Math.floor(Math.min(...cajas.map(r=>r.c)))-12,d:Math.ceil(Math.max(...cajas.map(r=>r.d)))+12}
    t.placa=colores.fondo+'eb'
    t.color=colores.tinta
  }
  return [...textos,...sello()]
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
