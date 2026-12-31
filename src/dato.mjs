import { imagen, conFondo } from './imagen.mjs'
import { marco, entrada, conCredito } from './rotulos.mjs'
import { guiarNumero } from './guia.mjs'
import { VISIBLE, cajas } from './texto.mjs'
import { decimalesDe } from './numeros.mjs'

// Lo que dura la cuenta, como mucho. En una escena corta usa la mitad de lo que
// queda, para que el número también se pueda leer quieto.
const CUENTA=0.9

// Lo más que se corre un paso para entrar en la zona, como parte del tamaño de la
// letra: unos 5 px en un número de 250. Más se ve como un salto de costado.
const CORRIMIENTO=0.02

// Los miles y decimales siguen el idioma del guion.
export function cifra(n,decimales,idioma='es') {
  const [miles,coma]=idioma==='en'?[',','.']:['.',',']
  const [entero,resto]=Math.abs(n).toFixed(decimales).split('.')
  const signo=n<0 && Number(n.toFixed(decimales))!==0 ? '-' : ''
  return signo+entero.replace(/\B(?=(\d{3})+$)/g,miles)+(resto?coma+resto:'')
}

// Desde dónde cuenta: el primer número con las mismas cifras que el final, así el
// texto no cambia de largo ni de lugar. Con una sola cifra, desde cero.
function origen(valor,decimales) {
  const cifras=Math.abs(valor).toFixed(decimales).split('.')[0].length
  return cifras>1 ? Math.sign(valor)*10**(cifras-1) : 0
}

// Lo que muestra el número en cada tramo. El último es el final, y sin contar es el
// único. La cuenta termina antes de que la voz empiece a decirlo.
function cuenta(parametros,e,{desde,hasta},{fps,idioma}) {
  const {valor,prefijo='',sufijo='',contar}=parametros, decimales=decimalesDe(parametros)
  const primero=origen(valor,decimales)
  const cuadros=contar ? Math.round(Math.min(CUENTA*fps,e.tiempos?.cuenta===undefined ? (hasta-desde)/2 : e.tiempos.cuenta-desde)) : 0
  const tramos=[]
  for (let i=0;i<=cuadros;i++) {
    const texto=prefijo+cifra(i===cuadros ? valor : valor+(primero-valor)*(1-i/cuadros)**3,decimales,idioma)+sufijo
    if (tramos.at(-1)?.texto!==texto) tramos.push({texto,desde:desde+i})
  }
  return tramos.map((t,i)=>({...t,hasta:tramos[i+1]?.desde??hasta}))
}

