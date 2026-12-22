import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { appendFileSync,mkdtempSync,readFileSync,rmSync } from 'node:fs'
import { tmpdir,setPriority } from 'node:os'
import { join } from 'node:path'
import { chequear } from '../src/index.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { argumentos } from '../src/clip.mjs'
import { tramos } from '../src/fondo.mjs'

setPriority(10)
const {salidas}=JSON.parse(readFileSync('ejemplos/demo/escenas.json'))
const horizontal=salidas.filter(s=>s.formato==='horizontal'), vertical=salidas.filter(s=>s.formato==='vertical')

// Un clip de dos segundos a 25 fps, sin pérdida. El cuadro n es un gris parejo que
// sube 4 niveles de luma por cuadro, y la mitad derecha tira al azul: de un píxel
// sale qué cuadro es y de qué lado del clip viene.
const dir=mkdtempSync(join(tmpdir(),'clip-'))
test.after(()=>rmSync(dir,{recursive:true,force:true}))
const RAMPA=join(dir,'rampa.mp4'), CUADROS=50
function generar(ruta,medida,extra=[]) {
  const r=spawnSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=black:s='+medida+':r=25:d=2,format=yuv420p,'+
    "geq=lum='16+4*N':cb='if(gt(X,W/2),176,128)':cr=128",'-c:v','libx264','-qp','0','-pix_fmt','yuv420p',...extra,ruta],
    {windowsHide:true,encoding:'utf8'})
  assert.equal(r.status,0,r.stderr)
}
generar(RAMPA,'960x540')
// El mismo, del tamaño que pide el vertical a pantalla llena.
const GRANDE=join(dir,'grande.mp4')
generar(GRANDE,'1920x1080',['-frames:v','30'])
const clips={rampa:RAMPA,grande:GRANDE}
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
  assert.deepEqual(ficha,{ancho:960,alto:540,duracion:2,fps:25,matriz:'smpte170m',rango:'tv'})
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
  assert.equal(args[args.indexOf('-vf')+1],'setpts=PTS/0.5,fps=30:start_time=0,crop=100:50:10:0,'+
    'scale=1920:960:flags=bicubic+accurate_rnd+full_chroma_int:in_color_matrix=bt709:in_range=tv,format=rgba,crop=1080:960:420:0,tpad=stop_mode=clone:stop=-1')
  assert.deepEqual(args.slice(-5),['-frames:v','45','-f','rawvideo','-'])
  assert.ok(args.includes('-an'))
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
  // En pantalla: con el clip a pantalla llena, la mitad azul empieza en el centro. Agrandado
  // desde el centro, un punto a la izquierda del centro sigue gris y los bordes no quedan vacíos.
  const planos=[{clip:'rampa',modo:'llena'},{clip:'rampa',inicio:0.4,modo:'llena',transicion:'golpe'}]
  const [linea]=await revisar({planos})
  const corte=linea.escenas[0].parametros.planos && tramos(planos,linea.escenas[0]).lista[1].desde
  assert.equal(cuadroDe(await mirar(t,linea,corte)),10)
  assert.equal((await mirar(t,linea,corte,0,0))[3],255)
  // El borde entre las mitades no se mueve: el golpe agranda desde el centro.
  assert.deepEqual([azul(await mirar(t,linea,corte,940,540)),azul(await mirar(t,linea,corte,980,540))],[false,true])
  // Una marca fuera del centro sí se corre: se compara el cuadro del golpe con uno ya quieto.
  const quieto=await mirar(t,linea,corte+10,300,540), golpe=await mirar(t,linea,corte,300,540)
  assert.equal(cuadroDe(quieto)-cuadroDe(golpe),10)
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
