import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { appendFileSync,mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { tmpdir,setPriority } from 'node:os'
import { join } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { chequear } from '../src/index.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { argumentos } from '../src/clip.mjs'
import { ajuste,crear,tramos } from '../src/fondo.mjs'
import { falloHijo } from '../src/errores.mjs'

setPriority(10)
const {salidas}=JSON.parse(readFileSync('ejemplos/demo/escenas.json'))
const horizontal=salidas.filter(s=>s.formato==='horizontal'), vertical=salidas.filter(s=>s.formato==='vertical')

// Un clip de dos segundos a 25 fps, sin pérdida. El cuadro n es un gris parejo que
// sube 4 niveles de luma por cuadro, y la mitad derecha tira al azul: de un píxel
// sale qué cuadro es y de qué lado del clip viene.
const dir=mkdtempSync(join(tmpdir(),'clip-'))
test.after(()=>rmSync(dir,{recursive:true,force:true}))
const RAMPA=join(dir,'rampa.mp4'), CUADROS=50
function generar(ruta,medida,extra=[],sonido=[],filtro='') {
  const r=spawnSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=black:s='+medida+':r=25:d=2,format=yuv420p,'+
    "geq=lum='16+4*N':cb='if(gt(X,W/2),176,128)':cr=128"+filtro,...sonido,'-c:v','libx264','-qp','0','-pix_fmt','yuv420p',...extra,ruta],
    {windowsHide:true,encoding:'utf8'})
  assert.equal(r.status,0,r.stderr)
}
generar(RAMPA,'960x540')
// El mismo, del tamaño que pide el vertical a pantalla llena.
const GRANDE=join(dir,'grande.mp4')
generar(GRANDE,'1920x1080',['-frames:v','30'])
// El mismo con dos segundos y medio de sonido: el archivo dura más que su imagen.
const SONORO=join(dir,'sonoro.mp4')
generar(SONORO,'960x540',['-c:a','aac'],['-f','lavfi','-i','sine=f=440:d=2.5'])
// Los primeros 50 cuadros de la rampa a 30 fps, sin sonido.
const TREINTA=join(dir,'treinta.mp4')
generar(TREINTA,'960x540',['-frames:v','50','-r','30'],[],',setpts=N/(30*TB)')
const clips={rampa:RAMPA,grande:GRANDE,sonoro:SONORO,treinta:TREINTA}
// De qué cuadro del clip sale un píxel, y si es de la mitad azul.
const cuadroDe=([r,g])=>Math.round((g*219/255)/4)
const azul=([r,g,b])=>b-r>40
const pixel=(ctx,x,y)=>[...ctx.getImageData(x,y,1,1).data]

const guion=(parametros,ventana=48000,otras=horizontal,fps=25)=>({version:1,fps,salidas:otras,total:0,
  escenas:[{id:'uno',anim:'imagen',voz:[],ventana,parametros}]})
const revisar=(parametros,...resto)=>chequear(guion(parametros,...resto),{clips,palabras:{}})
const codigos=async promesa=>{
  try { await promesa } catch(e) { return e.errores.map(d=>d.codigo) }
  return []
}
// El lienzo de una línea, con los cuadros que se pidan ya listos.
// Por defecto mira la mitad gris, lejos del borde con la azul.
async function mirar(t,linea,f,x=300,y=540) {
  const lienzo=mirar.lienzos.get(linea) ?? dibujante(linea)
  if (!mirar.lienzos.has(linea)) {
    mirar.lienzos.set(linea,lienzo)
    t.after(()=>lienzo.cerrar())
  }
  await lienzo.preparar(linea.escenas.find(e=>e.inicio<=f && f<e.fin),f)
  lienzo.dibujar(f)
  return pixel(lienzo.ctx,x,y)
}
mirar.lienzos=new Map()

