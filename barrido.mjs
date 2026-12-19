import { setPriority } from 'node:os'
import { cpSync,mkdirSync,readFileSync,writeFileSync } from 'node:fs'
import { dirname,join,resolve } from 'node:path'
import { proceso } from './src/proceso.mjs'
import { mezclar } from './src/audio.mjs'
import { verificar } from './src/verificar.mjs'
import { renderizar } from './src/index.mjs'
import { leer } from './src/leer.mjs'
import { bandas,VENTANA } from './src/voz.mjs'
import { demo,vigente,EN_PRUEBA } from './tests/comun.mjs'
import { voz,wav as grabar } from './tests/voces.mjs'

setPriority(10)
const [id]=process.argv.slice(2)
const CONFIG={
  fast192:['-aac_coder','fast','-b:a','192k'],
  nmr128:['-b:a','128k'], nmr160:['-b:a','160k'], nmr192:['-b:a','192k'], nmr256:['-b:a','256k'],
  abr192:['-aac_rc','abr','-b:a','192k'],
  floor192:['-af','aeval=val(0)+0.0000548*(2*random(0)-1):c=same','-b:a','192k']
}
const codec=['-c:a','aac',...CONFIG[id],'-ar','48000','-movie_timescale','48000']
mkdirSync('build',{recursive:true})
const plazo=ms=>({signal:AbortSignal.timeout(ms)})
const floats=b=>new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))

function flotante(ruta,x) {
  const b=Buffer.alloc(44+x.length*4)
  b.write('RIFF');b.writeUInt32LE(36+x.length*4,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16)
  b.writeUInt16LE(3,20);b.writeUInt16LE(1,22);b.writeUInt32LE(48000,24)
  b.writeUInt32LE(192000,28);b.writeUInt16LE(4,32);b.writeUInt16LE(32,34)
  b.write('data',36);b.writeUInt32LE(x.length*4,40)
  Buffer.from(x.buffer,x.byteOffset,x.length*4).copy(b,44)
  writeFileSync(ruta,b)
}
const codificar=(entrada,ms)=>proceso('aac',['-v','error','-y','-i',entrada,...codec,'build/out.mp4'],plazo(ms))
const decodificar=async ruta=>floats((await proceso('decode',['-v','error','-i',ruta,'-f','f32le','-'],plazo(60000))).datos)
function error(y,x) {
  const b=bandas()
  for(let o=0;o<x.length;o+=VENTANA) {
    const n=Math.min(VENTANA,x.length-o), pares=new Float32Array(2*n)
    for(let i=0;i<n;i++) { pares[2*i]=y[o+i]??0; pares[2*i+1]=x[o+i] }
    b.medir(pares)
  }
  return b.maximos
}
const f6=v=>v.map(n=>n.toFixed(6)).join(' ')
const peor=(a,b)=>a.map((v,i)=>Math.max(v,b[i]))

// Tono con vibrato de 2 % a 5 Hz, armónicos 1/k y el pico pedido.
function tono(f0,armonicos,pico,n=96000) {
  const x=new Float32Array(n)
  let max=0
  for(let i=0;i<n;i++) {
    const t=i/48000, fase=2*Math.PI*f0*t+(0.02*f0/5)*Math.sin(2*Math.PI*5*t)
    for(let k=1;k<=armonicos;k++) x[i]+=Math.sin(k*fase)/k
    max=Math.max(max,Math.abs(x[i]))
  }
  for(let i=0;i<n;i++) x[i]*=pico/max
  return x
}

async function recorte() {
  let total=[0,0,0], fallan=0, n=0
  for(const pico of [.4,.5,.6,.7,.8,.84]) {
    let fila=[0,0,0], donde=''
    for(const armonicos of [1,3,12]) for(const f0 of [90,120,150,180,220,260,300]) {
      const x=tono(f0,armonicos,pico)
      flotante('build/in.wav',x)
      try {
        await codificar('build/in.wav',10000)
        const e=error(await decodificar('build/out.mp4'),x)
        if(Math.max(...e)>Math.max(...fila)) donde=f0+'Hz x'+armonicos
        fila=peor(fila,e); n++
        if(Math.max(...e)>.01) fallan++
      } catch(e) { console.log('CUELGUE tono',id,pico,f0,armonicos,e.codigo) }
    }
    total=peor(total,fila)
    console.log('RECORTE',id,'pico',pico,'max',f6(fila),donde)
  }
  console.log('RECORTE TOTAL',id,f6(total),'fallan',fallan,'de',n)
}

