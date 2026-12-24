// El fondo de una escena: una lista de planos, cada uno una foto o un tramo de
// clip. El motor lo dibuja en cada cuadro, debajo de lo que pone el módulo.
import { createCanvas, ImageData } from '@napi-rs/canvas'
import { estiloDe, FORMATOS } from './formatos.mjs'
import { diagnostico } from './errores.mjs'
import { abrirImagen } from './imagenes.mjs'
import { abrir } from './clip.mjs'

// Sin los restos de la cuenta, tocar un borde no es pasarse.
const px=v=>Math.round(v*1e6)/1e6
const adentro=(desde,largo)=>desde>=0 && largo>0 && desde+largo<=1+1e-9
const valida=r=>adentro(r.x,r.ancho) && adentro(r.y,r.alto)
const ENTERO={x:0,y:0,ancho:1,alto:1}

// Cuándo se ve cada plano, en cuadros. El primero empieza con la escena. Los
// demás, donde dice su en; si ninguno lo dice, se reparten la escena en partes
// iguales.
export function tramos(planos,e) {
  const largo=e.fin-e.inicio, n=planos.length
  const conTiempo=planos.slice(1).filter(p=>p.en!==undefined).length
  const desde=planos.map((p,i)=>!i ? e.inicio : conTiempo ? p.en : e.inicio+Math.round(i*largo/n))
  const lista=planos.map((p,i)=>({...p,desde:desde[i],hasta:desde[i+1]??e.fin}))
  const ordenados=planos[0].en===undefined && (!conTiempo || conTiempo===n-1) &&
    lista.every(p=>p.desde<p.hasta)
  return {lista,ordenados}
}

// La parte de la fuente que se usa, en píxeles enteros.
function parte(fuente,recorte=ENTERO) {
  const x=Math.round(fuente.ancho*recorte.x), y=Math.round(fuente.alto*recorte.y)
  return {x,y,w:Math.max(1,Math.round(fuente.ancho*recorte.ancho)),h:Math.max(1,Math.round(fuente.alto*recorte.alto))}
}

// Dónde cae la fuente en el cuadro y dónde la región, en píxeles. Es la única
// cuenta: la usan el dibujo y el chequeo. franjas da los lugares libres de texto.
export function encuadre({formato,zona},fuente,plano,franjas) {
  const {ancho:w,alto:h}=FORMATOS[formato]
  const {modo,proteger:r,recorte,centro}=plano
  const corte=recorte ? parte(fuente,recorte) : {x:0,y:0,w:fuente.ancho,h:fuente.alto}
  const a=corte.w, b=corte.h
  const llena=modo==='llena', escala=(llena?Math.max:Math.min)(w/a,h/b)
  let ancho=a*escala, alto=b*escala, x=(w-ancho)/2, y=(h-alto)/2
  const vertical=y=>({c:y+r.y*alto,d:y+(r.y+r.alto)*alto})
  if (!llena && Math.max(x,y)<=1) [x,y,ancho,alto]=[0,0,w,h]
  // Sin despegar la fuente de los bordes del cuadro.
  const correr=(centro,parte,largo,total)=>Math.min(0,Math.max(total-largo,centro-parte*largo))
  if (llena && r) {
    x=correr((zona.x0+zona.x1)/2,r.x+r.ancho/2,ancho,w)
    // La franja más grande donde entra. Si no entra en ninguna, la más grande.
    const lugares=franjas().map(({c,d})=>({c,d,y:correr((c+d)/2,r.y+r.alto/2,alto,h)}))
    const entra=l=>vertical(l.y).c>=l.c-1e-6 && vertical(l.y).d<=l.d+1e-6
    y=(lugares.find(entra)??lugares[0]).y
  } else if (llena && centro) {
    x=correr(w/2,centro.x??.5,ancho,w)
    y=correr(h/2,centro.y??.5,alto,h)
  }
  const nombre=plano.imagen??plano.clip
  const region=r && valida(r) ? {a:px(x+r.x*ancho),b:px(x+(r.x+r.ancho)*ancho),
    c:px(vertical(y).c),d:px(vertical(y).d),imagen:nombre,modo} : undefined
  return {x,y,ancho,alto,escala,region,corte:recorte && corte}
}