function componer(p,zona,rec) {
  const {parametros,escena:e,fps,linea}=p
  const {etiqueta,valor,detalle,lugar}=parametros
  // Cuándo se ve lo decide la voz (src/guia.mjs), salvo que el guion escriba en. La
  // etiqueta, el número y el detalle entran y salen juntos.
  const en=e.tiempos?.entra??parametros.en??e.inicio, hasta=Math.min(e.fin,e.tiempos?.sale??e.fin)
  const m=marco(p,zona,rec), {medida,colores,ancho,vertical}=m
  const dy=entrada(e,fps,en), comun={desde:en,hasta,dy}
  const antes=30, arriba={textos:[m.texto('etiqueta',m.mayusculas(etiqueta),{...comun,nominal:medida.etiqueta})]}
  const abajo=detalle===undefined ? [] : [{textos:[m.texto('detalle',detalle,{...comun,nominal:medida.detalle})],antes:28}]
  // La cuenta son varios textos, uno por vez. Cada fila es una altura del bloque.
  const grande={...comun,nominal:medida.valor,minimo:vertical?72:60,interlineado:1,color:colores.resaltado,
    alto:m.sobra([arriba,...abajo],{antes,desde:en,hasta})}
  // Cuánto correr un número para que su tinta quede en la zona, medida como la ve el
  // chequeo en su último cuadro, que es el de la letra más grande.
  const corrida=t=>{
    const f=t.hasta-1, {a,b}=cajas(t,f,e,rec.medir,t.borde)[0], escala=t.golpe?.escalas[f-e.inicio]??1
    if (b>zona.x1) return Math.floor((zona.x1-b)/escala)
    return a<zona.x0 ? Math.ceil((zona.x0-a)/escala) : 0
  }
  let puestos
  if (typeof valor==='number') {
    const tramos=cuenta(parametros,e,{desde:en,hasta},linea)
    // La letra sale del más ancho y el borde derecho queda donde termina.
    const ancha=tramos.map(t=>t.texto).reduce((a,b)=>rec.anchoDe(b,medida.valor)>rec.anchoDe(a,medida.valor)?b:a)
    const armar=(id,texto,nominal,otros)=>m.texto(id,texto,{...grande,nominal,minimo:nominal,maximo:1,...otros})
    const ultimo=tramos.at(-1), fin=ultimo.texto
    let {size}=m.texto('numero',ancha,{...grande,maximo:1})
    // La tinta no crece igual que la letra: la del más ancho puede dejar afuera al
    // final. Entonces va la que tendría sin contar.
    if (corrida(m.entrar([armar('numero',fin,size,{desde:ultimo.desde,hasta})],en)[0]))
      size=Math.min(size,m.texto('numero',fin,{...grande,maximo:1}).size)
    const cuentaDe=size=>{
      const final=rec.medir(fin,size).width
      return m.entrar(tramos.map((t,i)=>armar(i===tramos.length-1?'numero':'numero-'+i,t.texto,size,
        {desde:t.desde,hasta:t.hasta,cx:m.x+(final-rec.medir(t.texto,size).width)/2})),en)
    }
    // Si un paso tiene que correrse mucho, o ni corrido entra, va más chica la letra de
    // toda la cuenta. En la más chica que se admite, se corre lo que haga falta.
    const noAlcanza=t=>{
      const dx=corrida(t)
      if (!dx || Math.abs(dx)>CORRIMIENTO*size) return !!dx
      const r=t.renglones[0], x=r.x
      r.x+=dx
      const falta=corrida(t)
      r.x=x
      return !!falta
    }
    puestos=cuentaDe(size)
    while (size>grande.minimo && puestos.slice(0,-1).some(noAlcanza)) puestos=cuentaDe(--size)
  } else puestos=m.entrar([m.texto('valor',valor,grande)],en)
  // La tinta de un paso puede llegar más lejos que la del final y salirse por un lado:
  // solo ese se corre, lo justo. El final queda donde va sin contar.
  for (const t of puestos.slice(0,-1)) t.renglones[0].x+=corrida(t)
  return m.cerrar([arriba,{textos:puestos,antes},...abajo],lugar)
}

componer.campos={etiqueta:'etiqueta',valor:'valor',detalle:'detalle',fuente:'fuente',subtitulos:true}

// El fondo, con los ganchos del módulo imagen. Acá en es del texto, no de un plano.
export const sobreFondo=Object.freeze({imagen:imagen.imagen,mueve:imagen.mueve,franjas:imagen.franjas,dibujar:imagen.dibujar,
  fondo:({en,...p},formato)=>imagen.fondo(p,formato)})

const texto={type:'string',pattern:VISIBLE}
const suelto={type:'string'}
const numero={type:'number',minimum:-1e12,maximum:1e12}
// Prefijo, sufijo, decimales y contar son de un número: con un texto no harían nada.
const conNumero={properties:{valor:{type:'number'}}}

export const dato=conCredito({
  nombre:'dato',version:1,dibujaCapas:true,...sobreFondo,guiar:guiarNumero,
  ejemplo:{imagen:'foto',etiqueta:'Etiqueta',valor:'Valor'},
  esquema:{type:'object',additionalProperties:false,required:['etiqueta','valor'],anyOf:conFondo.anyOf,
    dependentSchemas:{prefijo:conNumero,sufijo:conNumero,decimales:conNumero,contar:conNumero},properties:{
    ...conFondo.properties,etiqueta:texto,valor:{anyOf:[numero,texto]},detalle:texto,
    prefijo:suelto,sufijo:suelto,decimales:{type:'integer',minimum:0,maximum:3},
    contar:{type:'boolean'},dice:texto,
    lugar:{enum:['arriba','centro','abajo']},en:{ancla:true},dura:{enum:['escena']}
  }},
  componer:Object.freeze({horizontal:componer,vertical:componer})
})
