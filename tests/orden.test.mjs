// El orden de los cuadros cuando la imagen se mueve despacio. Las imágenes no son
// las que se usaron para elegir CAMBIA.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync,mkdtempSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { createCanvas } from '@napi-rs/canvas'
import { chequear } from '../src/index.mjs'
import { componer } from '../src/componer.mjs'
import { verificar,vistas } from '../src/verificar.mjs'
import { comparar,lector,parecido,vecinos,CAMBIA,DISTINTO,CELDAS,TAM } from '../src/firma.mjs'
import { FORMATOS } from '../src/formatos.mjs'
import { imagen } from '../src/imagen.mjs'
import { salidaDe } from './comun.mjs'

setPriority(10)

const PINTAR={
  lisa(c,w,h) {
    c.fillStyle='#e8f0f8'
    c.fillRect(0,0,w,h)
    c.fillStyle='#101418'
    c.fillRect(0,0,w*.17,h)
    c.fillRect(0,h*.83,w,h)
  },
  detalle(c,w,h) {
    let s=11
    const azar=()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/2**32
    for (let i=0;i<40000;i++) {
      c.fillStyle='rgb('+[azar()*255|0,azar()*255|0,azar()*255|0]+')'
      c.fillRect(azar()*w,azar()*h,4+azar()*24,2+azar()*12)
    }
  },
  degradado(c,w,h) {
    const g=c.createLinearGradient(0,0,w,h)
    g.addColorStop(0,'#103050')
    g.addColorStop(1,'#f0c080')
    c.fillStyle=g
    c.fillRect(0,0,w,h)
  }
}
const lienzos={}
function pintada(nombre,w,h) {
  return lienzos[nombre+w]??=(()=>{
    const c=createCanvas(w,h)
    PINTAR[nombre](c.getContext('2d'),w,h)
    return c
  })()
}

// Se acerca a velocidad por ciento por segundo. Lo más lento que admite un guion es 1.
const vacio=()=>[]
const lenta={nombre:'lenta',version:1,ejemplo:{pinta:'lisa',velocidad:1},
  esquema:{type:'object',additionalProperties:false,required:['pinta','velocidad'],properties:{pinta:{type:'string'},velocidad:{type:'number'}}},
  componer:{horizontal:vacio,vertical:vacio},
  dibujar(ctx,f,textos,{escena,linea}) {
    const {width:w,height:h}=ctx.canvas, k=(1+escena.parametros.velocidad/100)**((f-escena.inicio)/linea.fps)
    ctx.imageSmoothingQuality='medium'
    ctx.drawImage(pintada(escena.parametros.pinta,w*1.25,h*1.25),(w-w*k)/2,(h-h*k)/2,w*k,h*k)
  }}
const con=orden=>Object.fromEntries([lenta,imagen].map(m=>
  [m.nombre,{...m,dibujar:(ctx,f,...resto)=>m.dibujar(ctx,orden(f),...resto)}]))

// Pasa o no pasa un tramo de cuadros, y cuántos pares quedan sin ordenar.
function revisar(firmas,vista,desde,hasta,columnas,fps) {
  let i=desde
  const control=comparar({siguiente:()=>firmas[i++]},hasta-desde,columnas,fps)
  try {
    vista.slice(desde,hasta).forEach(control.recibir)
    control.terminar()
    return {sinOrden:control.sinOrden}
  } catch(e) { return {codigo:e.codigo} }
}

