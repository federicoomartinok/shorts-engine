// El orden de los cuadros en las escenas con movimiento. Las imágenes no son las que
// se usaron para elegir MOVIDO, salvo la lisa, que es el peor caso.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync,mkdtempSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { createCanvas,ImageData } from '@napi-rs/canvas'
import { chequear } from '../src/index.mjs'
import { componer } from '../src/componer.mjs'
import { verificar,vistas } from '../src/verificar.mjs'
import { comparar,lector,limite,CELDAS,DISTINTO,TAM,TOLERANCIA } from '../src/firma.mjs'
import { aviso } from '../src/errores.mjs'
import { FORMATOS } from '../src/formatos.mjs'
import { imagen } from '../src/imagen.mjs'
import { salidaDe } from './comun.mjs'

setPriority(10)

// Las primeras celdas valen lo que dice cada nivel; las demás no cambian.
const serie=(niveles,celdas=1)=>niveles.map(n=>Buffer.alloc(TAM,50).fill(50+n,0,celdas))
// Cada fila trae lo que vale cada una de las primeras celdas en ese cuadro.
const varias=filas=>filas.map(l=>{ const c=Buffer.alloc(TAM,50); l.forEach((n,i)=>{ c[i]+=n }); return c })
const escena=(inicio,fin)=>({id:'e'+inicio,inicio,fin,movimiento:true})
function revisar(referencias,vista,escenas,fps=30,columnas=240) {
  let i=0
  const control=comparar({siguiente:()=>referencias[i++]},referencias.length,columnas,fps,escenas)
  vista.forEach(control.recibir)
  control.terminar()
  return control.orden()
}
const subir=(n,paso)=>Array.from({length:n},(_,i)=>i*paso)

test('sin movimiento el control es el de siempre',()=>{
  const cuadros=serie(subir(4,DISTINTO+1))
  assert.deepEqual(revisar(cuadros,cuadros),[])
  assert.throws(()=>revisar(cuadros,[cuadros[0],cuadros[0],...cuadros.slice(2)]),/cuadro 1 se parece al 0/)
  // La escena con movimiento de al lado no le cambia nada.
  const dos=[...cuadros,...cuadros]
  assert.throws(()=>revisar(dos,dos.with(1,dos[0]),[escena(4,8)]),/cuadro 1 se parece al 0/)
  // Las celdas que apenas cambian también cuentan: acá son del vecino.
  const a=serie([0])[0], b=Buffer.from(a).fill(51,0,CELDAS), vista=Buffer.from(a)
  b[0]=vista[0]=56
  assert.throws(()=>revisar([a,b],[a,vista]),/cuadro 1 se parece al 0/)
})

test('con movimiento, un par ordena si alguna celda cambia más de 13 niveles',()=>{
  const [justo,pasa]=[13,14].map(n=>serie([0,n]))
  assert.deepEqual(revisar(justo,[justo[0],justo[0]],[escena(0,2)]),[{escena:'e0',comparados:0,sinComparar:1,
    ciegos:[{inicio:0,fin:2,desde:0,hasta:2/30}],dudosos:[],escapan:0,verificado:'nada'}])
  assert.deepEqual(revisar(pasa,pasa,[escena(0,2)]),[{escena:'e0',comparados:1,sinComparar:0,
    ciegos:[],dudosos:[],escapan:0,verificado:'todo'}])
  assert.throws(()=>revisar(pasa,[pasa[0],pasa[0]],[escena(0,2)]),/cuadro 1 se parece al 0/)
  // Rechaza justo desde la mitad del camino.
  revisar(pasa,[pasa[0],serie([8])[0]],[escena(0,2)])
  assert.throws(()=>revisar(pasa,[pasa[0],serie([7])[0]],[escena(0,2)]),/cuadro 1 se parece al 0/)
  // Donde el vecino cambia dos niveles o menos pesa la compresión: no ordena.
  const a=serie([0])[0], b=Buffer.from(a).fill(52,0,CELDAS), vista=Buffer.from(a).fill(51,0,CELDAS)
  b[0]=64
  vista[0]=50
  vista.fill(52,1,80)
  revisar([a,b],[vista,b],[escena(0,2)])
  // El corte con otra escena no cuenta como orden verificado.
  const corte=serie([0,0,20,20])
  assert.deepEqual(revisar(corte,corte,[escena(0,2),escena(2,4)]).map(o=>[o.comparados,o.verificado]),[[0,'nada'],[0,'nada']])
})

