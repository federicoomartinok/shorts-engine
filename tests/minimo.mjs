// Módulo mínimo de prueba: un texto y una barra que crece. No dibuja subtítulos,
// marcador ni sello, y vive fuera de src/.
import { escribir, VISIBLE } from '../src/texto.mjs'

const esquema = {type:'object',additionalProperties:false,required:['texto'],properties:{
  texto:{type:'string',pattern:VISIBLE},
  en:{ancla:true},desde:{ancla:true},hasta:{ancla:true},sale:{ancla:true}
}}

// El texto se ve desde en o desde, y hasta sale. La barra va debajo.
function componer({parametros:p,escena},zona) {
  const x = Math.round((zona.x0+zona.x1)/2), y = Math.round((zona.y0+zona.y1)/2)
  return [{id:'texto',desde:p.en??p.desde??escena.inicio,hasta:p.sale,size:96,
    renglones:[{texto:p.texto,x,y}]}]
}

function dibujar(ctx,f,[texto],{escena}) {
  escribir(ctx,texto,f,escena)
  const {hasta,desde=escena.inicio,sale} = escena.parametros
  if (hasta===undefined || f<desde || f>=sale) return
  const {x,y} = texto.renglones[0]
  ctx.fillRect(x-300,y+60,Math.round(600*Math.min(1,(f-desde+1)/(hasta-desde+1))),40)
}

export const minimo = Object.freeze({nombre:'minimo',version:3,esquema,
  ejemplo:{texto:'Barra',desde:0.2,hasta:'fin-0.4',sale:'fin'},
  componer:Object.freeze({horizontal:componer,vertical:componer}),dibujar})