// Un clip llega del decodificador ya escalado y recortado a lo que se ve: su
// lugar va en píxeles enteros y nunca deja un borde sin cubrir.
function entero({x,y,ancho,alto},{ancho:w,alto:h},llena) {
  const redondo=llena ? Math.ceil : Math.round
  const pw=Math.max(1,redondo(ancho)), ph=Math.max(1,redondo(alto))
  const px=llena ? Math.min(0,Math.max(w-pw,Math.round(x))) : Math.round(x)
  const py=llena ? Math.min(0,Math.max(h-ph,Math.round(y))) : Math.round(y)
  const ventana={x:Math.max(0,-px),y:Math.max(0,-py)}
  ventana.w=Math.min(pw-ventana.x,w-Math.max(0,px))
  ventana.h=Math.min(ph-ventana.y,h-Math.max(0,py))
  return {x:px,y:py,ancho:pw,alto:ph,ventana}
}

// La fuente en su lugar. Si no cubre el cuadro, detrás va ella misma desenfocada.
export function cuadro(foto,{width:w,height:h},{x,y,ancho,alto,corte},color=estiloDe({}).colores.fondo) {
  const lienzo=createCanvas(w,h), ctx=lienzo.getContext('2d')
  const origen=corte ? [corte.x,corte.y,corte.w,corte.h] : [0,0,foto.width,foto.height]
  const [,,a,b]=origen
  ctx.fillStyle=color
  ctx.fillRect(0,0,w,h)
  if (Math.max(x,y)>0) {
    // Desenfocar a 1/8 con margen de cuatro radios fuera del cuadro.
    const fondo=createCanvas(w/8,h/8), c=fondo.getContext('2d')
    const k=Math.max((w/8+32)/a,(h/8+32)/b)
    c.filter='blur(4px)'
    if (corte) c.drawImage(foto,...origen,(w/8-a*k)/2,(h/8-b*k)/2,a*k,b*k)
    else c.drawImage(foto,(w/8-a*k)/2,(h/8-b*k)/2,a*k,b*k)
    c.filter='none'
    c.globalCompositeOperation='source-atop'
    c.fillStyle='rgba(0,0,0,0.45)'
    c.fillRect(0,0,fondo.width,fondo.height)
    ctx.drawImage(fondo,0,0,w,h)
  }
  if (corte) ctx.drawImage(foto,...origen,x,y,ancho,alto)
  else ctx.drawImage(foto,x,y,ancho,alto)
  return lienzo
}

// El golpe de entrada: el plano llega un poco agrandado y vuelve a su tamaño,
// rápido al principio. Corte seco, sin mezclar con el plano anterior.
export const GOLPE={escala:0.08,segundos:0.3}
export function agrandado(p,f,fps) {
  const n=Math.round(GOLPE.segundos*fps), k=f-p.desde
  return p.transicion==='golpe' && k<n ? 1+GOLPE.escala*(1-k/n)**3 : 1
}

const fuenteDe=(linea,p)=>p.clip!==undefined ? linea.clips?.[p.clip] : linea.imagenes?.[p.imagen]

// Los segundos de clip que usa un plano de n cuadros.
const usa=(p,n,fps)=>(p.inicio??0)+n*(p.velocidad??1)/fps

// Lo que el guion tiene que corregir en el fondo de una escena.
export function ajuste(linea,e,planos,franjas) {
  const {formato,salida,fps}=linea, problemas=[]
  const {lista,ordenados}=tramos(planos,e)
  if (!ordenados) return [diagnostico('PLANOS_DESORDENADOS',{salida,escena:e.id})]
  for (const p of lista) {
    const fuente=fuenteDe(linea,p), nombre=p.clip??p.imagen
    const datos={salida,escena:e.id,formato,...(p.clip!==undefined ? {clip:nombre} : {imagen:nombre})}
    const {escala}=encuadre(linea,fuente,p,franjas)
    const minimo=escala/2, {w,h}=parte(fuente,p.recorte)
    if (minimo>1) problemas.push(diagnostico(p.clip!==undefined?'CLIP_CHICO':'IMAGEN_CHICA',{...datos,ancho:w,alto:h,
      minAncho:Math.ceil(px(w*minimo)),minAlto:Math.ceil(px(h*minimo))}))
    if (p.proteger ? !valida(p.proteger) : p.modo==='llena' && !p.centro && p.clip===undefined)
      problemas.push(diagnostico(p.proteger?'REGION_INVALIDA':'REGION_FALTA',{...datos,imagen:nombre}))
    if (p.recorte && !valida(p.recorte)) problemas.push(diagnostico('RECORTE_INVALIDO',datos))
    if (p.clip!==undefined) {
      // El plano tiene que empezar a más tardar en el último cuadro. Con el final
      // congelado alcanza con eso.
      const tarde=(p.inicio??0)>fuente.ultimo
      const hace=usa(p,tarde || p.final==='congelar' ? 0 : p.hasta-p.desde-1,fps)
      if (tarde || p.final!=='congelar' && hace>fuente.duracion) problemas.push(diagnostico('CLIP_CORTO',{...datos,
        segundos:hace.toFixed(2),duracion:fuente.duracion.toFixed(2),...(tarde && {ultimo:fuente.ultimo.toFixed(2)})}))
    }
  }
  return problemas
}

