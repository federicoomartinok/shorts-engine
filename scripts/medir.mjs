// Medición temporal: qué tan fiel sale cada cuadro de la entrada de un título.
// node scripts/medir.mjs commits | variantes <fps>
import { spawn } from 'node:child_process'
import { rmSync, statSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const zonas=[{nombre:'z',arriba:250,derecha:180,abajo:440,izquierda:60}]
const horizontales=[{nombre:'z',arriba:54,derecha:96,abajo:54,izquierda:96}]
const motor=async raiz=>{
  const m=f=>import(pathToFileURL(resolve(raiz,'src',f)))
  const [a,b,c,d,e]=await Promise.all(['leer.mjs','compilar.mjs','lienzo.mjs','firma.mjs','tarjeta.mjs'].map(m))
  return {...a,...b,...c,...d,...e}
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
  const [g,palabras]=guion(opciones)
  const datos=m.cargar(g,palabras)
  const modulos=variante && {tarjeta:{...m.tarjeta,componer:Object.fromEntries(Object.entries(m.tarjeta.componer).map(([k,f])=>
    [k,Object.assign((...a)=>variante(f(...a),a[2]),{campos:f.campos})]))}}
  const l=await m.compilar(datos,{salida:datos.salidas[0],...(modulos && {modulos})})
  const vertical=l.formato==='vertical', [w,h]=vertical?[1080,1920]:[1920,1080]
  const d=m.dibujante(l,modulos), firmas=[], cuadros=[]
  if (d.preparar) await d.preparar(l.escenas[0])
  const crudos=[]
  for (let f=0;f<l.cuadros;f++) {
    const rgba=Buffer.from(d.dibujar(f).data())
    firmas.push(m.firmar(rgba,w)); crudos.push(rgba)
    if (guardar?.includes(f)) cuadros.push([f,rgba])
  }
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
    salidas[nombre]={y,peor,cuadro:y.indexOf(peor),c:Math.max(...valores.map(v=>Math.max(v[1],v[2]))),bytes:statSync(mp4).size,tiempo}
    rmSync(mp4)
  }
  return salidas
}
const r=x=>x.toFixed(2)
const ys=v=>v.map(x=>r(x[0])).join(' ')

const fps=Number(process.argv[3]), nuevo=await motor('.')
const textos={corto:'Seeds sleep',una:'Sleep',medio:'Seeds sleep in the ground'}
const codificadores={base:{},weightp0:{x264:':weightp=0'},pskip0:{x264:':no-fast-pskip=1'},decimate0:{x264:':no-dct-decimate=1'},
  nada:{x264:':weightp=0:no-fast-pskip=1:no-dct-decimate=1'},psy0:{x264:':no-psy=1'},deblock0:{x264:':no-deblock=1'},crf8:{args:['-crf','8']},qp16:{args:['-crf','16'],x264:':qcomp=1.0'},
  scenecut0:{x264:':scenecut=0'},subme6:{x264:':subme=6'},ref1:{x264:':ref=1'},dct8:{x264:':partitions=all'},ultrafast:{args:['-preset','ultrafast']},medium:{args:['-preset','medium']}}
const suma={}
function anotar(caso,salidas) {
  console.log(fps+' '+caso+' | '+Object.entries(salidas).map(([n,s])=>n+' '+r(s.peor)+'@'+s.cuadro+' c'+r(s.c)).join(' | '))
  for (const [n,s] of Object.entries(salidas)) { const t=suma[n]??={n:0,pasan:0,peor:0,color:0,bytes:0,ms:0}
    t.n++; t.pasan+=s.peor>1.55; t.peor=Math.max(t.peor,s.peor); t.color=Math.max(t.color,s.c); t.bytes+=s.bytes; t.ms+=s.tiempo }
}
for (const formato of ['vertical','horizontal']) for (const [cual,texto] of Object.entries(textos)) for (const tamano of ['chico','normal','grande']) {
  const caso=[formato,cual,tamano].join(' '), probar=async(nombre,f)=>{ try { anotar(caso+nombre,await f()) } catch(e) { console.log(fps,caso+nombre,e.codigo??e.stack) } }
  await probar('',()=>medir(nuevo,{fps,texto,formato,estilo:{tamano}},{codificadores}))
}
for (const [n,t] of Object.entries(suma)) console.log('SUMA',fps,n,'casos',t.n,'pasan 1.55:',t.pasan,'peor Y',t.peor.toFixed(3),'peor color',r(t.color),'KB',Math.round(t.bytes/t.n/1000),'ms',Math.round(t.ms/t.n))
