import { cpSync,readFileSync } from 'node:fs'
import { basename,dirname } from 'node:path'
import { leer as leerDe } from '../src/leer.mjs'
import { trabajo as motor } from '../src/trabajo.mjs'
import { componer } from '../src/componer.mjs'
import { FORMATOS, marcasDemo } from '../src/formatos.mjs'
import { proceso } from '../src/proceso.mjs'

export const MARCAS_DEMO = marcasDemo(30)

// El guion de las pruebas: en español y sin idioma, como los proyectos anteriores a ese campo.
export const leer = (dir='tests/guion')=>leerDe(dir)
export const EN_PRUEBA = Object.keys(FORMATOS)
export const salidaDe = (formato,datos=leer())=>datos.salidas.find(s=>s.formato===formato)
export const solo = (formato,datos=leer())=>({...datos,salidas:[salidaDe(formato,datos)]})
// Un candado por carpeta: varios archivos de prueba renderizan a la vez.
export const trabajo = (dir,datos,render,config)=>motor(dir,datos,render,{candado:dir+'/render.lock',...config})
// Lo que se resalta en cada momento de una escena sin subtítulos configurados: la
// palabra que se dice, o varias juntas si alguna no llega a un cuadro.
export function dichas({subtitulos}) {
  const lista=[]
  for (const {texto,enfasis} of subtitulos) for (const {palabra,inicio,fin} of enfasis) {
    const propia=texto.split(' ')[palabra], ultima=lista.at(-1)
    if (ultima?.[1]===inicio && ultima[2]===fin) ultima[0]+=' '+propia
    else lista.push([propia,inicio,fin])
  }
  return lista
}
// La demo, con sus ráfagas y marcas.
export const demo = (dir,datos=leer(),render=componer)=>trabajo(dir,datos,render,{marcas:MARCAS_DEMO})

// Recodifica el máster con otra imagen y deja el audio intacto.
export const otraImagen = (master,part,filtro,hilos=4)=>proceso('copia',['-y','-i',master,'-vf',filtro,
  '-fps_mode','passthrough','-c:v','libx264','-preset','veryfast','-threads:v',String(hilos),'-crf','16',
  '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',
  '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709','-c:a','copy',part])

export const atrasar=(origen,destino,muestras,total)=>proceso('copia',['-y','-i',origen,'-c:v','copy',
  '-af','adelay='+muestras+'S:all=1,atrim=end_sample='+total,'-c:a','aac','-b:a','192k',destino])

export function vigente(destino) {
  const {salidas}=JSON.parse(readFileSync(dirname(destino)+'/aprobado.json'))
  const {corrida}=salidas.find(s=>s.id===basename(destino))
  return destino+'/corridas/'+corrida
}

// Los sabotajes se hacen sobre una copia, nunca dentro de una corrida aprobada.
export function copia(destino) {
  const carpeta=destino+'/prueba'
  cpSync(vigente(destino),carpeta,{recursive:true})
  return carpeta
}

export function dosTomas() {
  const d=leer()
  d.total=0
  d.palabras={a:[{palabra:'uno',inicio:0,fin:24000}],b:[{palabra:'dos',inicio:16000,fin:32000}]}
  const tarjeta={anim:'tarjeta',parametros:{rotulo:'R',texto:'T'}}
  d.escenas=[
    {...tarjeta,id:'primera',voz:[{toma:'a',frase:'uno',pausa:8000},{toma:'b',frase:'dos'}]},
    {...tarjeta,id:'segunda',voz:[],ventana:48000}
  ]
  return d
}
