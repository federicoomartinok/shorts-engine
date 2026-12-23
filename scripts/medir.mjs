// Medición temporal: qué tan fiel sale cada cuadro de la entrada de un título.
// node scripts/medir.mjs commits | variantes <fps>
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const zonas=[{nombre:'z',arriba:250,derecha:180,abajo:440,izquierda:60}]
const horizontales=[{nombre:'z',arriba:54,derecha:96,abajo:54,izquierda:96}]
const motor=async raiz=>{
  const m=f=>import(pathToFileURL(resolve(raiz,'src',f)))
  const [a,b,c,d,e]=await Promise.all(['leer.mjs','compilar.mjs','lienzo.mjs','firma.mjs','tarjeta.mjs'].map(m))
  const [f,g]=await Promise.all(['imagenes.mjs','clip.mjs'].map(m))
  return {...a,...b,...c,...d,...e,...f,...g}
}
const ventanas=(frase,paso=16000)=>frase.split(' ').map((p,i)=>({palabra:p,inicio:i*paso,fin:i*paso+paso-1600}))
function guion({fps,texto,formato='vertical',estilo,rotulo='—',voz=true}) {
  const frase='Seeds sleep until spring.'
  return [{version:1,fps,idioma:'en',total:0,...(estilo && {estilo}),
    salidas:[{id:formato,formato,zonas:formato==='vertical'?zonas:horizontales}],
    escenas:[{id:'e',anim:'tarjeta',parametros:{rotulo,texto},...(voz ? {voz:[{toma:'a',frase}],subtitulos:{palabras:3}} : {voz:[],ventana:48000})}]},
    voz?{a:ventanas(frase)}:{}]
}
function correr(args,entrada,recibir) {
  return new Promise((ok,mal)=>{
    const p=spawn('ffmpeg',['-v','error','-hide_banner',...args]), partes=[]
    p.stderr.on('data',b=>process.stderr.write(b))
    p.stdout.on('data',b=>partes.push(b))
    p.on('error',mal)
    p.on('close',c=>c ? mal(Error('ffmpeg '+c)) : ok(Buffer.concat(partes)))
    ;(async()=>{ for await (const b of entrada??[]) if (!p.stdin.write(b)) await new Promise(r=>p.stdin.once('drain',r)); p.stdin.end() })().catch(mal)
  })
}
let n=0
// Codifica igual que componer.mjs, sin audio, y compara cada cuadro como verificar.mjs.
async function medir(m,opciones,{variante,guardar,codificadores={base:[]}}={}) {
  const [g,palabras]=opciones.escenas ? fondos(opciones) : guion(opciones)
  const datos=await m.cargarClips(await m.cargarImagenes(m.cargar(g,palabras),undefined,IMAGENES),undefined,CLIPS,undefined,{})
  const modulos=variante && {tarjeta:{...m.tarjeta,componer:Object.fromEntries(Object.entries(m.tarjeta.componer).map(([k,f])=>
    [k,Object.assign((...a)=>variante(f(...a),a[2]),{campos:f.campos})]))}}
  const l=await m.compilar(datos,{salida:datos.salidas[0],...(modulos && {modulos})})
  const vertical=l.formato==='vertical', [w,h]=vertical?[1080,1920]:[1920,1080]
  const d=m.dibujante(l,modulos), firmas=[], cuadros=[]
  const crudos=[]
  for (let f=0;f<l.cuadros;f++) {
    await d.preparar(l.escenas.find(e=>e.inicio<=f && f<e.fin),f)
    const rgba=Buffer.from(d.dibujar(f).data())
    firmas.push(m.firmar(rgba,w)); crudos.push(rgba)
    if (guardar?.includes(f)) cuadros.push([f,rgba])
  }
  await d.cerrar?.()
  const salidas={}
  for (const [nombre,{x264='',args=[]}] of Object.entries(codificadores)) {
    const mp4=process.env.SALIDA+'/'+(++n)+'.mp4', antes=performance.now()
    await correr(['-y','-f','rawvideo','-pix_fmt','rgba','-s',w+'x'+h,'-r',String(l.fps),'-i','pipe:0','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
      '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv','-c:v','libx264','-preset','veryfast','-threads:v','4','-crf','16',...args,
      '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709'+x264,mp4],crudos)
    const tiempo=performance.now()-antes
    const vistas=await correr(['-i',mp4,'-an','-vf','scale='+w/8+':'+h/8+':flags=area:in_h_chr_pos=128:in_v_chr_pos=128,format=yuv444p','-fps_mode','passthrough','-f','rawvideo','-'])
    const valores=firmas.map((a,f)=>m.diferencias(a,vistas.subarray(f*m.TAM,(f+1)*m.TAM),w/8))
    const y=valores.map(v=>v[0]), peor=Math.max(...y)
    if (peor>1.55 && process.env.MAPA && nombre==='base') {
      // Dónde y para qué lado se equivoca la peor región.
      const f=y.indexOf(peor), a=firmas[f], b=vistas.subarray(f*m.TAM,(f+1)*m.TAM), cols=w/8, filas=h/8
      let mejor
      for (let yy=0;yy<filas;yy+=16) for (let xx=0;xx<cols;xx+=16) {
        const y0=Math.min(yy,filas-16), x0=Math.min(xx,cols-16), e=[]
        for (let q=y0;q<y0+16;q++) for (let k=x0;k<x0+16;k++) e.push([b[q*cols+k]-a[q*cols+k],a[q*cols+k],k,q])
        const s2=e.reduce((n,[v])=>n+v*v,0); if (!mejor || s2>mejor.s2) mejor={s2,e,x0,y0}
      }
      const es=mejor.e, tipos=await correr(['-i',mp4,'-an','-vf',"select='lte(n,"+(f+1)+")',scale=16:16,showinfo",'-f','null','-']).catch(()=>'')
      console.log('MAPA cuadro',f,'celda',mejor.x0,mejor.y0,'media',(es.reduce((n,[v])=>n+v,0)/256).toFixed(2),'histograma',JSON.stringify(es.reduce((o,[v])=>(o[v]=(o[v]??0)+1,o),{})))
      for (let q=0;q<16;q++) console.log('MAPA '+es.slice(q*16,q*16+16).map(([v,a])=>String(v).padStart(3)+'/'+String(a).padEnd(3)).join(' '))
    }
    // El orden, como lo mide firma.mjs: 1 es el límite.
    let orden=0
    const lado=m.vecinos(l.fps), vista=f=>vistas.subarray(f*m.TAM,(f+1)*m.TAM)
    for (const e of l.escenas) for (let f=e.inicio;f<e.fin;f++) for (let j=Math.max(e.inicio,f-lado);j<=Math.min(e.fin-1,f+lado);j++) {
      if (j===f) continue
      if (e.movimiento) {
        const c=m.camino(firmas[f],firmas[j]), D=Math.abs(j-f)
        if (c) orden=Math.max(orden,m.avance(c,vista(f))*D*10/(m.limite(D,l.fps)*c.largo))
      } else {
        const [propio,otro,entre]=[distancia(firmas[f],vista(f)),distancia(firmas[j],vista(f)),distancia(firmas[f],firmas[j])]
        if (entre.peor>m.DISTINTO) orden=Math.max(orden,propio.suma/otro.suma)
      }
    }
    // Los cuadraditos: cuánto más salta la luz en los bordes de los bloques de 8 que adentro.
    const f=Math.min(l.cuadros-1,Math.round(l.cuadros*0.9))
    const luz=await correr(['-i',mp4,'-an','-vf',"select='eq(n,"+f+")'",'-frames:v','1','-pix_fmt','gray','-f','rawvideo','-'])
    if (process.env.RECORTES && opciones.recorte) writeFileSync(process.env.RECORTES+'/'+opciones.nombre+'-'+l.formato+'-'+nombre+'.gray',luz)
    const cuadritos=saltos(luz,w,h)-propios(crudos[f],w,h)
    // Otra vez comprimido, como hace una plataforma.
    let dos=0
    if (opciones.escenas) {
      const copia=mp4+'.2.mp4'
      await correr(['-y','-i',mp4,'-an','-c:v','libx264','-preset','medium','-crf','27',copia])
      const otra=await correr(['-i',copia,'-an','-vf',"select='eq(n,"+f+")'",'-frames:v','1','-pix_fmt','gray','-f','rawvideo','-'])
      if (process.env.RECORTES) writeFileSync(process.env.RECORTES+'/'+opciones.nombre+'-'+l.formato+'-'+nombre+'-2.gray',otra)
      dos=saltos(otra,w,h)-propios(crudos[f],w,h)
      rmSync(copia)
    }
    salidas[nombre]={y,peor,orden,cuadritos,dos,cuadro:y.indexOf(peor),c:Math.max(...valores.map(v=>Math.max(v[1],v[2]))),bytes:statSync(mp4).size,tiempo}
    rmSync(mp4)
  }
  return salidas
}
const distancia=(a,b)=>{ let suma=0,peor=0; for (let i=0;i<32400;i++) { const d=Math.abs(a[i]-b[i]); suma+=d*d; peor=Math.max(peor,d) } return {suma,peor} }
const propios=(rgba,w,h)=>{ const b=Buffer.alloc(w*h); for (let i=0;i<w*h;i++) b[i]=Math.round(16+(.2126*rgba[4*i]+.7152*rgba[4*i+1]+.0722*rgba[4*i+2])*219/255); return saltos(b,w,h) }
function saltos(b,w,h) {
  const n=[0,0], s=[0,0]
  for (let y=0;y<h;y+=3) for (let x=1;x<w;x++) { const k=Number(x%8!==0), d=Math.abs(b[y*w+x]-b[y*w+x-1]); if (d<12) { s[k]+=d; n[k]++ } }
  return s[0]/n[0]-s[1]/n[1]
}
// Fondos generados, siempre iguales: una foto con detalle, un degradado oscuro, un
// cielo liso y un clip que se mueve.
let semilla=7
const azar=()=>(semilla=(Math.imul(1664525,semilla)+1013904223)>>>0)/4294967296
function foto(ruta,w,h,pixel) {
  if (existsSync(ruta)) return ruta
  const c=createCanvas(w,h), g=c.getContext('2d'), d=g.createImageData(w,h)
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) { const v=pixel(x/w,y/h,x,y), i=4*(y*w+x); for (let k=0;k<3;k++) d.data[i+k]=v[k]+azar(); d.data[i+3]=255 }
  g.putImageData(d,0,0); writeFileSync(ruta,c.encodeSync('png')); return ruta
}
const DIR=process.env.SALIDA
mkdirSync(DIR,{recursive:true})
const red=Array.from({length:65536},azar), ruido=(x,y)=>{ const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b,q=(i,j)=>red[((b+j)&255)*256+((a+i)&255)]
  return (q(0,0)*(1-u)+q(1,0)*u)*(1-v)+(q(0,1)*(1-u)+q(1,1)*u)*v }