test('un clip de fondo se chequea y la línea no guarda dónde está',async()=>{
  const [linea]=await revisar({clip:'rampa',modo:'llena'})
  assert.equal(linea.escenas[0].movimiento,true)
  const {sha256,...ficha}=linea.clips.rampa
  assert.match(sha256,/^[0-9a-f]{64}$/)
  assert.deepEqual(ficha,{ancho:960,alto:540,duracion:2,ultimo:1.96,fps:25,base:[1,12800],arranque:0,matriz:'smpte170m',rango:'tv'})
  assert.ok(!JSON.stringify(linea).includes('rampa.mp4'))
  // Una foto sigue sin marcarse como escena que cambia.
  const [quieta]=await chequear(guion({rotulo:'a',texto:'b'}),{palabras:{}}).catch(()=>[{escenas:[{}]}])
  assert.equal(quieta.escenas[0].movimiento,undefined)
})

test('cada cuadro sale del instante del clip que le toca',async t=>{
  const [linea]=await revisar({clip:'rampa',inicio:0.4,modo:'llena'})
  for (const f of [0,1,2,3,10,24]) assert.equal(cuadroDe(await mirar(t,linea,f)),10+f,'cuadro '+f)
})

test('pedir un cuadro anterior o uno lejano da el mismo que leyendo de corrido',async t=>{
  const [linea]=await revisar({clip:'rampa',inicio:0.2,modo:'llena'},72000)
  const seguido=[]
  for (let f=0;f<37;f++) seguido.push(cuadroDe(await mirar(t,linea,f)))
  assert.deepEqual(seguido,seguido.map((_,f)=>5+f))
  const [otra]=await revisar({clip:'rampa',inicio:0.2,modo:'llena'},72000)
  // Hacia atrás, de a un cuadro y con un salto más largo que lo que se lee de corrido.
  for (const f of [36,3,4,2,35,0]) assert.equal(cuadroDe(await mirar(t,otra,f)),5+f,'cuadro '+f)
})

test('la velocidad estira el clip y repite cuadros',async t=>{
  const [linea]=await revisar({clip:'rampa',inicio:0.4,velocidad:0.5,modo:'llena'})
  const vistos=[]
  for (let f=0;f<25;f++) vistos.push(cuadroDe(await mirar(t,linea,f)))
  assert.deepEqual(vistos,[...vistos].sort((a,b)=>a-b))
  assert.equal(vistos[0],10)
  // Doce cuadros de clip en un segundo, con uno de margen por el redondeo.
  assert.ok(Math.abs(vistos.at(-1)-22)<=1,String(vistos))
  assert.ok(new Set(vistos).size<=14)
})

test('un clip más corto que su plano se rechaza, salvo que se pida congelar',async t=>{
  assert.deepEqual(await codigos(revisar({clip:'rampa',inicio:1.5,modo:'llena'})),['CLIP_CORTO'])
  assert.deepEqual(await codigos(revisar({clip:'rampa',velocidad:2.5,modo:'llena'})),['CLIP_CORTO'])
  // Justo hasta el final entra: 25 cuadros desde el segundo uno.
  assert.deepEqual(await codigos(revisar({clip:'rampa',inicio:1,modo:'llena'})),[])
  const [linea]=await revisar({clip:'rampa',inicio:1.48,final:'congelar',modo:'llena'})
  assert.equal(cuadroDe(await mirar(t,linea,0)),37)
  for (const f of [12,13,20,24]) assert.equal(cuadroDe(await mirar(t,linea,f)),CUADROS-1,'cuadro '+f)
  // Volver a abrir pasado el final también da el último cuadro.
  const [otra]=await revisar({clip:'rampa',inicio:1.48,final:'congelar',modo:'llena'})
  assert.equal(cuadroDe(await mirar(t,otra,24)),CUADROS-1)
})

