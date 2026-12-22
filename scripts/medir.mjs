// Medición temporal: qué tan fiel sale cada cuadro de la entrada de un título.
// node scripts/medir.mjs commits | variantes <fps>
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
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
async function medir(m,opciones,{variante,guardar}={}) {
  const [g,palabras]=guion(opciones)
  const datos=m.cargar(g,palabras)
  const modulos=variante && {tarjeta:{...m.tarjeta,componer:Object.fromEntries(Object.entries(m.tarjeta.componer).map(([k,f])=>
    [k,Object.assign((...a)=>variante(f(...a),a[2]),{campos:f.campos})]))}}
  const l=await m.compilar(datos,{salida:datos.salidas[0],...(modulos && {modulos})})
  const vertical=l.formato==='vertical', [w,h]=vertical?[1080,1920]:[1920,1080]
  const d=m.dibujante(l,modulos), firmas=[], cuadros=[]
  if (d.preparar) await d.preparar(l.escenas[0])
  const mp4=process.env.SALIDA+'/'+(++n)+'.mp4'
  async function* pintar() {
    for (let f=0;f<l.cuadros;f++) {
      const rgba=Buffer.from(d.dibujar(f).data())
      firmas.push(m.firmar(rgba,w))
      if (guardar?.includes(f)) cuadros.push([f,rgba])
      yield rgba
    }
  }
  await correr(['-y','-f','rawvideo','-pix_fmt','rgba','-s',w+'x'+h,'-r',String(l.fps),'-i','pipe:0','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv','-c:v','libx264','-preset','veryfast','-threads:v','4','-crf','16',
    '-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709',mp4],pintar())
  const vistas=await correr(['-i',mp4,'-an','-vf','scale='+w/8+':'+h/8+':flags=area:in_h_chr_pos=128:in_v_chr_pos=128,format=yuv444p','-fps_mode','passthrough','-f','rawvideo','-'])
  const vista=f=>vistas.subarray(f*m.TAM,(f+1)*m.TAM)
  const valores=firmas.map((a,f)=>m.diferencias(a,vista(f),w/8))
  return {l,firmas,vista,valores,mp4,cuadros,w,h}
}
const r=x=>x.toFixed(2)
const ys=v=>v.map(x=>r(x[0])).join(' ')

if (process.argv[2]==='commits') {
  for (const raiz of process.argv.slice(3)) {
    try {
      const m=await motor(raiz), x=await medir(m,{fps:24,texto:'Seeds sleep'})
      console.log(raiz,'Y por cuadro:',ys(x.valores.slice(0,24)),'| peor',Math.max(...x.valores.map(v=>v[0])))
    } catch(e) { console.log(raiz,e.ingles??e.stack) }
  }
  // El cuadro 5: ¿se parece más al suyo o al anterior?
  const m=await motor('.'), x=await medir(m,{fps:24,texto:'Seeds sleep'},{guardar:[3,4,5,6,12]})
  const t=m.tarjeta.componer.vertical({escena:x.l.escenas[0],parametros:x.l.escenas[0].parametros,fps:24,linea:x.l},x.l.zona,(await import(pathToFileURL(resolve('src/texto.mjs')))).recursos(x.l.fuente)).find(t=>t.id==='texto')
  console.log('titulo',t.size,JSON.stringify(t.renglones),'escalas',t.golpe.escalas.slice(0,7).map(k=>k.toFixed(5)).join(' '))
  for (let f=3;f<9;f++) console.log('cuadro',f,'contra la referencia de',[f-2,f-1,f,f+1].map(g=>g+': '+m.diferencias(x.firmas[g],x.vista(f),135).map(r).join('/')).join('  '))
  const info=await correr(['-i',x.mp4,'-vf','showinfo','-f','null','-'])
  mkdirSync(process.env.SALIDA+'/cuadros',{recursive:true})
  const {createCanvas}=await import('@napi-rs/canvas')
  const png=(nombre,b)=>{ const c=createCanvas(x.w,x.h), k=c.getContext('2d'), i=k.createImageData(x.w,x.h); i.data.set(b); k.putImageData(i,0,0); writeFileSync(process.env.SALIDA+'/cuadros/'+nombre+'.png',c.toBuffer('image/png')) }
  const pleno=await correr(['-i',x.mp4,'-vf','scale=in_color_matrix=bt709:in_range=tv,format=rgba','-frames:v','13','-f','rawvideo','-'])
  const largo=x.w*x.h*4
  for (const [f,b] of x.cuadros) {
    const v=pleno.subarray(f*largo,(f+1)*largo); png('ref-'+f,b); png('video-'+f,v)
    let s=0,peor=0,mas=0
    for (let i=1;i<largo;i+=4) { const e=Math.abs(b[i]-v[i]); s+=e*e; if (e>peor) peor=e; if (e>40) mas++ }
    console.log('cuadro',f,'a tamaño completo, verde: PSNR',r(10*Math.log10(255**2*largo/4/s)),'peor',peor,'píxeles a más de 40:',mas)
  }
} else {
  const fps=Number(process.argv[3]), m=await motor('.')
  // Lo más lejos que llega un texto del punto desde el que crece.
  const alcance=(t,rec)=>Math.max(...t.renglones.flatMap(q=>{ const c=rec.medir(q.texto,t.size)
    return [c.width/2,Math.abs(q.y-t.golpe.y-c.actualBoundingBoxAscent),Math.abs(q.y-t.golpe.y+c.actualBoundingBoxDescent)] }))
  const cambiar=f=>(textos,rec)=>textos.map(t=>t.golpe ? {...t,golpe:{...t.golpe,escalas:t.golpe.escalas.map(k=>f(k,alcance(t,rec)))}} : t)
  const corte=px=>cambiar((k,a)=>(1-k)*a<px ? 1 : k)
  const variantes={actual:undefined,quieto:cambiar(()=>1),corte1:corte(1),corte2:corte(2),corte4:corte(4),enteros:cambiar((k,a)=>Math.round(k*a)/a)}
  const textos={corto:'Seeds sleep',una:'Sleep',largo:'Seeds sleep in the cold ground until spring comes back again'}
  for (const formato of ['vertical','horizontal']) for (const [cual,texto] of Object.entries(textos)) for (const tamano of ['chico','grande']) {
    const fila=[]
    for (const [nombre,variante] of [...Object.entries(variantes),['suave',undefined]]) {
      try {
        const x=await medir(m,{fps,texto,formato,estilo:{tamano,...(nombre==='suave' && {entrada:'suave'})}},{variante})
        const y=x.valores.map(v=>v[0]), peor=Math.max(...y), c=Math.max(...x.valores.map(v=>Math.max(v[1],v[2])))
        fila.push(nombre+' '+r(peor)+'@'+y.indexOf(peor)+' c'+r(c))
      } catch(e) { fila.push(nombre+' '+(e.codigo??e.message)) }
    }
    console.log([fps,formato,cual,tamano].join(' ')+' | '+fila.join(' | '))
  }
}