async function cuelgue() {
  const casos=[]
  const silencios=[14400,1024,4800,0,512,2048,9600,24000,48000].flatMap(n=>[n,n+300])
  const tipos=['tono','grave1','grave12','ruido','cuadrada','tope']
  for(const n of silencios) for(const a of [.84,.75,.5,.3]) for(const r of [0,1]) for(const t of tipos) casos.push([n,a,r,t,0])
  for(const a of [.84,.75,.5,.3]) for(const r of [0,1]) for(const t of tipos) casos.push([14400,a,r,t,9600])
  const base={grave1:tono(180,1,1,96000),grave12:tono(180,12,1,96000)}
  const limite=Date.now()+600000
  let cortes=0, veces=0, hechos=0
  for(const [n,a,r,t,ini] of casos) {
    if(Date.now()>limite) break
    const x=new Float32Array(Math.max(48000,ini+n+4800))
    let semilla=1
    for(let i=0;i<x.length;i++) {
      if(i>=ini && i<ini+n) continue
      const j=i<ini?i:i-ini-n
      const s=Math.sin(2*Math.PI*220*j/48000)
      const v=t==='tono'?s:t==='ruido'?(semilla=(Math.imul(semilla,1664525)+1013904223)>>>0)/2**31-1
        :t==='cuadrada'?Math.sign(s):t==='tope'?Math.max(-1,Math.min(1,4*s)):base[t][j%96000]
      x[i]=a*v*(r?Math.min(1,j/480):1)
    }
    flotante('build/in.wav',x)
    for(let k=0;k<3;k++) {
      try { await codificar('build/in.wav',5000); veces++ }
      catch(e) {
        if(e.codigo!=='CANCELADO') throw e
        cortes++; console.log('HANG',id,n,a,r,t,ini)
      }
    }
    hechos++
    if(cortes>=20) break
  }
  console.log('CUELGUE TOTAL',id,'casos',hechos,'de',casos.length,'terminados',veces,'cortados',cortes)
}

async function medirCorrida(nombre,dir) {
  const prueba=dir+'-'+id
  cpSync(dir,prueba,{recursive:true})
  const {corrida}=JSON.parse(readFileSync(prueba+'/linea.json'))
  const part=prueba+'/salida.part.mp4'
  await proceso('copia',['-v','error','-y','-i',prueba+'/salida.mp4','-i',prueba+'/mezcla.wav','-map','0:v','-map','1:a',
    '-c:v','copy',...codec,'-metadata','comment='+corrida,part],plazo(60000))
  const bytes=readFileSync(part).length
  const e=error(await decodificar(part),await decodificar(prueba+'/mezcla.wav'))
  try {
    const r=await verificar(part,prueba,corrida)
    console.log('PROYECTO',id,nombre,'PASA bandas',f6(r.bandas),'lufs',r.lufs,'pico',r.pico,'desvios',JSON.stringify(r.desvios),'bytes',bytes)
  } catch(x) { console.log('PROYECTO',id,nombre,'FALLA',x.codigo,x.message.split('\n')[0],'bandas',f6(e)) }
}

async function proyectos() {
  const raiz=resolve('build/proyectos')
  await demo(raiz+'/demo',leer())
  for(const formato of EN_PRUEBA) await medirCorrida('demo-'+formato,vigente(raiz+'/demo/'+formato))
  const FRASES={
    uno:'Primero, mezclamos la harina; luego agregamos agua.',
    dos:'El rayo llega antes que el trueno, porque la luz viaja mucho antes.',
    tres:'Los pulpos tienen tres corazones. Parece mentira, pero es cierto.'
  }
  const voces={}
  Object.entries(FRASES).forEach(([t,f],i)=>{ voces[t]=join(raiz,t+'.wav'); grabar(voces[t],voz(f,i+1).audio) })
  const guion={version:1,fps:30,total:0,
    salidas:[{id:'uno',formato:'horizontal',zonas:[{nombre:'general',arriba:54,derecha:96,abajo:54,izquierda:96}]}],
    escenas:Object.keys(FRASES).map(t=>({id:t,anim:'tarjeta',parametros:{rotulo:'R',texto:t},voz:[{toma:t,frase:FRASES[t]}],subtitulos:{palabras:3}}))}
  const {salidas}=await renderizar(guion,{voces,trabajo:join(raiz,'voz')})
  await medirCorrida('voz',dirname(salidas[0].mp4))
}

// Voces graves fuertes por la mezcla real, para elegir la señal de la prueba.
async function mezclas() {
  for(const lufs of [-14,-12]) for(const armonicos of [1,3,12]) for(const f0 of [120,180]) {
    const x=tono(f0,armonicos,.8,96000)
    for(let i=0;i<x.length;i++) if(i%24000>=22560) x[i]=0
    const dir='build/mezcla'
    mkdirSync(dir,{recursive:true})
    await mezclar({lufs},dir,{},Buffer.from(x.buffer))
    const ref=await decodificar(dir+'/mezcla.wav')
    try {
      await codificar(dir+'/mezcla.wav',10000)
      console.log('MEZCLA',id,'lufs',lufs,f0,'x'+armonicos,'pico',ref.reduce((m,v)=>Math.max(m,Math.abs(v)),0).toFixed(3),f6(error(await decodificar('build/out.mp4'),ref)))
    } catch(e) { console.log('MEZCLA',id,lufs,f0,armonicos,'CUELGUE',e.codigo) }
  }
}

for(const parte of [recorte,mezclas,proyectos,cuelgue]) {
  try { await parte() } catch(e) { console.log('ERROR',id,parte.name,e.codigo,e.message) }
}