test('un congelado se nota contra el cuadro más cercano que cambió lo suficiente',()=>{
  // Tres niveles por cuadro: hacen falta cinco para pasar de 13.
  const cuadros=serie(subir(40,3)), todo=[escena(0,40)]
  const congelar=(desde,n)=>cuadros.map((c,f)=>f>=desde && f<desde+n?cuadros[desde-1]:c)
  const [o]=revisar(cuadros,cuadros,todo)
  // Cada cuadro con el que está cinco más adelante; los tres vecinos no alcanzan.
  assert.deepEqual([o.comparados,o.sinComparar],[35,38+37+39])
  revisar(cuadros,congelar(10,2),todo)
  assert.throws(()=>revisar(cuadros,congelar(10,3),todo),/cuadro 12 se parece al 9/)
  assert.throws(()=>revisar(cuadros,cuadros.map((c,f)=>cuadros[Math.max(0,f-3)]),todo),{codigo:'IMAGEN_ORDEN'})
  assert.equal(o.escapan,2)
  // Hacia adelante, un cuadro que se adelanta.
  assert.throws(()=>revisar(cuadros,cuadros.with(1,cuadros[4]),todo),/cuadro 1 se parece al 4/)
  // La búsqueda llega a un segundo, no más.
  const lenta=n=>serie([...Array(n).fill(0),14])
  assert.equal(revisar(lenta(30),lenta(30),[escena(0,31)])[0].comparados,30)
  assert.equal(revisar(lenta(31),lenta(31),[escena(0,32)])[0].comparados,30)
})

test('con el primer cuadro distinto a 14, tres cuadros tarde se notan y dos no',()=>{
  const cuadros=serie(subir(45,1)), todo=[escena(0,45)]
  const congelar=(desde,n)=>cuadros.map((c,f)=>f>=desde && f<desde+n?cuadros[desde-1]:c)
  const [o]=revisar(cuadros,cuadros,todo)
  // Acá se nota, pero en un video la compresión puede tapar el tercero: el informe lo dice.
  assert.deepEqual([o.comparados,o.dudosos.map(t=>[t.inicio,t.fin,t.escapan,t.mas]),o.verificado],[45-14,[[0,45,3,undefined]],'en parte'])
  // Al medio, y al principio y al final, donde solo hay con qué comparar de un lado.
  for (const desde of [1,20,42]) {
    revisar(cuadros,congelar(desde,2),todo)
    assert.throws(()=>revisar(cuadros,congelar(desde,3),todo),
      new RegExp('cuadro '+(desde+2)+' se parece al '+(desde-1)+'$'))
  }
  assert.throws(()=>revisar(cuadros,cuadros.with(20,cuadros[23]),todo),/cuadro 20 se parece al 23/)
})

test('los tramos sin nada que se distinga quedan en el informe y en el aviso',()=>{
  // Quieta dos segundos y después tres niveles por cuadro.
  const cuadros=serie([...Array(60).fill(0),...subir(20,3)]), [o]=revisar(cuadros,cuadros,[escena(0,80)])
  // Desde el cuadro 35 hay uno que se distingue a un segundo o menos.
  assert.deepEqual([o.ciegos,o.verificado],[[{inicio:0,fin:35,desde:0,hasta:35/30}],'en parte'])
  // Hasta el 63 hay cuadros que podrían verse como uno quieto de 30 antes, o de más atrás.
  assert.deepEqual(o.dudosos,[{inicio:35,fin:63,desde:35/30,hasta:63/30,escapan:30,mas:true,segundos:1}])
  const a=aviso('ORDEN_SIN_VERIFICAR',{salida:'s',...o})
  assert.match(a.mensaje,/orden de los cuadros de 0\.00 s a 1\.17 s\. .*note de 1\.17 s a 2\.10 s durante 1\.00 s o más\./)
  assert.match(a.ingles,/frame order from 0\.00 s to 1\.17 s\. .*unnoticed from 1\.17 s to 2\.10 s for 1\.00 s or more\./)
})

