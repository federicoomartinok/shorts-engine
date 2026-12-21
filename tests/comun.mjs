import assert from 'node:assert/strict'
import { cpSync,existsSync,mkdirSync,readFileSync,readdirSync,renameSync,rmSync,statSync,writeFileSync } from 'node:fs'
import { setTimeout as esperar } from 'node:timers/promises'
import { hash } from '../scripts/reglas.mjs'
import { basename,dirname } from 'node:path'
import { leer } from '../src/leer.mjs'
import { trabajo as motor } from '../src/trabajo.mjs'
import { componer } from '../src/componer.mjs'
import { FORMATOS, marcasDemo } from '../src/formatos.mjs'
import { proceso } from '../src/proceso.mjs'

export const MARCAS_DEMO = marcasDemo(30)

export const EN_PRUEBA = Object.keys(FORMATOS)
export const salidaDe = (formato,datos=leer())=>datos.salidas.find(s=>s.formato===formato)
export const solo = (formato,datos=leer())=>({...datos,salidas:[salidaDe(formato,datos)]})
// Un candado por carpeta: varios archivos de prueba renderizan a la vez.
export const trabajo = (dir,datos,render,config)=>motor(dir,datos,render,{candado:dir+'/render.lock',...config})
// La demo, con sus ráfagas y marcas.
export const demo = (dir,datos=leer(),render=componer)=>trabajo(dir,datos,render,{marcas:MARCAS_DEMO})

// Los archivos de una carpeta con la huella de cada uno.
const huellas=(dir,base=dir)=>readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name ? -1 : 1).flatMap(e=>
  e.isDirectory() ? huellas(dir+'/'+e.name,base) : [(dir+'/'+e.name).slice(base.length+1)+' '+hash(readFileSync(dir+'/'+e.name))])

// La demo de un formato para las pruebas que solo necesitan un máster válido
// del que partir. Los archivos de prueba que corren juntos (los hijos de un mismo
// "node --test") lo renderizan una vez y cada prueba recibe su copia en `raiz`;
// al terminar confirma que el compartido sigue byte a byte. Corrida suelta, o si
// el compartido no llega, renderiza el suyo como siempre. Una prueba que mira el
// render en sí (sus órdenes, dos renders seguidos, un guion cambiado) usa demo().
export async function demoCompartida(t,raiz,formato) {
  if(!process.env.NODE_TEST_CONTEXT) return demo(raiz,solo(formato))
  // De esta corrida y de este código: nunca uno viejo.
  const codigo=hash(['assets.json','package-lock.json','tests/comun.mjs',...readdirSync('src').sort().map(a=>'src/'+a)]
    .map(a=>a+hash(readFileSync(a))).join()+JSON.stringify(leer()))
  const dir='build/maestro-'+formato+'-'+process.ppid+'-'+codigo.slice(0,16)
  const sello=dir+'/compartido.json'
  mkdirSync('build',{recursive:true})
  for(let espera=0;!existsSync(sello) && espera<180000;espera+=250) {
    try { mkdirSync(dir+'.candado') }
    catch(e) {
      if(e.code!=='EEXIST') throw e
      await esperar(250)
      continue
    }
    // Entró primero: lo arma aparte y lo deja de una vez con su sello.
    try {
      if(existsSync(sello)) break
      const armado=dir+'.armando'
      rmSync(armado,{recursive:true,force:true})
      const informe=await demo(armado,solo(formato))
      writeFileSync(armado+'/compartido.json',JSON.stringify({informe,huellas:huellas(armado)}))
      renameSync(armado,dir)
    }
    finally { rmSync(dir+'.candado',{recursive:true,force:true}) }
  }
  if(!existsSync(sello)) return demo(raiz,solo(formato))
  const {informe,huellas:originales}=JSON.parse(readFileSync(sello))
  cpSync(dir,raiz,{recursive:true})
  rmSync(raiz+'/compartido.json')
  t.after(()=>assert.deepEqual(huellas(dir).filter(h=>!h.startsWith('compartido.json ')),originales,'El máster compartido cambió'))
  // Los de corridas anteriores, de más de un día, se van.
  for(const viejo of readdirSync('build').filter(n=>/^maestro-/.test(n) && !n.startsWith(dir.slice(6)))) {
    try { if(Date.now()-statSync('build/'+viejo).mtimeMs>864e5) rmSync('build/'+viejo,{recursive:true,force:true}) }
    catch {}
  }
  return informe
}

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