// El fondo de una escena ya compilada. preparar deja listo el cuadro f (abre la
// foto o lee el clip hasta ahí) y dibujar lo pone en el lienzo.
export function crear(linea,e,planos,franjas) {
  const {ancho:w,alto:h}=FORMATOS[linea.formato]
  const {lista}=tramos(planos,e), {fondo:color}=estiloDe(linea).colores
  const estados=lista.map(p=>{
    const fuente=fuenteDe(linea,p), lugar=encuadre(linea,fuente,p,franjas)
    return {p,fuente,lugar}
  })
  const en=f=>estados.find(s=>s.p.desde<=f && f<s.p.hasta)
  // Hasta cuántos cuadros se leen de corrido antes de volver a abrir más adelante.
  const SALTO=30

  let anterior
  async function preparar(f) {
    const s=en(f)
    // Un solo FFmpeg abierto por escena: al cambiar de plano se cierra el del anterior.
    if (anterior!==s) await anterior?.lector?.cerrar()
    anterior=s
    if (!s) return
    if (s.p.clip===undefined) {
      s.foto??=await abrirImagen(s.fuente)
      return
    }
    const k=f-s.p.desde, llena=s.p.modo==='llena'
    s.sitio??=entero(s.lugar,{ancho:w,alto:h},llena)
    if (s.listo===k) return
    if (!s.lector || s.lector.cerrado || k<s.leidos || k-s.leidos>SALTO) {
      await s.lector?.cerrar()
      const {velocidad=1,inicio=0}=s.p, {sitio}=s
      s.lector=abrir(s.fuente,{inicio,salto:k,velocidad,fps:linea.fps,
        recorte:s.p.recorte && parte(s.fuente,s.p.recorte),ancho:sitio.ancho,alto:sitio.alto,
        ventana:sitio.ventana,cuadros:s.p.hasta-s.p.desde-k})
      s.leidos=k
    }
    let bytes
    while (s.leidos<=k) {
      bytes=await s.lector.siguiente()
      s.leidos++
    }
    const {ventana}=s.sitio
    s.vista??=createCanvas(ventana.w,ventana.h)
    s.vista.getContext('2d').putImageData(new ImageData(
      new Uint8ClampedArray(bytes.buffer,bytes.byteOffset,bytes.length),ventana.w,ventana.h),0,0)
    s.listo=k
    if (s.leidos===s.p.hasta-s.p.desde) await s.lector.cerrar()
  }

  function dibujar(ctx,f) {
    const s=en(f)
    if (!s) return
    const k=agrandado(s.p,f,linea.fps)
    if (k===1) return poner(ctx,s)
    ctx.save()
    ctx.imageSmoothingQuality='high'
    ctx.translate(w/2,h/2)
    ctx.scale(k,k)
    ctx.translate(-w/2,-h/2)
    poner(ctx,s)
    ctx.restore()
  }

  function poner(ctx,s) {
    if (s.p.clip===undefined) {
      if (s.foto) ctx.drawImage(s.cuadro??=cuadro(s.foto,ctx.canvas,s.lugar,color),0,0)
    } else if (s.vista) {
      const {x,y,ancho,alto,ventana}=s.sitio
      if (ventana.w===w && ventana.h===h) ctx.drawImage(s.vista,0,0)
      else ctx.drawImage(cuadro(s.vista,ctx.canvas,{x,y,ancho,alto},color),0,0)
    }
  }

  return {preparar,dibujar,region:f=>en(f)?.lugar.region,clips:lista.some(p=>p.clip!==undefined),
    abiertos:()=>estados.filter(s=>s.lector && !s.lector.cerrado).length,
    // Espera a que termine cada FFmpeg: recién ahí suelta el archivo del clip.
    cerrar:()=>Promise.all(estados.map(s=>s.lector?.cerrar()))}
}
