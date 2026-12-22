import { sobreFoto, foto } from './dato.mjs'
import { marco, medidas, entrada, conCredito, SUBIDA } from './rotulos.mjs'
import { colores } from './formatos.mjs'
import { VISIBLE } from './texto.mjs'

// Segundos entre una entrada y la que sigue. En una escena corta se juntan para
// que todas lleguen a verse.
const PASO=0.4

function componer(p,zona,rec) {
  const {parametros,escena:e,fps}=p
  const {pregunta,opciones=[],indicacion,lugar='arriba',en=e.inicio}=parametros
  const m=marco(p,zona,rec), {x,ancho,piso,vertical}=m
  const entradas=1+opciones.length+(indicacion===undefined?0:1)
  const paso=Math.max(1,Math.floor(Math.min(PASO*fps,(e.fin-en)/(entradas+1))))
  let orden=0
  function texto(id,renglones,size,cx=x) {
    const desde=en+paso*orden++
    return {id,desde,hasta:e.fin,size,maximo:2,dy:entrada(e,fps,desde),
      renglones:renglones.map(texto=>({texto,x:cx}))}
  }
  const ajustar=(contenido,nominal,minimo,w=ancho)=>rec.ajustar(contenido,{ancho:w,nominal,piso:minimo,maximo:2})

  // Arriba y abajo de cada texto queda el lugar desde donde sube.
  const aire=SUBIDA-8, separacion=24, medio=Math.floor(ancho/2)+24
  const alto=(size,renglones)=>medidas(size,renglones).alto+2*aire
  const filas=[]
  const q=ajustar(pregunta,vertical?104:88,vertical?56:44)
  filas.push({textos:[texto('pregunta',q.renglones,q.size)],alto:alto(q.size,q.renglones.length),bordes:[[x-medio,x+medio]]})
  if (opciones.length) {
    // Dos columnas iguales, con la letra de la que menos entra.
    const columna=medio-separacion/2
    const nominal=Math.min(...opciones.map(o=>ajustar(o,vertical?88:72,piso,columna-48).size))
    const partes=opciones.map(o=>ajustar(o,nominal,piso,columna-48))
    const textos=partes.map((o,i)=>texto('opcion-'+(i+1),o.renglones,nominal,
      x+(i?1:-1)*(separacion/2+columna/2)))
    filas.push({textos,alto:alto(nominal,Math.max(...partes.map(o=>o.renglones.length))),
      bordes:[[x-medio,x-separacion/2],[x+separacion/2,x+medio]]})
  }
  if (indicacion!==undefined) {
    const i=ajustar(indicacion,vertical?48:40,piso)
    filas.push({textos:[texto('indicacion',i.renglones,i.size)],alto:alto(i.size,i.renglones.length),bordes:[[x-medio,x+medio]]})
  }

  const total=filas.reduce((a,f)=>a+f.alto,separacion*(filas.length-1))
  let c={arriba:m.inicio,centro:Math.round((zona.y0+zona.y1-total)/2),abajo:m.limite-total}[lugar]
  for (const fila of filas) {
    fila.textos.forEach((t,i)=>{
      m.ubicar(t,c+aire)
      // Un texto más ancho que su columna se sale y el chequeo lo nombra.
      const [a,b]=fila.bordes[i]
      t.rect={a:Math.min(a,t.rect.a),b:Math.max(b,t.rect.b),c,d:c+fila.alto}
      // Las opciones van invertidas: se leen como lo que se puede elegir.
      if (t.id.startsWith('opcion-')) [t.placa,t.color]=[colores.tinta,colores.fondo]
      if (t.id==='indicacion') t.color=colores.enfasis
    })
    c+=fila.alto+separacion
  }
  return [...m.marcas,...filas.flatMap(f=>f.textos),...m.subtitulos(),...m.sellos,...m.credito]
}

componer.campos={pregunta:'pregunta',indicacion:'indicacion',fuente:'fuente',subtitulos:true}

const texto={type:'string',pattern:VISIBLE}

export const cierre=conCredito({
  nombre:'cierre',version:1,dibujaCapas:true,...sobreFoto,
  ejemplo:{imagen:'foto',pregunta:'¿Pregunta?'},
  esquema:{type:'object',additionalProperties:false,required:['imagen','pregunta'],properties:{
    ...foto,pregunta:texto,opciones:{type:'array',items:texto,minItems:2,maxItems:2},indicacion:texto,
    lugar:{enum:['arriba','centro','abajo']},en:{ancla:true}
  }},
  componer:Object.freeze({horizontal:componer,vertical:componer})
})