for (const fps of [24,25,30,50,60]) for (const ext of ['mp4','mkv'])
test(ext+' at '+fps+' fps: a shot takes every frame of the clip and not one more',async()=>{
  const ruta=join(dir,'justo-'+fps+'.'+ext), n=fps+fps/2|0
  const r=spawnSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=gray:s=960x540:r='+fps,'-frames:v',String(n),
    '-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p',ruta],{windowsHide:true,encoding:'utf8'})
  assert.equal(r.status,0,r.stderr)
  // Once through the whole check. The other lengths use the same clip data.
  const parametros={clip:'c',modo:'llena'}
  const [linea]=await chequear(guion(parametros,n*48000/fps,horizontal,fps),{clips:{c:ruta},palabras:{}})
  const mal=(cuadros,extra)=>{
    const codigos=ajuste(linea,{id:'uno',inicio:0,fin:cuadros},[{...parametros,...extra}],()=>[]).map(d=>d.codigo)
    return codigos.length ? codigos : 'fits'
  }
  assert.equal(mal(n),'fits')
  assert.deepEqual(mal(n+1),['CLIP_CORTO'])
  assert.equal(mal(n+1,{final:'congelar'}),'fits')
  assert.equal(mal(n-5,{inicio:5/fps}),'fits')
  assert.deepEqual(mal(n-4,{inicio:5/fps}),['CLIP_CORTO'])
  // Half speed shows each frame twice. Double speed shows one of every two.
  assert.equal(mal(2*n,{velocidad:0.5}),'fits')
  assert.deepEqual(mal(2*n+1,{velocidad:0.5}),['CLIP_CORTO'])
  assert.equal(mal(Math.ceil(n/2),{velocidad:2}),'fits')
  assert.deepEqual(mal(Math.ceil(n/2)+1,{velocidad:2}),['CLIP_CORTO'])
})

test('varios planos en una escena: partes iguales, o donde dice en',async t=>{
  const planos=[{clip:'rampa',modo:'llena'},{clip:'rampa',inicio:1,modo:'llena'},{clip:'rampa',inicio:0.4,modo:'llena'}]
  const [linea]=await revisar({planos},72000)
  const e=linea.escenas[0]
  assert.deepEqual(tramos(planos,e).lista.map(p=>[p.desde,p.hasta]),[[0,13],[13,25],[25,38]])
  assert.deepEqual([cuadroDe(await mirar(t,linea,12)),cuadroDe(await mirar(t,linea,13)),cuadroDe(await mirar(t,linea,25))],[12,25,10])
  const conTiempo=[planos[0],{...planos[1],en:0.2},{...planos[2],en:1}]
  const [otra]=await revisar({planos:conTiempo},72000)
  assert.deepEqual([4,5,24,25].map(f=>tramos(otra.escenas[0].parametros.planos,otra.escenas[0]).lista
    .findIndex(p=>p.desde<=f && f<p.hasta)),[0,1,1,2])
  assert.equal(cuadroDe(await mirar(t,otra,5)),25)
  for (const mal of [
    [planos[0],{...planos[1],en:0.5},planos[2]],
    [{...planos[0],en:0.1},{...planos[1],en:0.5}],
    [planos[0],{...planos[1],en:1},{...planos[2],en:0.5}]
  ]) assert.deepEqual(await codigos(revisar({planos:mal},72000)),['PLANOS_DESORDENADOS'])
})

test('recorte elige la parte del clip y centro qué queda a la vista',async t=>{
  // Entero, a pantalla llena en horizontal: la mitad derecha es la azul.
  const [entero]=await revisar({clip:'rampa',modo:'llena'})
  assert.deepEqual([azul(await mirar(t,entero,0,400,540)),azul(await mirar(t,entero,0,1500,540))],[false,true])
  const [derecha]=await revisar({clip:'rampa',modo:'entera',recorte:{x:0.5,y:0,ancho:0.5,alto:1}})
  assert.deepEqual([azul(await mirar(t,derecha,0,300,540)),azul(await mirar(t,derecha,0,1600,540))],[true,true])
  // En vertical la fuente sobra a los costados: centro decide cuál se ve.
  const en=x=>revisar({clip:'grande',modo:'llena',centro:{x}},48000,vertical)
  const [[izq],[der]]=[await en(0),await en(1)]
  assert.deepEqual([azul(await mirar(t,izq,0,540,960)),azul(await mirar(t,der,0,540,960))],[false,true])
  assert.deepEqual(await codigos(revisar({clip:'grande',modo:'llena',final:'congelar',recorte:{x:0.5,y:0,ancho:0.6,alto:1}})),['RECORTE_INVALIDO'])
})