const detalle=(x,y)=>{ let s=0; for (const [k,p] of [[200,.35],[60,.25],[16,.2],[5,.12],[2,.08]]) s+=p*ruido(x/k,y/k); return s }
const IMAGENES={}, CLIPS={}
for (const [f,w,h] of [['v',1080,1920],['h',1920,1080]]) {
  IMAGENES['detalle'+f]=foto(DIR+'/detalle'+f+'.png',w,h,(u,v,x,y)=>{ const s=detalle(x,y); return [40+190*s,60+150*s,30+170*detalle(y+90,x)] })
  IMAGENES['oscuro'+f]=foto(DIR+'/oscuro'+f+'.png',w,h,(u,v)=>{ const s=Math.hypot(u-.5,(v-.4)*h/w); return [10+34*Math.max(0,1-s),12+22*Math.max(0,1-s),22+46*Math.max(0,1-s)] })
  IMAGENES['cielo'+f]=foto(DIR+'/cielo'+f+'.png',w,h,(u,v)=>[70+120*v,130+85*v,205+35*v])
}
CLIPS.movido=DIR+'/movido.mp4'
if (!existsSync(CLIPS.movido)) await correr(['-y','-f','lavfi','-i','mandelbrot=size=1920x1080:rate=60:maxiter=600:end_scale=0.05:end_pts=240','-t','4','-vf','noise=alls=6:allf=t','-c:v','libx264','-preset','veryfast','-crf','14','-pix_fmt','yuv420p',CLIPS.movido])
CLIPS.penumbra=DIR+'/penumbra.mp4'
if (!existsSync(CLIPS.penumbra)) await correr(['-y','-f','lavfi','-i','gradients=size=1920x1080:rate=60:c0=0x07080f:c1=0x2a2233:n=2:speed=0.03:seed=3','-t','4','-c:v','libx264','-preset','veryfast','-crf','14','-pix_fmt','yuv420p',CLIPS.penumbra])
function fondos({fps,formato,escenas}) {
  const k=formato[0], frase='Seeds sleep now. Until the rain comes back'
  const cambiar=v=>JSON.parse(JSON.stringify(v).replaceAll('*',k))
  return [{version:1,fps,idioma:'en',total:0,salidas:[{id:formato,formato,zonas:formato==='vertical'?zonas:horizontales}],
    escenas:[{id:'e',voz:[{toma:'a',frase}],...cambiar(escenas)}]},{a:ventanas(frase,14000)}]
}
const conFoto=(n,extra)=>({anim:'imagen',parametros:{imagen:n+'*',titulo:'Seeds sleep',...extra}})
const FONDOS={detalle:conFoto('detalle'),oscuro:conFoto('oscuro'),cielo:conFoto('cielo'),
  dato:{anim:'dato',parametros:{imagen:'oscuro*',etiqueta:'Seeds',valor:930,sufijo:' km',detalle:'under the snow'}},
  clip:{anim:'imagen',parametros:{clip:'movido',modo:'llena',titulo:'Seeds sleep'}},
  penumbra:{anim:'imagen',parametros:{clip:'penumbra',modo:'llena',titulo:'Seeds sleep'}},
  golpe:{anim:'imagen',parametros:{titulo:'Seeds sleep',planos:[{imagen:'detalle*'},{clip:'movido',modo:'llena',transicion:'golpe'},{imagen:'oscuro*',modo:'llena',centro:{x:.5},transicion:'golpe'}]}}}
