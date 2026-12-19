import { readFileSync } from 'node:fs'

const {salidas}=JSON.parse(readFileSync('ejemplos/demo/escenas.json'))
const vacio=()=>[]
export const foto={
  nombre:'foto',version:1,
  esquema:{type:'object',additionalProperties:false,required:['archivo'],
    properties:{archivo:{type:'string'}}},
  imagen:p=>p.archivo,
  componer:{horizontal:vacio,vertical:vacio},
  dibujar(ctx,f,d,{imagen}) { ctx.drawImage(imagen,0,0) }
}

export function guion(nombres) {
  return {version:1,fps:30,total:0,salidas:[salidas[0]],
    escenas:nombres.map((archivo,i)=>({id:'e'+i,anim:'foto',ventana:3200,voz:[],parametros:{archivo}}))}
}