test('en modo entera el clip va completo sobre su propio desenfoque',async t=>{
  const [linea]=await revisar({clip:'rampa',inicio:0.8,modo:'entera'},48000,vertical)
  const centro=await mirar(t,linea,0,300,960), arriba=await mirar(t,linea,0,300,60)
  assert.equal(cuadroDe(centro),20)
  // Detrás va oscurecido: más bajo que el clip y sin transparencia.
  assert.ok(arriba[1]<centro[1]-10 && arriba[3]===255,String(arriba))
  assert.equal(cuadroDe(await mirar(t,linea,5,300,960)),25)
})

test('un clip que falta, uno chico y uno que no es video dicen qué pasa',async()=>{
  assert.deepEqual(await codigos(revisar({clip:'otro',modo:'llena'})),['CLIP_FALTA'])
  const chico=join(dir,'chico.mp4'), roto=join(dir,'roto.mp4')
  generar(chico,'320x180',['-frames:v','5'])
  appendFileSync(roto,'esto no es un video')
  const con=rutas=>chequear(guion({clip:'c',modo:'llena',final:'congelar'}),{clips:rutas,palabras:{}})
  assert.deepEqual(await codigos(con({c:chico})),['CLIP_CHICO'])
  assert.deepEqual(await codigos(con({c:roto})),['CLIP_ILEGIBLE'])
  assert.deepEqual(await codigos(con({c:join(dir,'no-esta.mp4')})),['CLIP_FALTA'])
})

test('lo que se le pide a FFmpeg para un tramo',()=>{
  const args=argumentos('a.mp4',{matriz:'bt709',rango:'tv'},{inicio:1.25,velocidad:0.5,fps:30,
    recorte:{x:10,y:0,w:100,h:50},ancho:1920,alto:960,ventana:{x:420,y:0,w:1080,h:960},cuadros:45})
  assert.deepEqual(args.slice(args.indexOf('-ss'),args.indexOf('-ss')+4),['-ss','1.250000','-i','a.mp4'])
  const resto='crop=100:50:10:0,scale=1920:960:flags=bicubic+accurate_rnd+full_chroma_int:in_color_matrix=bt709:in_range=tv,format=rgba,crop=1080:960:420:0'
  assert.equal(args[args.indexOf('-vf')+1],'tpad=stop_mode=clone:stop=-1,setpts=PTS/0.5,fps=30:start_time=0,'+resto)
  assert.deepEqual(args.slice(-7),['-fps_mode','passthrough','-frames:v','45','-f','rawvideo','-'])
  assert.ok(args.includes('-an'))
  // Al reabrir en el cuadro 300 se busca un segundo antes y se corren los tiempos
  // lo mismo que la búsqueda, en unidades de la pista. Pasado el final, un segundo
  // antes del último cuadro.
  const ficha={matriz:'bt709',rango:'tv',ultimo:9.96,base:[1,12800],arranque:0}
  const tramo={inicio:1.25,velocidad:0.5,fps:30,recorte:{x:10,y:0,w:100,h:50},ancho:1920,alto:960,ventana:{x:420,y:0,w:1080,h:960},cuadros:45}
  const lejos=argumentos('a.mp4',ficha,{...tramo,salto:300})
  assert.equal(lejos[lejos.indexOf('-ss')+1],'5.250000')
  assert.equal(lejos[lejos.indexOf('-vf')+1],'tpad=stop_mode=clone:stop=-1,setpts=(PTS+51200)/0.5,fps=30:start_time=0,trim=start_frame=300,'+resto)
  const pasado=argumentos('a.mp4',ficha,{...tramo,salto:900})
  assert.equal(pasado[pasado.indexOf('-ss')+1],'8.960000')
  // Cerca del inicio del plano se lee desde ahí, igual que de corrido.
  const cerca=argumentos('a.mp4',ficha,{...tramo,salto:40})
  assert.equal(cerca[cerca.indexOf('-ss')+1],'1.250000')
  assert.equal(cerca[cerca.indexOf('-vf')+1],'tpad=stop_mode=clone:stop=-1,setpts=PTS/0.5,fps=30:start_time=0,trim=start_frame=40,'+resto)
})

