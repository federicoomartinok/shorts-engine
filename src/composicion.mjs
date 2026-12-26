// Dónde quedó cada cosa del video: las cajas de los textos y de las imágenes, escena por
// escena, para medir la composición sin mirar el MP4. Sale de la línea y no agrega nada a
// ella: va en cada línea que devuelve chequear y en el informe de renderizar.
import { FORMATOS, estiloDe } from './formatos.mjs'
import { cajas } from './texto.mjs'
import { encuadre, fuenteDe, tramos } from './fondo.mjs'

export const VERSION = 1
const CLASES = [[/^subtitulo-/,'subtitulo'],[/^fuente$/,'credito'],[/^marcador-/,'marcador'],[/^sello$/,'sello'],
  [/^titulo$/,'titulo'],[/^(numero(-\d+)?|valor)$/,'numero'],[/^etiqueta$/,'etiqueta'],[/^detalle$/,'detalle']]
const APARTE = ['subtitulo','credito','marcador','sello']
const claseDe = id=>CLASES.find(([forma])=>forma.test(id))?.[1]??'texto'

const unir = lista=>({a:Math.min(...lista.map(r=>r.a)),b:Math.max(...lista.map(r=>r.b)),
  c:Math.min(...lista.map(r=>r.c)),d:Math.max(...lista.map(r=>r.d))})
const entera = ({a,b,c,d})=>({x:Math.floor(a),y:Math.floor(c),ancho:Math.ceil(b)-Math.floor(a),alto:Math.ceil(d)-Math.floor(c)})

function texto(t,e,rec) {
  const desde=Math.max(e.inicio,t.desde), hasta=Math.min(e.fin,t.hasta), clase=claseDe(t.id)
  const en=f=>unir([...cajas(t,f,e,rec.medir,t.borde),...(t.rect ? [t.rect] : [])])
  const final=en(hasta-1), igual=r=>['a','b','c','d'].every(k=>Math.abs(r[k]-final[k])<.5)
  let quieto=desde
  const velos=(e.velos??[]).filter(v=>v.id===t.id)
  while (quieto<hasta-1 && !igual(en(quieto))) quieto++
  return {id:t.id,clase,bloque:APARTE.includes(clase) ? clase : 'principal',texto:t.renglones.map(r=>r.texto).join('\n'),
    desde,hasta,quieto,letra:t.size,renglones:t.renglones.length,contorno:t.borde??0,
    // Cuánto se apaga el fondo atrás de él, lo más que llega en la escena.
    ...(velos.length && {oscurecido:Math.max(...velos.map(v=>v.alfa))}),caja:entera(final)}
}

function imagenes(l,e,modulo,franjas) {
  const {ancho:w,alto:h}=FORMATOS[l.formato], planos=modulo.fondo?.(e.parametros,l.formato)
  if (!planos?.length) return []
  const {lista,ordenados}=tramos(planos,e)
  if (!ordenados) return []
  return lista.map(p=>{
    const {x,y,ancho,alto}=encuadre(l,fuenteDe(l,p),p,franjas)
    const a=Math.max(0,Math.round(x)), c=Math.max(0,Math.round(y)), b=Math.min(w,Math.round(x+ancho)), d=Math.min(h,Math.round(y+alto))
    const clip=p.clip!==undefined
    return {fuente:p.imagen??p.clip,tipo:clip ? 'clip' : 'imagen',modo:p.modo,desde:p.desde,hasta:p.hasta,
      ...(clip && {velocidad:p.velocidad??1}),relleno:b-a<w || d-c<h,caja:{x:a,y:c,ancho:b-a,alto:d-c}}
  })
}

// disposiciones trae los textos de cada escena; fondos, las franjas libres de cada una.
export function describir(l,modulos,rec,disposiciones,fondos,avisos=[]) {
  const {ancho,alto}=FORMATOS[l.formato], {texto:claro,resaltado,contorno}=estiloDe(l).colores
  return {version:VERSION,cuadro:{ancho,alto,fps:l.fps,cuadros:l.cuadros},zona:{...l.zona},colores:{texto:claro,resaltado,contorno},
    escenas:l.escenas.map((e,i)=>({id:e.id,desde:e.inicio,hasta:e.fin,
      textos:disposiciones[i].filter(t=>Math.min(e.fin,t.hasta)>Math.max(e.inicio,t.desde)).map(t=>texto(t,e,rec)),
      imagenes:imagenes(l,e,modulos[e.anim],fondos[i])})),
    avisos:avisos.map(({codigo,escena,mensaje,ingles})=>({codigo,...(escena!==undefined && {escena}),mensaje,ingles}))}
}