test('desde 13 cuadros el informe dice que pueden pasar tres, y el límite es el mismo',()=>{
  for (const [d,promete] of [[12,2],[13,3],[16,3]]) for (const fps of [24,25,30,50,60]) {
    // Celdas que cambian de a poco: recién a d cuadros una cambia más de 13 niveles.
    const paso=13.5/d, cuadros=Array.from({length:60},(_,f)=>{
      const c=Buffer.alloc(TAM,50)
      for (let i=0;i<40;i++) c[i]+=Math.floor(paso*f+i/40)
      return c
    })
    const [o]=revisar(cuadros,cuadros,[escena(0,60)],fps), en=o.dudosos.find(t=>t.inicio<=30 && 30<t.fin)
    assert.equal(en?.escapan ?? o.escapan,promete,d+' cuadros a '+fps+' fps')
    assert.equal(limite(d,fps),25)
  }
})

test('lejos, el tope sube con lo que engaña la compresión y depende de los fps',()=>{
  // 0,7 niveles por cuadro repartidos en 40 celdas: distinto recién a 19 cuadros.
  const cuadros=Array.from({length:90},(_,f)=>{
    const c=Buffer.alloc(TAM,50)
    for (let i=0;i<40;i++) c[i]+=Math.floor(.7*f+i/40)
    return c
  })
  const atrasar=n=>cuadros.map((c,f)=>f>=45?cuadros[f-n]:c), todo=[escena(0,90)]
  for (const [fps,pasa,escapan] of [[30,3,9],[60,4,4],[24,4,9],[25,4,9],[50,4,9]]) {
    const [o]=revisar(cuadros,atrasar(pasa),todo,fps)
    assert.deepEqual([o.verificado,o.ciegos,o.dudosos.map(t=>[t.inicio,t.fin,t.escapan])],['en parte',[],[[0,90,escapan]]])
    assert.throws(()=>revisar(cuadros,atrasar(pasa+1),todo,fps),{codigo:'IMAGEN_ORDEN'})
  }
  // La búsqueda llega a 30 cuadros, y a un segundo con menos fps.
  const tenue=n=>serie([...Array(n).fill(0),14])
  for (const [fps,lejos] of [[24,24],[25,25],[30,30],[50,30],[60,30]])
    assert.deepEqual([lejos,lejos+1].map(n=>revisar(tenue(n),tenue(n),[escena(0,n+1)],fps)[0].comparados),[lejos,lejos])
})

test('a 60 fps, con el primer cuadro distinto a 6, tres cuadros tarde se notan',()=>{
  const cuadros=serie(subir(40,2.5).map(Math.floor)), todo=[escena(0,40)]
  assert.equal(revisar(cuadros,cuadros,todo,60)[0].escapan,2)
  for (const desde of [1,20]) assert.throws(()=>
    revisar(cuadros,cuadros.map((c,f)=>f>=desde && f<desde+3?cuadros[desde-1]:c),todo,60),{codigo:'IMAGEN_ORDEN'})
})

test('el informe cuenta las fallas que pasan aunque haya cerca un cuadro que se distingue',()=>{
  const pasa=(niveles,vista,fps=30)=>{
    const cuadros=serie(niveles), todo=[escena(0,niveles.length)]
    revisar(cuadros,serie(vista),todo,fps)
    const [o]=revisar(cuadros,cuadros,todo,fps)
    return [o.verificado,o.escapan,o.dudosos.map(t=>[t.inicio,t.fin,t.escapan])]
  }
  // Ninguna celda cambia más de DISTINTO entre lo que se ve y lo que iba: no se cuenta.
  for (const v of [16,19]) assert.deepEqual(pasa([0,16,17,18,19,1],[0,v,v,v,v,1]),['todo',2,[]])
  // Acá sí: congelado en 16, el último va tres cuadros tarde y le faltan 12 niveles.
  assert.deepEqual(pasa([0,16,20,24,28,1],[0,16,16,16,16,1]),['en parte',2,[[4,5,3]]])
  // El primero dura 20 cuadros en vez de uno. El 19 se distingue del último, que está al lado.
  assert.deepEqual(pasa([0,...Array(19).fill(1),15],[...Array(20).fill(0),15],60),['en parte',2,[[0,8,4],[17,20,19]]])
  // Nunca más de lo que da la escena.
  const corta=serie([0,1,2,3,16,17,18,19])
  assert.deepEqual(revisar(corta,corta,[escena(0,8)])[0].dudosos.map(t=>[t.inicio,t.fin,t.escapan]),[[3,5,3]])
})