for (const formato of Object.keys(FORMATOS)) for (const fps of [30,60])
test(formato+' a '+fps+' fps: el orden se controla con la imagen en movimiento lento',async t=>{
  mkdirSync('build',{recursive:true})
  const raiz=mkdtempSync('build/orden-')
  t.after(()=>rmSync(raiz,{recursive:true,force:true}))
  const {ancho,alto}=FORMATOS[formato], casos=[['detalle',1],['degradado',1],['lisa',4*fps/30],['lisa',1]]
  writeFileSync(raiz+'/foto.png',pintada('detalle',ancho,alto).encodeSync('png'))
  const [l]=await chequear({version:1,fps,total:0,salidas:[salidaDe(formato)],escenas:[
    ...casos.map(([pinta,velocidad])=>({id:pinta+velocidad,anim:'lenta',voz:[],ventana:48000,parametros:{pinta,velocidad}})),
    {id:'quieta',anim:'imagen',voz:[{toma:'a',frase:'uno dos'}],ventana:48000,parametros:{imagen:'foto'}}
  ]},{modulos:con(f=>f),imagenes:{foto:raiz+'/foto.png'},
    palabras:{a:[{palabra:'uno',inicio:0,fin:24000},{palabra:'dos',inicio:24000,fin:48000}]}})

  // En la primera mitad de cada escena, dos cuadros seguidos intercambiados. En
  // la segunda, uno repetido. En la quieta, el subtítulo cambia un cuadro tarde.
  const medio=fps/2, cambio=Math.floor(medio/2), repetido=medio+cambio
  const malo=f=>{
    const n=f%fps
    if (f>=casos.length*fps) return n===medio?f-1:f
    return n===cambio?f+1:n===cambio+1||n===repetido?f-1:f
  }
  const leidas={}
  for (const [nombre,orden] of [['bueno',f=>f],['malo',malo]]) {
    const dir=raiz+'/'+nombre
    mkdirSync(dir)
    await componer(l,dir,{modulos:con(orden)})
    leidas[nombre]=[]
    await vistas(dir+'/salida.part.mp4',formato,b=>leidas[nombre].push(Buffer.from(b)))
    assert.equal(leidas[nombre].length,(casos.length+1)*fps)
  }
  const referencia=lector(raiz+'/bueno/firmas.bin'), firmas=l.escenas.flatMap(e=>
    Array.from({length:e.fin-e.inicio},()=>referencia.siguiente()))
  referencia.cerrar()

  // Cuánto más lejos queda el vecino que el cuadro propio. Menos de 1 es rechazo.
  function margen(vista,f,desde,hasta,cambia) {
    let menor={margen:Infinity}
    for (let j=Math.max(desde,f-vecinos(fps));j<Math.min(hasta,f+vecinos(fps)+1);j++) {
      const {peor,costo,ajeno}=parecido(firmas[f],firmas[j],vista[f],cambia)
      if (peor>DISTINTO && ajeno/costo<menor.margen) menor={margen:ajeno/costo,f:f-desde,j:j-desde,costo,ajeno}
    }
    return menor
  }
  const {bueno,malo:mala}=leidas, tramo=(v,a,b)=>revisar(firmas,v,a,b,ancho/8,fps)
  const fallas=[], exigir=(ok,...que)=>{ if (!ok) fallas.push(que.join(' ')) }
  let pares=0
  for (const [i,{id,inicio,fin}] of l.escenas.entries()) {
    const corte=inicio+medio, cuadros=Array.from({length:fps},(_,n)=>inicio+n)
    const alterados=cuadros.filter(f=>malo(f)!==f)
    for (const cambia of [0,1,2,3]) t.diagnostic([formato,fps,id,'corte '+cambia,
      'peor bueno '+JSON.stringify(cuadros.map(f=>margen(bueno,f,inicio,fin,cambia)).sort((p,q)=>p.margen-q.margen)[0]),
      'mejor malo '+Math.max(...alterados.map(f=>margen(mala,f,inicio,fin,cambia).margen)).toFixed(3)].join(' | '))
    const bien=tramo(bueno,inicio,fin)
    // Límite conocido: con bordes nítidos sobre un fondo liso que se corren menos de
    // medio píxel por cuadro, x264 deja un video bueno más parecido al vecino. Se mide
    // y no se exige que pase.
    if (id!=='lisa1') exigir(!bien.codigo,id,bien.codigo)
    pares+=bien.sinOrden??0
    t.diagnostic(id+' bueno '+JSON.stringify(bien))
    if (i===casos.length) {
      assert.match(tramo(mala,inicio,fin).codigo,/^IMAGEN_/)
      assert.ok(margen(mala,corte,inicio,fin,CAMBIA).margen<1)
      continue
    }
    // El cambiado con el que sigue y el repetido con el anterior.
    for (const [a,b,f] of [[inicio,corte,inicio+cambio+1],[corte,fin,inicio+repetido]]) {
      const r=tramo(mala,a,b)
      const salto=firmas[f].subarray(0,CELDAS).reduce((m,v,k)=>Math.max(m,Math.abs(v-firmas[f-1][k])),0)
      t.diagnostic(id+' alterado, salto '+salto+' '+JSON.stringify(r))
      exigir(r.codigo || salto<=DISTINTO && r.sinOrden>0,id,'alterado pasa')
      if (id==='detalle1' || i===2) exigir(salto>DISTINTO,id,'salto',salto)
    }
  }
  assert.deepEqual(fallas,[])
  if (formato==='horizontal' && fps===30)
    assert.ok((await verificar(raiz+'/bueno/salida.part.mp4')).sinOrden>=pares)
})

test('un par que no se puede ordenar queda contado',()=>{
  const cuadro=(...celdas)=>{
    const b=Buffer.alloc(TAM,50)
    celdas.forEach((v,i)=>b[i*40]+=v)
    return b
  }
  const revisarSerie=(serie,vista=serie)=>revisar(serie,vista,0,serie.length,240,30)
  const [a,b,c]=[cuadro(),cuadro(2),cuadro(3)]
  // Iguales no se pueden desordenar. Con 1 a 3 niveles no alcanza para decidir.
  assert.deepEqual(revisarSerie([a,cuadro(),a]),{sinOrden:0})
  assert.deepEqual(revisarSerie([a,b,c]),{sinOrden:3})
  assert.deepEqual(revisarSerie([a,b,c],[b,a,c]),{sinOrden:3})
  // Una sola celda alcanza, y las que apenas cambian no la tapan.
  const d=cuadro(4,...Array(60).fill(1)), ruido=cuadro(4)
  assert.deepEqual(revisarSerie([a,d],[a,ruido]),{sinOrden:0})
  assert.deepEqual(revisarSerie([a,d],[a,a]),{codigo:'IMAGEN_ORDEN'})
})