// De corrido y reabriendo en cada cuadro pedido: tiene que salir lo mismo, antes
// y después del final del clip.
for (const [velocidad,fps] of [[0.5,25],[1,25],[2,25],[3,25],[4,25],[0.5,30],[1.4,30],[3,60]])
  test('a velocidad '+velocidad+' y '+fps+' fps, reabrir da el mismo cuadro que leer de corrido y el final queda quieto',async t=>{
    const parametros={clip:'rampa',inicio:0.2,velocidad,final:'congelar',modo:'llena'}
    // Lo que tarda el clip en terminarse a esta velocidad, y un segundo y medio más.
    const cuadros=Math.ceil((1.8/velocidad+1.5)*fps), ventana=cuadros*48000/fps
    const [linea]=await revisar(parametros,ventana,horizontal,fps)
    const seguido=[]
    for (let f=0;f<cuadros;f++) seguido.push(cuadroDe(await mirar(t,linea,f)))
    // Con el clip acelerado, en el primer cuadro de la salida ya puede tocar el siguiente del clip.
    assert.ok(seguido[0]===5 || velocidad>2 && seguido[0]===6,String(seguido[0]))
    assert.equal(seguido.at(-1),CUADROS-1)
    assert.deepEqual(seguido,[...seguido].sort((a,b)=>a-b))
    const fin=seguido.indexOf(CUADROS-1)
    const [otra]=await revisar(parametros,ventana,horizontal,fps)
    // Cada pedido obliga a abrir de nuevo: hacia atrás o a más de 30 cuadros.
    for (const f of [cuadros-1,1,fin+2,Math.max(2,fin-3),fin,3,Math.max(4,fin-1)])
      assert.equal(cuadroDe(await mirar(t,otra,f)),seguido[f],'cuadro '+f)
  })

// Después de reabrir se sigue leyendo de corrido: esos cuadros también tienen que
// ser los de la lectura seguida. Con un clip que trae sonido, FFmpeg repetía el
// cuadro reabierto y los siguientes salían atrasados.
// Con otros fps de salida que los del clip, también: es donde se nota si FFmpeg
// pierde el ritmo del video después de reabrir.
for (const [clip,de,velocidad,fps] of [['sonoro',25,0.5,30],['sonoro',25,1,25],['sonoro',25,3,60],['treinta',30,1,60],['treinta',30,1,30]])
  test(clip+' a velocidad '+velocidad+' y '+fps+' fps: los cuadros que siguen a una reapertura son los de la lectura de corrido',async t=>{
    const parametros={clip,velocidad,final:'congelar',modo:'llena'}
    // Los cuadros de salida que caen dentro del clip, y algunos más.
    const dentro=Math.floor(CUADROS/de*fps/velocidad), cuadros=dentro+10, ventana=cuadros*48000/fps
    const revisar=(p,v)=>chequear(guion(p,v,horizontal,fps),{clips,palabras:{}})
    const [linea]=await revisar(parametros,ventana)
    assert.equal(linea.clips[clip].fps,de)
    const seguido=[]
    for (let f=0;f<cuadros;f++) seguido.push(cuadroDe(await mirar(t,linea,f)))
    const [otra]=await revisar(parametros,ventana)
    // Una reapertura hacia atrás y, si el plano da, otra a más de 30 cuadros;
    // después de cada una, varios cuadros seguidos y salteados.
    const pedidos=[dentro-2,3,4,5,8,11,...(dentro>=50 ? [dentro-5,dentro-4,dentro-2,dentro-1] : [])]
    const vistos=[]
    for (const f of pedidos) vistos.push(cuadroDe(await mirar(t,otra,f)))
    assert.deepEqual(vistos,pedidos.map(f=>seguido[f]),'pedidos '+pedidos)
    // La comparación sirve: entre los pedidos seguidos el clip avanza.
    assert.ok(seguido[11]>seguido[3] && seguido[dentro-1]>seguido[11],String(seguido))
  })