test('un corrimiento que cae fuera de la escena se dice en cuadros, sin inventar uno',()=>{
  const cuadros=serie([0,4,8,12,16])
  assert.throws(()=>revisar(cuadros,cuadros.with(0,serie([-9])[0]),[escena(0,5)]),e=>{
    assert.match(e.message,/cuadro 0 está corrido unos 2 cuadros$/)
    assert.match(e.ingles,/about 2 frames away from its place\. Check frame order/)
    return e.codigo==='IMAGEN_ORDEN'
  })
})

test('un tramo dudoso pegado a uno ciego dice que la falla puede ser más larga',()=>{
  // Los primeros 32 cuadros pueden verse iguales al 0: el 31 queda a 31.
  const niveles=[0,13,...Array(28).fill(10),7,4,20], todo=[escena(0,33)]
  for (const [ida,ciego,dudoso] of [[true,[0,31],[31,32]],[false,[2,33],[1,2]]]) {
    const l=a=>serie(ida ? a : a.toReversed())
    const cuadros=l(niveles), [o]=revisar(cuadros,cuadros,todo)
    revisar(cuadros,l([...Array(32).fill(0),20]),todo)
    assert.deepEqual([o.ciegos.map(t=>[t.inicio,t.fin]),o.dudosos.map(t=>[t.inicio,t.fin,t.escapan,t.mas])],[[ciego],[[...dudoso,30,true]]])
  }
})

test('sin ciegos, un tramo que pasa hasta el cuadro más lejano también lo dice',()=>{
  // Va y viene: a 30 cuadros, y a cualquier otra distancia par, se ve lo mismo.
  const cuadros=serie(Array.from({length:62},(_,f)=>f%2*14)), [o]=revisar(cuadros,cuadros,[escena(0,62)])
  assert.deepEqual([o.ciegos,o.dudosos.map(t=>[t.inicio,t.fin,t.escapan,t.mas])],[[],[[0,62,30,true]]])
})

test('el límite es exacto: rechaza justo en el tope',()=>{
  for (const [medio,ultimo,vista,fps] of [[27,35,-4,30],[17,45,-11,60],[6,14,-5,30]]) {
    const cuadros=serie([0,...Array(medio).fill(7),ultimo]), todo=[escena(0,cuadros.length)]
    assert.throws(()=>revisar(cuadros,cuadros.with(0,serie([vista])[0]),todo,fps),{codigo:'IMAGEN_ORDEN'},medio+'')
    revisar(cuadros,cuadros.with(0,serie([vista+1])[0]),todo,fps)
  }
})

