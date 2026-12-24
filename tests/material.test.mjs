import {firmar,escritor,lector,TAM,comparar} from '../src/firma.mjs'
import {writeFileSync,statSync,mkdtempSync,mkdirSync,rmSync} from 'node:fs'
import {proceso} from '../src/proceso.mjs'
import {bandas,VENTANA} from '../src/voz.mjs'
import {setPriority} from 'node:os'
import test from 'node:test'
import assert from 'node:assert/strict'

setPriority(10)

function temporal(t) {
  mkdirSync('build',{recursive:true})
  const dir=mkdtempSync('build/material-')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}

test('voz armónica y pausa casi muda con AAC',async t=>{
  const dir=temporal(t)
  const muestras=new Float32Array(48000*2)
  let fase=0
  for(let i=0;i<muestras.length;i++){
   const t=i/48000
   fase+=2*Math.PI*(130+30*Math.sin(16*t))/48000
   const voz=.19*Math.sin(fase)+.12*Math.sin(2*fase)+.07*Math.sin(6*fase)+.04*Math.sin(14*fase)
   muestras[i]=t>1.2?.00001*Math.sin(fase):voz*(.65+.35*Math.sin(35*t))
  }
  writeFileSync(dir+'/voz.f32',Buffer.from(muestras.buffer))
  const entrada=['-f','f32le','-ar','48000','-ac','1','-i',dir+'/voz.f32']
  const tonos=[120,1000,3000,10000].flatMap(f=>[.3,1.3].map(t=>
    `aeval='val(0)+0.025*sin(2*PI*${f}*t)*between(t,${t},${t+.5})',pan=mono|c0=c0`))
  for(const filtro of [
    'anull','volume=0.5',"volume=0:enable='between(t,0.3,0.5)'",
    "aeval='val(0)+0.45*between(n,9600,9615)',pan=mono|c0=c0",
    "aeval='val(0)+0.08*(random(0)-0.5)',pan=mono|c0=c0",'areverse',...tonos
  ]) {
    await proceso('aac',['-y',...entrada,'-af',filtro,'-c:a','aac','-b:a','192k',dir+'/voz.m4a'])
    const error=bandas()
    await proceso('pcm',['-i',dir+'/voz.m4a',...entrada,'-filter_complex',
      '[0:a][1:a]amerge=inputs=2','-f','f32le','-'],{
      bloque:VENTANA*8,
      recibir:b=>error.medir(new Float32Array(b.buffer,b.byteOffset,b.length/4))
    })
    console.log(filtro,error.maximos)
    if(filtro==='anull') error.terminar()
    else assert.throws(()=>error.terminar(),/QA AUDIO banda/)
  }
})

test('tonos en silencio digital',()=>{
  for(const f of [0,120,1000,3000,10000]) {
    const error=bandas()
    const pares=new Float32Array(2*VENTANA)
    for(let i=0;i<VENTANA;i++) pares[2*i]=.025*Math.sin(2*Math.PI*i*f/48000)
    error.medir(pares)
    if(f===0) error.terminar()
    else assert.throws(()=>error.terminar(),/QA AUDIO banda/)
  }
})

function generar(tipo,f) {
  const rgba=Buffer.alloc(1920*1080*4,255)
  let semilla=175+f
  const ruido=()=>((semilla=(Math.imul(1664525,semilla)+1013904223)>>>0)>>>24)
  const onda=Array.from({length:4000},(_,x)=>Math.round(30*Math.sin(x/15)+24*Math.cos(x/51)))
  for(let y=0,i=0;y<1080;y++) for(let x=0;x<1920;x++,i+=4) {
    if(tipo==='bordes') {
      const c=Math.floor((x+f*3)/119)+Math.floor(y/133)
      rgba[i]=(c&1)*255
      rgba[i+1]=((c>>1)&1)*255
      rgba[i+2]=((c>>2)&1)*255
    } else if(tipo==='ruido') {
      rgba[i]=ruido()
      rgba[i+1]=ruido()
      rgba[i+2]=ruido()
    } else {
      const l=120+onda[x+f*9]+onda[y+x+f*9]/2+(ruido()-128)/8
      rgba[i]=l+onda[y]/3
      rgba[i+1]=l
      rgba[i+2]=l+onda[x+f*9]/3
    }
  }
  return rgba
}
const scale='scale=out_color_matrix=bt709:out_range=tv,format=yuv420p'
const muestra='scale=240:135:flags=area:in_h_chr_pos=128:in_v_chr_pos=128,format=yuv444p'

for(const tipo of ['bordes','foto','ruido']) test('referencia BT.709 sobre '+tipo,async t=>{
  const ruta=temporal(t)+'/clip'
  const w=escritor(ruta+'.bin')
  const total=tipo==='bordes'?3:10
  const dibujar=f=>{
    const rgba=generar(tipo,f)
    w.guardar(firmar(rgba))
    return rgba
  }
  try {
    await proceso('textura',['-y','-f','rawvideo','-pix_fmt','rgba','-s','1920x1080','-r','30',
      '-i','pipe:0','-vf',scale,'-c:v','libx264','-preset','veryfast','-threads:v','4',
      '-crf',tipo==='bordes'?'0':'16','-x264-params','no-deblock=1',ruta+'.mp4'],{cuadros:{total,dibujar}})
  } finally { w.cerrar() }
  console.log(tipo,statSync(ruta+'.bin').size/total,'bytes por cuadro')
  async function verificar(filtro) {
    const r=lector(ruta+'.bin')
    const imagen=comparar(r,total)
    try {
      await proceso('control',['-i',ruta+'.mp4','-vf',filtro+','+muestra,
        '-fps_mode','passthrough','-f','rawvideo','-'],{bloque:TAM,recibir:imagen.recibir})
      return imagen.terminar()
    } finally { r.cerrar() }
  }
  console.log(tipo,await verificar('null'))
  for(const filtro of [
    'hue=s=0','scale=in_color_matrix=bt709:out_color_matrix=bt601',
    'scale=in_range=tv:out_range=pc,setparams=range=tv',
    "drawbox=x=828:y=680:w=264:h=2:c=black:t=fill:enable='eq(n,1)'",
    "drawbox=x=480:y=240:w=144:h=96:c=black:t=fill:enable='eq(n,1)'",
    'loop=loop=1:size=1:start=0,trim=end_frame='+total+',setpts=N/30/TB',
    'trim=start_frame=1,setpts=N/30/TB','trim=end_frame='+(total-1)
  ]) await assert.rejects(verificar(filtro),/QA IMAGEN/,tipo+' '+filtro)
})