test('con el sonido más largo que la imagen, la duración es la de la imagen',async t=>{
  const [linea]=await revisar({clip:'sonoro',modo:'llena'})
  assert.equal(linea.clips.sonoro.duracion,2)
  assert.equal(linea.clips.sonoro.ultimo,1.96)
  // El plano pide hasta 2,06 s: hay sonido pero no imagen.
  assert.deepEqual(await codigos(revisar({clip:'sonoro',inicio:1.1,modo:'llena'})),['CLIP_CORTO'])
  // Empezar donde ya no hay imagen no se puede ni congelando.
  assert.deepEqual(await codigos(revisar({clip:'sonoro',inicio:2.1,final:'congelar',modo:'llena'})),['CLIP_CORTO'])
  assert.deepEqual(await codigos(revisar({clip:'sonoro',inicio:1.96,final:'congelar',modo:'llena'})),[])
  const [quieta]=await revisar({clip:'sonoro',inicio:1.48,final:'congelar',modo:'llena'},96000)
  assert.equal(cuadroDe(await mirar(t,quieta,0)),37)
  // Reabrir entre el final de la imagen y el del sonido, y más allá.
  for (const f of [49,12,40,13]) assert.equal(cuadroDe(await mirar(t,quieta,f)),CUADROS-1,'cuadro '+f)
})

test('un plano corto y lento que empieza después del último cuadro se rechaza',async()=>{
  const corto=inicio=>codigos(revisar({clip:'rampa',inicio,velocidad:0.1,modo:'llena'},48000*7/25))
  assert.deepEqual(await corto(1.97),['CLIP_CORTO'])
  assert.deepEqual(await corto(1.96),[])
})

test('CLIP_CORTO aconseja un inicio que pasa, aunque el último cuadro no caiga en centésimos',()=>{
  // 60 cuadros a 30 fps: el último está en 1,966667 s.
  const linea={formato:'horizontal',salida:'s',fps:30,clips:{c:{ancho:1920,alto:1080,duracion:2,ultimo:59/30}}}
  const errores=inicio=>ajuste(linea,{id:'e',inicio:0,fin:30},[{clip:'c',modo:'llena',inicio,final:'congelar'}],()=>[])
  const [e,...mas]=errores(1.97)
  assert.deepEqual([e.codigo,mas.length],['CLIP_CORTO',0])
  const [,aconseja]=e.mensaje.match(/último cuadro está en (\S+) s/)
  assert.equal(aconseja,'1.96')
  assert.match(e.ingles,/1\.96/)
  assert.deepEqual(errores(Number(aconseja)),[])
})

test('en un clip con más de un segundo entre dos cuadros, reabrir da el mismo que leer de corrido',async t=>{
  // Los cuadros 0 a 9 y 40 a 49 del clip de siempre, en su tiempo: 1,24 s sin cuadros.
  const salteado=join(dir,'salteado.mp4')
  generar(salteado,'960x540',['-fps_mode','vfr'],[],",select='lt(n,10)+gte(n,40)'")
  const con=()=>chequear(guion({clip:'c',final:'congelar',modo:'llena'},120000),{clips:{c:salteado},palabras:{}})
  const [linea]=await con()
  assert.equal(linea.clips.c.hueco,1.24)
  const seguido=[]
  for (let f=0;f<62;f++) seguido.push(cuadroDe(await mirar(t,linea,f)))
  assert.deepEqual([seguido[9],seguido[38],seguido[41],seguido[61]],[9,9,41,49],String(seguido))
  const [otra]=await con()
  for (const f of [38,5,39,45,12,61]) assert.equal(cuadroDe(await mirar(t,otra,f)),seguido[f],'cuadro '+f)
})