// Compara lo que promete el informe con todas las fallas posibles de una serie. Lo que
// se decide en un cuadro no depende de los anteriores: alcanza con una pasada por
// corrimiento para saber qué cuadros se verían en lugar de cada uno.
function contrastar(niveles,fps) {
  const N=niveles.length, cuadros=varias(niveles), todo=[escena(0,N)]
  const [o]=revisar(cuadros,cuadros,todo,fps)
  const pasa=niveles.map(()=>Array(N).fill(false))
  for (let k=1-N;k<N;k++) {
    let i=0
    const control=comparar({siguiente:()=>cuadros[i++]},N,240,fps,todo)
    for (let f=0;f<N;f++) {
      const g=f+k
      if (g>=0 && g<N) try { control.recibir(cuadros[g]); pasa[f][g]=true; continue }
      catch (e) { assert.match(e.codigo,/^IMAGEN_(ORDEN|DETALLE)$/) }
      control.recibir(cuadros[f])
    }
  }
  const en=(l,f)=>l.find(t=>t.inicio<=f && f<t.fin)
  const promete=f=>en(o.ciegos,f) || en(o.dudosos,f)?.mas ? Infinity : en(o.dudosos,f)?.escapan ?? o.escapan
  let fallas=0
  const rotas=[], saltos=[], lejos=Math.min(fps,30)
  function probar(nombre,se) {
    const vista=niveles.map((_,f)=>se(f))
    if (!vista.every((g,f)=>pasa[f][g])) return
    fallas++
    const ven=vista.map((g,f)=>niveles[f].some((n,i)=>Math.abs(niveles[g][i]-n)>DISTINTO) ? Math.abs(g-f) : 0)
    // Más allá de lejos alcanza con que un tramo de la falla lo diga.
    const abierta=vista.some((g,f)=>g!==f && promete(f)===Infinity)
    if (!ven.some((n,f)=>n>promete(f) && !(n>lejos && abierta))) return
    // Un salto de golpe a más de lejos, sin ningún cuadro a menos, no se revisa: esas
    // firmas ya no están en memoria. Va aparte y está documentado.
    const salto=nombre!=='congelar' && vista.every((g,f)=>g===f || Math.abs(g-f)>lejos)
    ;(salto ? saltos : rotas).push(nombre+' '+vista)
  }
  for (let d=1;d<N;d++) for (let n=1;n<N;n++) {
    probar('congelar',f=>f>=d && f<d+n ? d-1 : f)
    probar('atrasar',f=>f>=d ? Math.max(0,f-n) : f)
    probar('adelantar',f=>f>=d-1 ? Math.min(N-1,f+n) : f)
    probar('cambiar',f=>f===d ? (d+n)%N : f)
  }
  return {fallas,rotas,saltos}
}

test('ninguna falla que pasa es más larga que lo que dice el informe',()=>{
  let s=7,fallas=0
  const azar=n=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/2**32*n|0
  for (let i=0;i<7;i++) {
    // Una, dos o tres celdas, y cada una cambia por su lado.
    const niveles=[[0,12,24].slice(0,1+i%3)], paso=1+azar(8), N=i<6 ? 8+azar(12) : 34
    while (niveles.length<N) niveles.push(niveles.at(-1).map(n=>azar(4) ? Math.min(24,Math.max(0,n+azar(2*paso+1)-paso)) : azar(25)))
    const r=contrastar(niveles,i%2 ? 60 : 30)
    assert.deepEqual(r.rotas,[],JSON.stringify(niveles))
    fallas+=r.fallas
  }
  assert.ok(fallas>100,fallas+'')
})

test('la búsqueda lejana no sale de la escena con movimiento',()=>{
  const una=[escena(0,10)]
  // El primer cuadro es igual a los de la escena siguiente, a diez de distancia.
  const sigue=serie([...Array(10).fill(0),...Array(5).fill(20)])
  revisar(sigue,sigue.with(0,sigue[10]),una)
  // Y el primero de la siguiente, quieta o con movimiento, igual al que abrió esta.
  const antes=serie([20,...Array(14).fill(0)])
  for (const e of [una,[...una,escena(10,15)]]) revisar(antes,antes.with(10,antes[0]),e)
})

test('IMAGEN_DETALLE con movimiento dice qué cambiar',()=>{
  const [a]=serie([0]), mal=Buffer.alloc(TAM,50+Math.ceil(TOLERANCIA[0]))
  assert.throws(()=>revisar([a],[mal],[escena(0,1)]),e=>{
    assert.match(e.message,/otra velocidad, otro tipo de movimiento u otra imagen/)
    assert.match(e.ingles,/Scene e0.*another velocidad, another tipo of movimiento or another image/)
    return e.codigo==='IMAGEN_DETALLE'
  })
  assert.throws(()=>revisar([a],[mal]),e=>/render again/.test(e.ingles) && !/velocidad/.test(e.ingles+e.message))
})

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