const r=x=>x.toFixed(2)
const ys=v=>v.map(x=>r(x[0])).join(' ')

const fps=Number(process.argv[3]), nuevo=await motor('.')
const textos={corto:'Seeds sleep',una:'Sleep',medio:'Seeds sleep in the ground'}
const codificadores={hoy:{},sin:{x264:':no-deblock=1'},suave3:{x264:':deblock=-3,-3'},suave4:{x264:':deblock=-4,-4'},suave6:{x264:':deblock=-6,-6'}}
const suma={}
function anotar(caso,salidas,grupo='tarjetas') {
  console.log(fps+' '+caso+' | '+Object.entries(salidas).map(([n,s])=>n+' '+r(s.peor)+'@'+s.cuadro+' c'+r(s.c)+' o'+r(s.orden)+' q'+s.cuadritos.toFixed(3)+' d'+s.dos.toFixed(3)+' '+Math.round(s.bytes/1000)+'KB '+Math.round(s.tiempo)+'ms').join(' | '))
  for (const [n,s] of Object.entries(salidas)) { const t=suma[grupo+' '+n]??={n:0,pasan:0,peor:0,color:0,orden:0,bytes:0,ms:0,q:-9,d:-9}; t.d=Math.max(t.d,s.dos); t.orden=Math.max(t.orden,s.orden); t.q=Math.max(t.q,s.cuadritos)
    t.n++; t.pasan+=s.peor>1.55; t.peor=Math.max(t.peor,s.peor); t.color=Math.max(t.color,s.c); t.bytes+=s.bytes; t.ms+=s.tiempo }
}
const [cuales='todo',solo]=(process.argv[4]??'').split(':')
if (cuales!=='fondos') for (const formato of ['vertical','horizontal']) for (const [cual,texto] of Object.entries(textos)) for (const tamano of ['chico','normal','grande']) {
  const caso=[formato,cual,tamano].join(' ')
  try { anotar(caso,await medir(nuevo,{fps,texto,formato,estilo:{tamano}},{codificadores})) } catch(e) { console.log(fps,caso,e.codigo??e.stack) }
}
if (cuales!=='tarjetas') for (const formato of ['vertical','horizontal']) for (const [nombre,escenas] of Object.entries(FONDOS)) {
  if (solo && nombre!==solo) continue
  try { anotar(formato+' '+nombre,await medir(nuevo,{fps,formato,escenas,nombre,recorte:true},{codificadores}),nombre) } catch(e) { console.log(fps,formato,nombre,e.ingles??e.stack) }
}
for (const [n,t] of Object.entries(suma)) console.log('SUMA',fps,n,'casos',t.n,'pasan 1.55:',t.pasan,'peor Y',t.peor.toFixed(3),'peor color',r(t.color),'orden',r(t.orden),'cuadritos',t.q.toFixed(3),'dos',t.d.toFixed(3),'KB',Math.round(t.bytes/t.n/1000),'ms',Math.round(t.ms/t.n))
