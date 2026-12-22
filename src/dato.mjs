import { imagen } from './imagen.mjs'
import { marco, medidas, entrada, conCredito, SUBIDA } from './rotulos.mjs'
import { colores } from './formatos.mjs'
import { VISIBLE } from './texto.mjs'

// Lo que dura la cuenta, como mucho. En una escena corta usa la mitad de lo que
// queda, para que el número también se pueda leer quieto.
const CUENTA=0.9

// Los miles y decimales siguen el idioma del guion.
export function cifra(n,decimales,idioma='es') {
  const [miles,coma]=idioma==='en'?[',','.']:['.',',']
  const [entero,resto]=Math.abs(n).toFixed(decimales).split('.')
  const signo=n<0 && Number(n.toFixed(decimales))!==0 ? '-' : ''
  return signo+entero.replace(/\B(?=(\d{3})+$)/g,miles)+(resto?coma+resto:'')
}

// Lo que muestra el número en cada tramo de la cuenta. El último es el final.
function cuenta({valor,prefijo='',sufijo='',decimales=0},e,desde,{fps,idioma}) {
  const cuadros=Math.max(1,Math.round(Math.min(CUENTA*fps,(e.fin-desde)/2)))
  const tramos=[]
  for (let i=0;i<=cuadros;i++) {
    const texto=prefijo+cifra(valor*(1-(1-i/cuadros)**3),decimales,idioma)+sufijo
    if (tramos.at(-1)?.texto!==texto) tramos.push({texto,desde:desde+i})
  }
  return tramos.map((t,i)=>({...t,hasta:tramos[i+1]?.desde??e.fin}))
}

function componer(p,zona,rec) {
  const {parametros,escena:e,fps,linea}=p
  const {etiqueta,valor,detalle,lugar='arriba',en=e.inicio}=parametros
  const m=marco(p,zona,rec), {x,ancho,piso,vertical}=m
  const dy=entrada(e,fps,en)
  const texto=(id,renglones,size,maximo,desde=en,hasta=e.fin)=>
    ({id,desde,hasta,size,maximo,dy,renglones:renglones.map(([texto,cx=x])=>({texto,x:cx}))})
  function ajustado(id,contenido,nominal,minimo=piso) {
    const {size,renglones}=rec.ajustar(contenido,{ancho,nominal,piso:minimo,maximo:2})
    return texto(id,renglones.map(r=>[r]),size,2)
  }
  const grande={nominal:vertical?168:132,piso:vertical?72:60}
  // Cada fila es un renglón del bloque. La cuenta son varios textos, uno por vez.
  const filas=[[ajustado('etiqueta',etiqueta,vertical?44:36)]]
  if (typeof valor==='number') {
    const tramos=cuenta(parametros,e,en,linea)
    // La letra sale del más ancho y el borde derecho queda donde termina.
    const ancha=tramos.map(t=>t.texto).reduce((a,b)=>rec.anchoDe(b,grande.nominal)>rec.anchoDe(a,grande.nominal)?b:a)
    const {size}=rec.ajustar(ancha,{ancho,...grande})
    const final=rec.medir(tramos.at(-1).texto,size).width
    filas.push(tramos.map((t,i)=>texto(i===tramos.length-1?'numero':'numero-'+i,
      [[t.texto,x+(final-rec.medir(t.texto,size).width)/2]],size,1,t.desde,t.hasta)))
  } else filas.push([ajustado('valor',valor,grande.nominal,grande.piso)])
  if (detalle!==undefined) filas.push([ajustado('detalle',detalle,vertical?56:44)])

  // Cada fila deja abajo el lugar desde donde sube su texto.
  const aire=SUBIDA-8
  const altos=filas.map(([t])=>medidas(t.size,t.renglones.length).alto+aire)
  const alto=altos.reduce((a,b)=>a+b,aire)
  let c={arriba:m.inicio,centro:Math.round((zona.y0+zona.y1-alto)/2),abajo:m.limite-alto}[lugar]
  filas.forEach((fila,i)=>{
    for (const t of fila) m.ubicar(t,c+(i?0:aire))
    const d=c+altos[i]+(i?0:aire)
    for (const t of fila) Object.assign(t.rect,{c,d})
    c=d
  })
  // Un solo bloque: todas las filas con el ancho de la más ancha.
  const bloque=filas.flat()
  const medio=Math.max(...bloque.map(t=>Math.max(x-t.rect.a,t.rect.b-x)))
  for (const t of bloque) Object.assign(t.rect,{a:x-medio,b:x+medio})
  filas[0][0].color=colores.enfasis
  return [...m.marcas,...bloque,...m.subtitulos(),...m.sellos,...m.credito]
}

componer.campos={etiqueta:'etiqueta',valor:'valor',detalle:'detalle',fuente:'fuente',subtitulos:true}

// La foto de fondo, con los ganchos del módulo imagen.
export const sobreFoto=Object.freeze({imagen:imagen.imagen,ajuste:imagen.ajuste,region:imagen.region,dibujar:imagen.dibujar})
const {modo,proteger,vertical,horizontal}=imagen.esquema.properties
export const foto={imagen:imagen.esquema.properties.imagen,modo,proteger,vertical,horizontal}

const texto={type:'string',pattern:VISIBLE}
const suelto={type:'string'}
const numero={type:'number',minimum:-1e12,maximum:1e12}
// Prefijo, sufijo y decimales son de un número: con un texto no harían nada.
const conNumero={properties:{valor:{type:'number'}}}

export const dato=conCredito({
  nombre:'dato',version:1,dibujaCapas:true,...sobreFoto,
  ejemplo:{imagen:'foto',etiqueta:'Etiqueta',valor:'Valor'},
  esquema:{type:'object',additionalProperties:false,required:['imagen','etiqueta','valor'],
    dependentSchemas:{prefijo:conNumero,sufijo:conNumero,decimales:conNumero},properties:{
    ...foto,etiqueta:texto,valor:{anyOf:[numero,texto]},detalle:texto,
    prefijo:suelto,sufijo:suelto,decimales:{type:'integer',minimum:0,maximum:3},
    lugar:{enum:['arriba','centro','abajo']},en:{ancla:true}
  }},
  componer:Object.freeze({horizontal:componer,vertical:componer})
})