// Se acerca a velocidad por ciento por segundo.
const vacio=()=>[]
const lenta={nombre:'lenta',version:1,ejemplo:{pinta:'lisa',velocidad:1},
  esquema:{type:'object',additionalProperties:false,required:['pinta','velocidad'],
    properties:{pinta:{type:'string'},velocidad:{type:'number'}}},
  componer:{horizontal:vacio,vertical:vacio},
  dibujar(ctx,f,textos,{escena,linea}) {
    const {pinta,velocidad}=escena.parametros
    const {width:w,height:h}=ctx.canvas, k=(1+velocidad/100)**((f-escena.inicio)/linea.fps)
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(pintada(pinta,w*1.25,h*1.25),(w-w*k)/2,(h-h*k)/2,w*k,h*k)
  }}
const con=orden=>Object.fromEntries([lenta,imagen].map(m=>
  [m.nombre,{...m,dibujar:(ctx,f,...resto)=>m.dibujar(ctx,orden(f),...resto)}]))

for (const formato of Object.keys(FORMATOS)) for (const fps of [30,60])
test(formato+' a '+fps+' fps: orden en un video con movimiento lento',async t=>{
  mkdirSync('build',{recursive:true})
  const raiz=mkdtempSync('build/orden-')
  t.after(()=>rmSync(raiz,{recursive:true,force:true}))
  const {ancho,alto}=FORMATOS[formato]
  writeFileSync(raiz+'/foto.png',pintada('detalle',ancho,alto).encodeSync('png'))
  // La lisa va a la velocidad que corre el borde más de medio píxel por cuadro.
  const casos=[['detalle',1],['degradado',1],['lisa',fps/7.5]]
  const [l]=await chequear({version:1,fps,total:0,salidas:[salidaDe(formato)],escenas:[
    ...casos.map(([pinta,velocidad])=>({id:pinta,anim:'lenta',voz:[],ventana:48000,parametros:{pinta,velocidad}})),
    {id:'quieta',anim:'imagen',voz:[{toma:'a',frase:'uno dos'}],ventana:48000,parametros:{imagen:'foto'}}
  ]},{modulos:con(f=>f),imagenes:{foto:raiz+'/foto.png'},
    palabras:{a:[{palabra:'uno',inicio:0,fin:24000},{palabra:'dos',inicio:24000,fin:48000}]}})
  for (const e of l.escenas) e.movimiento=e.id!=='quieta'

  // En detalle se congelan 10 cuadros, en la lisa se cambian dos seguidos y en la
  // quieta el subtítulo cambia un cuadro tarde.
  const medio=fps/2
  const malo=f=>{
    const n=f%fps, base=f-n
    return [n>=medio && n<medio+10?medio-1:n,n,n===medio?n+1:n===medio+1?medio:n,n===medio?n-1:n][base/fps]+base
  }
  async function render(nombre,orden) {
    const dir=raiz+'/'+nombre
    mkdirSync(dir)
    await componer(l,dir,{modulos:con(orden)})
    return dir+'/salida.part.mp4'
  }
  const {orden}=await verificar(await render('bueno',f=>f))
  t.diagnostic(JSON.stringify(orden))
  assert.deepEqual(orden.map(o=>[o.escena,o.verificado]),[['detalle','todo'],['degradado','nada'],['lisa','todo']])

  const vista=[], mp4=await render('malo',malo)
  await vistas(mp4,formato,b=>vista.push(Buffer.from(b)))
  const referencia=lector(raiz+'/bueno/firmas.bin'), firmas=vista.map(()=>referencia.siguiente())
  referencia.cerrar()
  for (const e of l.escenas.filter(e=>e.id!=='degradado')) {
    const tramo=lista=>lista.slice(e.inicio,e.fin)
    assert.throws(()=>revisar(tramo(firmas),tramo(vista),e.movimiento?[escena(0,fps)]:[],fps,ancho/8),
      e2=>{ t.diagnostic(e.id+' '+e2.message); return /^IMAGEN_(ORDEN|DETALLE)$/.test(e2.codigo) },e.id)
  }
})