test('al pasar de un plano al siguiente se cierra el FFmpeg del anterior',async()=>{
  const planos=[{clip:'rampa',modo:'entera'},{clip:'rampa',inicio:1,modo:'entera'},{clip:'rampa',inicio:0.5,modo:'entera'}]
  const [linea]=await revisar({planos},72000)
  const e=linea.escenas[0], fondo=crear(linea,e,planos,()=>[])
  try {
    for (const f of [e.inicio,e.inicio+13,e.inicio+26,e.inicio+2]) {
      await fondo.preparar(f)
      assert.equal(fondo.abiertos(),1,'cuadro '+f)
    }
  } finally { await fondo.cerrar() }
  assert.equal(fondo.abiertos(),0)
})

test('un clip HDR se rechaza y uno de píxeles no cuadrados se ve sin deformar',async t=>{
  const hdr=join(dir,'hdr.mp4'), ancho=join(dir,'ancho.mp4')
  generar(hdr,'960x540',['-frames:v','5','-color_primaries','bt2020','-color_trc','smpte2084','-colorspace','bt2020nc'])
  // 720 × 540 con píxeles 4:3: se ve de 960 × 540.
  generar(ancho,'720x540',['-frames:v','30','-vf','setsar=4/3'])
  const con=(clip,parametros)=>chequear(guion({clip:'c',modo:'entera',...parametros}),{clips:{c:clip},palabras:{}})
  assert.deepEqual(await codigos(con(hdr)),['CLIP_HDR'])
  const [linea]=await con(ancho,{inicio:0.2})
  assert.deepEqual([linea.clips.c.ancho,linea.clips.c.alto],[960,540])
  // Llena el cuadro de lado a lado: en el borde izquierdo está el clip y no su desenfoque.
  for (const x of [4,300,900]) assert.equal(cuadroDe(await mirar(t,linea,3,x)),8,'x '+x)
  assert.ok(azul(await mirar(t,linea,3,1900)))
})

test('el golpe agranda el plano al entrar y lo deja en su tamaño en 0,3 s',async t=>{
  const {agrandado,GOLPE}=await import('../src/fondo.mjs')
  const p={transicion:'golpe',desde:100}
  assert.equal(agrandado(p,100,30),1+GOLPE.escala)
  const serie=Array.from({length:12},(_,k)=>agrandado(p,100+k,30))
  // Baja siempre, rápido al principio, y desde el noveno cuadro ya no hay nada.
  for (let k=1;k<9;k++) assert.ok(serie[k]<serie[k-1] && serie[k]>1,String(serie))
  assert.ok(serie[0]-serie[1]>serie[7]-serie[8])
  assert.deepEqual(serie.slice(9),[1,1,1])
  assert.equal(agrandado({desde:100},100,30),1)
})

test('en pantalla, el golpe corre lo que está fuera del centro y no deja bordes vacíos',async t=>{
  // Verde con un cuadrado blanco de 40 px arriba a la izquierda, lejos del centro.
  const lienzo=createCanvas(1920,1080), c=lienzo.getContext('2d')
  c.fillStyle='rgb(0,160,0)'
  c.fillRect(0,0,1920,1080)
  c.fillStyle='#fff'
  c.fillRect(400,300,40,40)
  const marca=join(dir,'marca.png')
  writeFileSync(marca,lienzo.encodeSync('png'))
  const foto={imagen:'marca',modo:'llena',centro:{x:0.5,y:0.5}}
  const con=async transicion=>{
    const planos=[foto,{...foto,...transicion}]
    const [linea]=await chequear(guion({planos}),{imagenes:{marca},palabras:{}})
    return [linea,tramos(planos,linea.escenas[0]).lista[1].desde]
  }
  const [sin,corte]=await con({}), [golpe]=await con({transicion:'golpe'})
  const blanco=p=>p[0]>200 && p[2]>200, verde=p=>p[0]<40 && p[1]>120 && p[2]<40
  // El mismo cuadro, el del corte. Agrandado 8 % desde el centro, el cuadrado
  // queda entre x 355 y 398 e y 281 y 324.
  for (const [x,y,quieto,agrandado] of [[377,302,false,true],[436,336,true,false],[420,320,true,false]]) {
    assert.equal(blanco(await mirar(t,sin,corte,x,y)),quieto,'sin golpe '+x)
    assert.equal(blanco(await mirar(t,golpe,corte,x,y)),agrandado,'con golpe '+x)
  }
  // Las esquinas siguen cubiertas por la foto, no por el fondo.
  for (const [x,y] of [[0,0],[1919,0],[0,1079],[1919,1079]]) assert.ok(verde(await mirar(t,golpe,corte,x,y)),x+','+y)
  // Pasados los 0,3 s está donde va, y antes del corte el primer plano no se agranda.
  assert.ok(blanco(await mirar(t,golpe,corte+8,420,320)))
  assert.ok(blanco(await mirar(t,golpe,corte-1,420,320)))
})

