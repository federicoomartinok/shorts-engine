import { imagen, conFondo } from './imagen.mjs'
import { marco, entrada, conCredito } from './rotulos.mjs'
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
function cuenta({valor,prefijo='',sufijo='',decimales=0,countUp=true},e,desde,{fps,idioma}) {
  if (!countUp) return [{texto:prefijo+cifra(valor,decimales,idioma)+sufijo,desde,hasta:e.fin}]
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
  const {etiqueta,valor,detalle,lugar,en=e.inicio}=parametros
  const m=marco(p,zona,rec), {medida,colores,ancho,vertical}=m
  const dy=entrada(e,fps,en), comun={desde:en,dy}
  // La cuenta son varios textos, uno por vez. Cada fila es una altura del bloque.
  const grande={...comun,nominal:medida.valor,minimo:vertical?72:60,interlineado:1,color:colores.resaltado}
  let numeros
  if (typeof valor==='number') {
    const tramos=cuenta(parametros,e,en,linea)
    // La letra sale del más ancho y el borde derecho queda donde termina.
    const ancha=tramos.map(t=>t.texto).reduce((a,b)=>rec.anchoDe(b,medida.valor)>rec.anchoDe(a,medida.valor)?b:a)
    const {size}=m.texto('numero',ancha,{...grande,maximo:1})
    const final=rec.medir(tramos.at(-1).texto,size).width
    numeros=tramos.map((t,i)=>m.texto(i===tramos.length-1?'numero':'numero-'+i,t.texto,{...grande,nominal:size,minimo:size,maximo:1,
      desde:t.desde,hasta:t.hasta,cx:m.x+(final-rec.medir(t.texto,size).width)/2}))
  } else numeros=[m.texto('valor',valor,grande)]
  const filas=[{textos:[m.texto('etiqueta',m.mayusculas(etiqueta),{...comun,nominal:medida.etiqueta})]},{textos:m.entrar(numeros,en),antes:linea.estilo?.captions ? 30 : 16}]
  if (detalle!==undefined) filas.push({textos:[m.texto('detalle',detalle,{...comun,nominal:medida.detalle})],antes:18})
  return m.cerrar(filas,lugar)
}

componer.campos={etiqueta:'etiqueta',valor:'valor',detalle:'detalle',fuente:'fuente',subtitulos:true}

// El fondo, con los ganchos del módulo imagen. Acá en es del texto, no de un plano.
export const sobreFoto=Object.freeze({imagen:imagen.imagen,mueve:imagen.mueve,franjas:imagen.franjas,dibujar:imagen.dibujar,
  fondo:({en,...p},formato)=>imagen.fondo(p,formato)})
export const {anyOf:algunFondo,properties:foto}=conFondo

const texto={type:'string',pattern:VISIBLE}
const suelto={type:'string'}
const numero={type:'number',minimum:-1e12,maximum:1e12}
// Prefijo, sufijo y decimales son de un número: con un texto no harían nada.
const conNumero={properties:{valor:{type:'number'}}}

export const dato=conCredito({
  nombre:'dato',version:1,dibujaCapas:true,...sobreFoto,
  ejemplo:{imagen:'foto',etiqueta:'Etiqueta',valor:'Valor'},
  esquema:{type:'object',additionalProperties:false,required:['etiqueta','valor'],anyOf:algunFondo,
    dependentSchemas:{prefijo:conNumero,sufijo:conNumero,decimales:conNumero},properties:{
    ...foto,etiqueta:texto,valor:{anyOf:[numero,texto]},detalle:texto,
    prefijo:suelto,sufijo:suelto,countUp:{type:'boolean'},decimales:{type:'integer',minimum:0,maximum:3},
    lugar:{enum:['arriba','centro','abajo']},en:{ancla:true}
  }},
  componer:Object.freeze({horizontal:componer,vertical:componer})
})