// Los dos congelados de 3 cuadros que pasaron con el informe diciendo hasta 2.
const FOTOS={
  tenue(c,n,azar) {
    c.fillStyle='rgb(70,70,70)'
    c.fillRect(0,0,n,n)
    for (let i=0;i<60;i++) {
      c.fillStyle=i%2 ? 'rgb(90,90,90)' : 'rgb(70,70,70)'
      const x=azar()*n, y=azar()*n, t=n*(.05+azar()*.12)
      c.beginPath()
      if (i%4<2) c.rect(x-t,y-t,2*t,2*t)
      else c.arc(x,y,t,0,7)
      c.fill()
    }
  },
  // Como una foto: detalle de todos los tamaños y grano.
  textura(c,n,azar) {
    const luz=new Float32Array(n*n), suave=v=>v*v*(3-2*v)
    for (let paso=512,peso=60;paso>=4;paso/=2,peso*=.62) {
      const a=Math.ceil(n/paso)+2, red=Float32Array.from({length:a*a},()=>azar()*2-1)
      for (let y=0;y<n;y++) for (let x=0,j=Math.floor(y/paso),v=suave(y/paso-j);x<n;x++) {
        const i=Math.floor(x/paso), u=suave(x/paso-i), o=j*a+i
        luz[y*n+x]+=peso*((red[o]*(1-u)+red[o+1]*u)*(1-v)+(red[o+a]*(1-u)+red[o+a+1]*u)*v)
      }
    }
    const datos=new Uint8ClampedArray(n*n*4)
    for (let i=0;i<n*n;i++) {
      const g=(azar()-.5)*14
      datos.set([125+luz[i]+g,118+luz[i]*.9+g,108+luz[i]*.75+g,255],4*i)
    }
    c.putImageData(new ImageData(datos,n,n),0,0)
  }
}
for (const [foto,formato,tipo,desde] of [['tenue','horizontal','acercar',83],['textura','vertical','derecha',23]])
test(foto+' a 50 fps: el informe cuenta el congelado de tres cuadros que puede pasar',async t=>{
  mkdirSync('build',{recursive:true})
  const raiz=mkdtempSync('build/orden-')
  t.after(()=>rmSync(raiz,{recursive:true,force:true}))
  let s=99+[...foto].reduce((a,c)=>a+c.charCodeAt(0),0)
  const lado=createCanvas(2400,2400), fps=50
  FOTOS[foto](lado.getContext('2d'),2400,()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/2**32)
  writeFileSync(raiz+'/foto.png',lado.encodeSync('png'))
  const [l]=await chequear({version:1,fps,total:0,
    salidas:[{id:'s',formato,zonas:[{nombre:'z',arriba:0,derecha:0,abajo:0,izquierda:0}]}],
    escenas:[{id:'e',anim:'imagen',voz:[],ventana:144000,parametros:{imagen:'foto',modo:'llena',
      proteger:{x:.45,y:.45,ancho:.1,alto:.1},movimiento:{tipo,velocidad:3}}}]},{imagenes:{foto:raiz+'/foto.png'},palabras:{}})
  await componer(l,raiz,{})
  const vista=[]
  await vistas(raiz+'/salida.part.mp4',formato,b=>vista.push(Buffer.from(b)))
  const referencia=lector(raiz+'/firmas.bin'), firmas=vista.map(()=>referencia.siguiente())
  referencia.cerrar()

  const columnas=FORMATOS[formato].ancho/8, todo=[escena(0,vista.length)]
  const [o]=revisar(firmas,vista,todo,fps,columnas)
  // El último de los tres va tres cuadros tarde. Si se rechaza, no hay nada que contar.
  const malo=vista.with(desde,vista[desde-1]).with(desde+1,vista[desde-1]).with(desde+2,vista[desde-1])
  let pasa=true
  try { revisar(firmas,malo,todo,fps,columnas) } catch (e) { assert.equal(e.codigo,'IMAGEN_ORDEN'); pasa=false }
  const tramo=o.dudosos.find(t=>t.inicio<=desde+2 && desde+2<t.fin)
  t.diagnostic(JSON.stringify({pasa,tramo,escapan:o.escapan}))
  assert.equal(tramo?.escapan,3)
})