test('la transición de un plano vale aunque un formato use otra foto',async()=>{
  const {imagen}=await import('../src/imagen.mjs')
  const p={imagen:'a',modo:'llena',centro:{x:0.2},transicion:'golpe',vertical:{imagen:'b'}}
  assert.deepEqual(imagen.fondo(p,'vertical'),[{modo:'entera',transicion:'golpe',imagen:'b'}])
  assert.deepEqual(imagen.fondo(p,'horizontal'),[{imagen:'a',modo:'llena',centro:{x:0.2},transicion:'golpe'}])
})

test('el aviso de un plano que empieza tarde dice dónde está el último cuadro',async()=>{
  const e=await revisar({clip:'rampa',inicio:1.97,velocidad:0.1,modo:'llena'},48000*7/25).catch(e=>e)
  const [d]=e.errores
  assert.equal(d.ultimo,'1.96')
  assert.match(d.ingles,/starts at 1\.97 s and the last frame of the clip is at 1\.96 s/)
  const [largo]=(await revisar({clip:'rampa',inicio:1.5,modo:'llena'}).catch(e=>e)).errores
  assert.match(largo.ingles,/needs the clip up to 2\.50 s and the clip is 2\.00 s long/)
})

test('al cerrar el lienzo, FFmpeg ya soltó el clip',async()=>{
  // Un clip propio, a medio leer: en Windows no se puede borrar mientras FFmpeg lo tiene abierto.
  const propio=join(dir,'propio.mp4')
  generar(propio,'960x540')
  const [linea]=await chequear(guion({clip:'c',modo:'llena'}),{clips:{c:propio},palabras:{}})
  const lienzo=dibujante(linea)
  await lienzo.preparar(linea.escenas[0],3)
  await lienzo.cerrar()
  rmSync(propio)
  // Cerrar dos veces, o sin haber abierto nada, no falla.
  await lienzo.cerrar()
  await dibujante(linea).cerrar()
})

test('si falla la lectura de un clip, el error dice qué clip y qué escena, también por el codificador',async()=>{
  const [linea]=await revisar({clip:'rampa',modo:'entera'})
  // Un plano que empieza después del final del clip: FFmpeg termina sin dar el cuadro.
  const e=linea.escenas[0], fondo=crear(linea,e,[{clip:'rampa',inicio:999,modo:'entera'}],()=>[])
  const fallo=await fondo.preparar(e.inicio).then(()=>assert.fail('leyó'),f=>f).finally(()=>fondo.cerrar())
  assert.deepEqual([fallo.codigo,fallo.errores[0].clip,fallo.errores[0].escena],['PROCESO_FALLIDO','rampa','uno'])
  assert.match(fallo.ingles,/^Scene uno, Clip rampa — /)
  // El codificador cambia la etapa y el paso, y deja lo demás.
  const [d]=falloHijo(fallo,{etapa:'CODIFICADOR',paso:'encoding'},1,0,'').errores
  assert.deepEqual([d.codigo,d.clip,d.escena,d.etapa,d.paso],['PROCESO_FALLIDO','rampa','uno','CODIFICADOR','encoding'])
})
