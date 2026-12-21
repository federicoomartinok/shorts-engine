import { createCanvas } from '@napi-rs/canvas'
import { caja, escribir, trozos, VISIBLE } from './texto.mjs'
import { colores, FORMATOS } from './formatos.mjs'
import { diagnostico } from './errores.mjs'
import * as capas from './capas.mjs'

// Otra foto no hereda modo ni proteger: eran de la primera.
function eleccion(p,formato) {
  const propia=p[formato]??{}
  const otra=propia.imagen!==undefined && propia.imagen!==p.imagen
  return {modo:'entera',...(otra?{}:p),...propia}
}

// Sin los restos de la cuenta, tocar un borde no es pasarse.
const px=v=>Math.round(v*1e6)/1e6
const adentro=(desde,largo)=>desde>=0 && largo>0 && desde+largo<=1+1e-9
const valida=r=>adentro(r.x,r.ancho) && adentro(r.y,r.alto)

// Lo que ocupa la tinta de un texto.
function tinta(t,e,rec) {
  const cajas=trozos(t,t.desde,e).map(r=>caja(rec.medir(r.texto,t.size),r.x,r.y))
  const borde=(k,f)=>f(...cajas.map(r=>r[k]))
  return {a:borde('a',Math.min),b:borde('b',Math.max),c:borde('c',Math.min),d:borde('d',Math.max)}
}

// Las franjas de la zona sin textos en toda la escena, de mayor a menor.
function franjas(textos,{y0,y1},e,rec) {
  const lista=[]
  let c=y0
  for (const t of [...textos.map(t=>t.rect??tinta(t,e,rec)).sort((p,q)=>p.c-q.c),{c:y1,d:y1}]) {
    lista.push({c,d:t.c})
    c=Math.max(c,t.d)
  }
  return lista.sort((p,q)=>q.d-q.c-p.d+p.c)
}

// Dónde cae la foto en el cuadro y dónde la región, en píxeles. Es la única
// cuenta: la usan el dibujo y el chequeo.
function encuadre({formato,zona,imagenes},e,textos,rec) {
  const {ancho:w,alto:h}=FORMATOS[formato]
  const {imagen,modo,proteger:r}=eleccion(e.parametros,formato)
  const {ancho:a,alto:b}=imagenes[imagen]
  const llena=modo==='llena', escala=(llena?Math.max:Math.min)(w/a,h/b)
  let ancho=a*escala, alto=b*escala, x=(w-ancho)/2, y=(h-alto)/2
  const vertical=y=>({c:y+r.y*alto,d:y+(r.y+r.alto)*alto})
  if (!llena && Math.max(x,y)<=1) [x,y,ancho,alto]=[0,0,w,h]
  if (llena && r) {
    // Centrar la región sin despegar la foto de los bordes del cuadro.
    const correr=(centro,parte,largo,total)=>Math.min(0,Math.max(total-largo,centro-parte*largo))
    x=correr((zona.x0+zona.x1)/2,r.x+r.ancho/2,ancho,w)
    // La franja más grande donde entra. Si no entra en ninguna, la más grande.
    const lugares=franjas(textos,zona,e,rec).map(({c,d})=>({c,d,y:correr((c+d)/2,r.y+r.alto/2,alto,h)}))
    const entra=l=>vertical(l.y).c>=l.c-1e-6 && vertical(l.y).d<=l.d+1e-6
    y=(lugares.find(entra)??lugares[0]).y
  }
  const region=r && valida(r) ? {a:px(x+r.x*ancho),b:px(x+(r.x+r.ancho)*ancho),
    c:px(vertical(y).c),d:px(vertical(y).d),imagen,modo} : undefined
  return {x,y,ancho,alto,escala,region}
}

function ajuste(linea,e,textos,rec) {
  const {formato,salida,imagenes}=linea, {imagen,modo,proteger}=eleccion(e.parametros,formato)
  const datos={salida,escena:e.id,imagen,formato}, {ancho,alto}=imagenes[imagen], problemas=[]
  const minimo=encuadre(linea,e,textos,rec).escala/2
  if (minimo>1) problemas.push(diagnostico('IMAGEN_CHICA',{...datos,ancho,alto,
    minAncho:Math.ceil(px(ancho*minimo)),minAlto:Math.ceil(px(alto*minimo))}))
  if (proteger ? !valida(proteger) : modo==='llena')
    problemas.push(diagnostico(proteger?'REGION_INVALIDA':'REGION_FALTA',datos))
  return problemas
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

function cuadro(foto,{width:w,height:h},{x,y,ancho,alto}) {
  const lienzo=createCanvas(w,h), ctx=lienzo.getContext('2d')
  const {width:a,height:b}=foto
  ctx.fillStyle=colores.fondo
  ctx.fillRect(0,0,w,h)
  if (Math.max(x,y)>0) {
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
  }
  ctx.drawImage(foto,x,y,ancho,alto)
  return lienzo
}

const encuadres={
  imagen:{type:'string',pattern:VISIBLE},modo:{enum:['entera','llena']},
  proteger:{type:'object',additionalProperties:false,required:['x','y','ancho','alto'],properties:{
    x:{type:'number'},y:{type:'number'},ancho:{type:'number'},alto:{type:'number'}}}
}
const propio={type:'object',additionalProperties:false,properties:encuadres}

componer.campos={titulo:'titulo',subtitulos:true}

export const imagen=Object.freeze({
  nombre:'imagen',version:1,dibujaCapas:true,imagen:(p,formato)=>eleccion(p,formato).imagen,ejemplo:{imagen:'foto'},
  esquema:{type:'object',additionalProperties:false,required:['imagen'],properties:{
    ...encuadres,vertical:propio,horizontal:propio,titulo:{type:'string',pattern:VISIBLE},
    lugar:{enum:['arriba','centro','abajo']},placa:{type:'boolean'}
  }},
  ajuste,
  // Por ahora la foto está quieta y todos los cuadros dan lo mismo.
  region:(f,textos,{linea,escena,rec})=>encuadre(linea,escena,textos,rec).region,
  componer:{horizontal:componer,vertical:componer},
  dibujar(ctx,f,textos,{escena,linea,rec,imagen,cache}) {
    cache.cuadro??=cuadro(imagen,ctx.canvas,encuadre(linea,escena,textos,rec))
    ctx.drawImage(cache.cuadro,0,0)
    for (const t of textos) escribir(ctx,t,f,escena)
  }
})