test('horizontal a 30 fps: una foto con golpe y movimiento se aprueba, y un congelado durante el golpe no',async t=>{
  mkdirSync('build',{recursive:true})
  const raiz=mkdtempSync('build/golpe-')
  t.after(()=>rmSync(raiz,{recursive:true,force:true}))
  const {ancho,alto}=FORMATOS.horizontal
  writeFileSync(raiz+'/foto.png',pintada('detalle',ancho*1.5,alto*1.5).encodeSync('png'))
  const foto={imagen:'foto',modo:'llena',centro:{x:0.5,y:0.5}}
  const [l]=await chequear({version:1,fps:30,total:0,salidas:[salidaDe('horizontal')],escenas:[
    {id:'fotos',anim:'imagen',voz:[],ventana:96000,parametros:{planos:[foto,
      {...foto,en:1,transicion:'golpe',movimiento:{tipo:'acercar'}}]}}
  ]},{imagenes:{foto:raiz+'/foto.png'},palabras:{}})
  assert.equal(l.escenas[0].movimiento,true)
  await componer(l,raiz,{})
  const mp4=raiz+'/salida.part.mp4', informe=await verificar(mp4)
  t.diagnostic(JSON.stringify(informe))
  assert.equal(informe.orden.length,1)

  // El golpe va del cuadro 30 al 38. Se congelan cuatro.
  const vista=[]
  await vistas(mp4,'horizontal',b=>vista.push(Buffer.from(b)))
  const referencia=lector(raiz+'/firmas.bin'), firmas=vista.map(()=>referencia.siguiente())
  referencia.cerrar()
  const control=v=>revisar(firmas,v,[escena(0,vista.length)],30,ancho/8)
  control(vista)
  for (const desde of [31,33,35]) assert.throws(()=>control(vista.map((v,f)=>f>=desde && f<desde+4 ? vista[desde-1] : v)),
    e=>{ t.diagnostic(desde+': '+e.message); return /^IMAGEN_(ORDEN|DETALLE)$/.test(e.codigo) },'desde '+desde)
})

// Dos fotos con corte y golpe: la escena cambia cuadro a cuadro durante 0,3 s.
test('horizontal a 30 fps: una escena de fotos con golpe se renderiza y se aprueba',async t=>{
  mkdirSync('build',{recursive:true})
  const raiz=mkdtempSync('build/golpe-')
  t.after(()=>rmSync(raiz,{recursive:true,force:true}))
  const {ancho,alto}=FORMATOS.horizontal
  writeFileSync(raiz+'/a.png',pintada('detalle',ancho,alto).encodeSync('png'))
  writeFileSync(raiz+'/b.png',pintada('degradado',ancho,alto).encodeSync('png'))
  const foto=imagen=>({imagen,modo:'llena',centro:{x:0.5,y:0.5},transicion:'golpe'})
  const [l]=await chequear({version:1,fps:30,total:0,salidas:[salidaDe('horizontal')],escenas:[
    {id:'fotos',anim:'imagen',voz:[],ventana:96000,parametros:{planos:[foto('a'),foto('b')]}}
  ]},{imagenes:{a:raiz+'/a.png',b:raiz+'/b.png'},palabras:{}})
  const dir=raiz+'/bueno'
  mkdirSync(dir)
  await componer(l,dir,{})
  // Sin clips la escena no lleva el control de movimiento: la aprueba el de las quietas.
  assert.equal(l.escenas[0].movimiento,undefined)
  const {orden}=await verificar(dir+'/salida.part.mp4')
  assert.deepEqual(orden,[])
  // Sin el golpe en el primer plano, el video no es el que se compuso: se rechaza.
  const quieto=raiz+'/quieto'
  mkdirSync(quieto)
  await componer({...l,escenas:l.escenas.map(e=>({...e,parametros:{planos:[{...foto('a'),transicion:undefined},foto('b')]}}))},quieto,{})
  const vista=[]
  await vistas(quieto+'/salida.part.mp4','horizontal',b=>vista.push(Buffer.from(b)))
  const referencia=lector(dir+'/firmas.bin'), firmas=vista.map(()=>referencia.siguiente())
  referencia.cerrar()
  // Con el control de las escenas quietas, que es el que le toca a una escena solo de fotos.
  assert.throws(()=>revisar(firmas,vista,[],30,ancho/8),e=>{ t.diagnostic(e.message); return /^IMAGEN_(ORDEN|DETALLE)$/.test(e.codigo) })
})
