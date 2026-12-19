import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { mezclar } from '../src/audio.mjs'
import { componer } from '../src/componer.mjs'
import { etapaAudio } from '../src/proceso.mjs'
import { trabajo } from '../src/trabajo.mjs'
import { solo } from './comun.mjs'

setPriority(10)
const n=96000

function carpeta(t) {
  mkdirSync('build',{recursive:true})
  const dir=mkdtempSync('build/volumen-')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}

function proyecto(lufs) {
  const d=solo('horizontal')
  d.audio={lufs}
  d.total=0
  d.escenas=[{id:'voz',anim:'tarjeta',parametros:{rotulo:'A',texto:'Uno'},ventana:n,voz:[]}]
  return d
}

// Fundamental ascendente, armónicos y una envolvente silábica.
function voz() {
  const x=new Float32Array(n)
  for(let i=0;i<n;i++) {
    const t=i/48000, fase=2*Math.PI*(140*t+24*t*t)
    const amplitud=.12+.06*Math.sin(2*Math.PI*4*t)
    x[i]=amplitud*(Math.sin(fase)+.5*Math.sin(2*fase)+.3*Math.sin(5*fase))
  }
  for(const i of [12000,41000,72000]) x[i]=.69
  return x
}

function muestras(wav) {
  const inicio=wav.indexOf('data')+8
  assert.ok(inicio>=8)
  assert.equal(wav.readUInt32LE(inicio-4),n*4)
  return new Float32Array(wav.buffer,wav.byteOffset+inicio,n)
}

// Comparar cada muestra, incluso desplazamientos menores que el paso de
// búsqueda de la verificación de frases.
function desfase(a,b) {
  let mejor=-Infinity, delta
  for(let d=-320;d<=320;d++) {
    let suma=0
    for(let i=320;i<a.length-320;i++) suma+=a[i]*b[i+d]
    if(suma>mejor) { mejor=suma; delta=d }
  }
  return delta
}

async function medir(ruta) {
  const {log}=await etapaAudio('volumen',['-hide_banner','-i',ruta,'-af','ebur128=peak=true','-f','null','-'])
  const resumen=log.slice(log.lastIndexOf('Summary:'))
  return Number(resumen.match(/I:\s*([-\d.]+) LUFS/)[1])
}

for(const objetivo of [-14,-17,-12]) test('voz con picos a '+objetivo+' LUFS',async t=>{
  const dir=carpeta(t)
  let original, vueltas=0
  const render=(l,ruta,config)=>componer(l,ruta,{...config,alAvanzar({etapa}){
    if(etapa==='medir mezcla') original??=readFileSync(ruta+'/mezcla.wav')
    if(etapa==='corrección') vueltas++
  }},voz())
  const [informe]=await trabajo(dir,proyecto(objetivo),render)
  console.log('AAC corregido',objetivo,informe.lufs,informe.pico,vueltas)
  assert.ok(Math.abs(informe.lufs-objetivo)<=1)
  assert.ok(informe.pico<=-1.5)
  const ruta=dir+'/horizontal/corridas/'+readdirSync(dir+'/horizontal/corridas')[0]
  assert.deepEqual(readdirSync(ruta).sort(),['firmas.bin','linea.json','mezcla.wav','salida.mp4'])
  const final=readFileSync(ruta+'/mezcla.wav')
  const previo=carpeta(t)+'/original.wav'
  writeFileSync(previo,original)
  const antes=await medir(previo), despues=await medir(ruta+'/mezcla.wav')
  console.log('WAV objetivo, antes, después',objetivo,antes,despues)
  assert.equal(vueltas>0,Math.abs(Math.round(antes*10)-objetivo*10)>3)
  assert.ok(Math.abs(despues-objetivo)<=1)
  if(!vueltas) assert.deepEqual(final,original)
  if(objetivo!==-14) return
  assert.ok(vueltas>=1 && vueltas<=3)
  const a=muestras(original), b=muestras(final)
  assert.equal(desfase(a,b),0)
  assert.equal(desfase(a,b.subarray(1)),-1)

  // Reponer el WAV previo justo antes de codificar. El motor firma esa
  // mezcla y verifica el MP4 con las mismas opciones que en el caso positivo.
  const control=carpeta(t)
  const sinCorregir=(l,ruta,config)=>componer(l,ruta,{...config,alAvanzar({etapa}){
    if(etapa==='loudnorm') writeFileSync(ruta+'/mezcla.wav',original)
  }},voz())
  await assert.rejects(trabajo(control,proyecto(objetivo),sinCorregir),e=>{
    assert.equal(e.codigo,'VOLUMEN_INVALIDO')
    const {lufs}=e.errores[0]
    console.log('AAC sin corregir',objetivo,lufs)
    assert.ok(lufs<objetivo-1)
    return true
  })
})

test('los impulsos aislados no alcanzan el objetivo',async t=>{
  const dir=carpeta(t), x=new Float32Array(n), etapas=[]
  for(let i=6000;i<n;i+=12000) x[i]=.6
  const pasadas=[]
  const render=(l,ruta,config)=>componer(l,ruta,{...config,alAvanzar(evento){
    config.alAvanzar(evento)
    if(evento.etapa==='medir mezcla') {
      const archivo=ruta+'/mezcla.wav'+(pasadas.length?'.part.wav':'')
      pasadas.push(readFileSync(archivo))
    }
  }},x)
  await assert.rejects(trabajo(dir,proyecto(-12),render,{alAvanzar:({etapa})=>etapas.push(etapa)}),e=>{
    assert.equal(e.codigo,'VOLUMEN_INALCANZABLE')
    const {lufs,objetivo}=e.errores[0]
    console.log('Impulsos',objetivo,lufs)
    assert.equal(objetivo,-12)
    assert.ok(Number.isFinite(lufs) && lufs<-13)
    assert.match(e.ingles,/lower target or record with fewer peaks/)
    return true
  })
  assert.equal(etapas.filter(e=>e==='corrección').length,3)
  const niveles=[], copia=carpeta(t)+'/pasada.wav'
  for(const wav of pasadas) {
    writeFileSync(copia,wav)
    niveles.push(await medir(copia))
  }
  console.log('Niveles de impulsos',niveles)
  assert.equal(niveles.length,4)
  assert.ok(!etapas.includes('CODIFICADOR'))
  assert.ok(!existsSync(dir+'/aprobado.json'))
  assert.ok(!readdirSync(dir,{recursive:true}).some(f=>/\.mp4$|firmas\.bin$/.test(f)))
})

test('silencio y señal por debajo de la puerta de medición',async t=>{
  for(const factor of [0,1e-8]) {
    const etapas=[]
    await assert.rejects(mezclar({lufs:-14},carpeta(t),{
      alAvanzar:({etapa})=>etapas.push(etapa)
    },voz().map(x=>x*factor)),{codigo:'MEZCLA_INMEDIBLE'})
    assert.deepEqual(etapas,['medición'])
  }
})

test('cancelar durante la corrección',async t=>{
  const c=new AbortController()
  await assert.rejects(mezclar({lufs:-14},carpeta(t),{signal:c.signal,alAvanzar({etapa}){
    if(etapa==='corrección') c.abort()
  }},voz()),{codigo:'CANCELADO'})
})
