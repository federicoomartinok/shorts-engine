import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { tmpdir,setPriority } from 'node:os'
import { join } from 'node:path'
import { chequear } from '../src/index.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { ajuste } from '../src/fondo.mjs'
import { imagen } from '../src/imagen.mjs'
import { tinta } from '../src/rotulos.mjs'
import { recursos } from '../src/texto.mjs'

setPriority(10)
const {salidas}=JSON.parse(readFileSync('ejemplos/demo/escenas.json'))
const MEDIDAS={horizontal:[1920,1080],vertical:[1080,1920]}
const N=30, FPS=30
const libre=salidas.map(s=>({...s,zonas:[{nombre:'nada',arriba:0,derecha:0,abajo:0,izquierda:0}]}))
const de=(formato,lista=salidas)=>lista.filter(s=>s.formato===formato)

function proyecto(t) {
  const dir=mkdtempSync(join(tmpdir(),'movimiento-')), imagenes={}
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  // Light gray with the region in dark gray: without the extremes nothing clips.
  function foto(nombre,a,b,[x,y,w,h]=[0,0,0,0],color='#ccc') {
    const c=createCanvas(a,b), ctx=c.getContext('2d')
    ctx.fillStyle=color
    ctx.fillRect(0,0,a,b)
    ctx.fillStyle='#333'
    ctx.fillRect(x,y,w,h)
    imagenes[nombre]=join(dir,nombre)
    writeFileSync(imagenes[nombre],c.encodeSync('png'))
    return {imagen:nombre,modo:'llena',proteger:{x:x/a,y:y/b,ancho:w/a,alto:h/b}}
  }
  const revisar=(parametros,lista=salidas,cuadros=N)=>chequear({version:1,fps:FPS,salidas:lista,total:0,
    escenas:[{id:'e',anim:'imagen',voz:[],ventana:cuadros*48000/FPS,parametros}]},{imagenes,palabras:{}})
  return {foto,revisar,imagenes}
}
async function lienzo(l) {
  const d=dibujante(l)
  await d.preparar(l.escenas[0])
  return (f,...zona)=>{ d.dibujar(f); return Buffer.from(d.ctx.getImageData(...zona).data) }
}
// Length and center of the dark part of a line, in fractions of a pixel. Sampling
// each edge adds up to a tenth: hence the margins below.
function medir(datos) {
  let largo=0, suma=0
  for (let i=0;i<datos.length;i+=4) {
    const negro=(204-datos[i])/153
    largo+=negro
    suma+=negro*(i/4+.5)
  }
  return {largo,centro:suma/largo}
}

// Without the engine: on each axis, where the center of the region falls and its size.
function esperado(tipo,velocidad,foto,region,cuadro,f) {
  const t=f/FPS, total=(N-1)/FPS, v=velocidad/100
  const eje={izquierda:0,derecha:0,arriba:1,abajo:1}[tipo]
  const signo=tipo==='derecha' || tipo==='abajo'?1:-1
  const camino=[0,1].map(i=>i===eje?cuadro[i]*v*total:0)
  const base=Math.max(...[0,1].map(i=>(cuadro[i]+camino[i])/foto[i]))
  const k=base*(tipo==='acercar'?(1+v)**t:tipo==='alejar'?(1+v)**(total-t):1)
  return [0,1].map(i=>{
    const dentro=(region[i]+region[i+2]/2)*base, sobra=foto[i]*base-cuadro[i]-camino[i]
    // Halfway through, the image starts between these two places.
    const inicio=Math.min(Math.max(dentro-cuadro[i]/2,camino[i]/2),camino[i]/2+Math.max(0,sobra))
    return {largo:region[i+2]*k,centro:dentro-inicio-(i===eje?signo*cuadro[i]*v*(t-total/2):0)}
  })
}

for (const formato of Object.keys(MEDIDAS)) for (const medidas of [[3600,1200],[1200,3600]])
test(formato+', image of '+medidas.join(' × ')+': each type lands where it should and moves evenly',async t=>{
  const {foto,revisar}=proyecto(t), [W,H]=MEDIDAS[formato]
  const region=[.2*(medidas[0]-240),.7*(medidas[1]-200),240,200].map(Math.round)
  const p=foto('foto',...medidas,region)
  for (const tipo of ['acercar','alejar','izquierda','derecha','arriba','abajo']) {
    const [l]=await revisar({...p,movimiento:{tipo,velocidad:10}},de(formato,libre))
    const ver=await lienzo(l), vistos=[]
    for (let f=0;f<N;f++) {
      const e=esperado(tipo,10,medidas,region,[W,H],f)
      const visto=[medir(ver(f,0,Math.floor(e[1].centro),W,1)),medir(ver(f,Math.floor(e[0].centro),0,1,H))]
      vistos.push(visto)
      if ([0,N/2,N-1].includes(f)) for (const i of [0,1]) for (const k of ['largo','centro'])
        assert.ok(Math.abs(visto[i][k]-e[i][k])<.25,[tipo,f,i,k,visto[i][k],e[i][k]].join(' '))
      for (const orilla of [[0,0,W,1],[0,H-1,W,1],[0,0,1,H],[W-1,0,1,H]])
        assert.ok(ver(f,...orilla).every(v=>v>=190),tipo+' empty edge in frame '+f)
    }
    for (const i of [0,1]) {
      const zoom=tipo==='acercar'?1.1**(1/FPS):tipo==='alejar'?1.1**(-1/FPS):1
      const paso=vistos.slice(1).map((v,f)=>v[i].centro-vistos[f][i].centro)
      for (const d of paso) assert.ok(Math.abs(d-paso[0])<.25,tipo+' jump '+paso)
      vistos.slice(1).forEach((v,f)=>assert.ok(Math.abs(v[i].largo-vistos[f][i].largo*zoom)<.35,[tipo,'factor',f,v[i].largo,vistos[f][i].largo*zoom].join(' ')))
    }
    // A frame drawn alone equals the one drawn in order.
    const suelto=await lienzo(l)
    assert.ok(suelto(N/2,0,0,W,H).equals(ver(N/2,0,0,W,H)))
  }
})

test('a region that leaves halfway fails in that frame, and passes when slower',async t=>{
  const {foto,revisar}=proyecto(t), ancho=1650
  const p=foto('foto',1920,1080,[(1920-ancho)/2,500,ancho,80])
  const probar=velocidad=>revisar({...p,movimiento:{tipo:'acercar',velocidad}},de('horizontal'))
  // The safe area is 1728 px wide.
  const sale=v=>Math.ceil(FPS*Math.log(1728/ancho)/Math.log(1+v/100))
  assert.deepEqual([sale(10),sale(4.95),sale(4.8)],[15,29,30])
  for (const v of [10,4.95]) await assert.rejects(probar(v),({errores:[e,...mas]})=>{
    assert.deepEqual([e.codigo,e.cuadro,mas.length],['REGION_FUERA',sale(v),0])
    assert.match(e.mensaje,/menos velocidad, otro tipo/)
    assert.match(e.ingles,/a lower velocidad, another tipo/)
    return true
  })
  await probar(4.8)

  // The region starts 11 px below the title and grows from its center, at 530: it
  // touches the title when half its height has grown by those 11 px.
  const [sola]=await revisar({imagen:'foto',titulo:'Una casa'},de('horizontal')), {escenas:[e]}=sola, rec=recursos(sola.fuente)
  const [titulo]=imagen.componer.horizontal({escena:e,linea:sola,parametros:e.parametros,fps:FPS},sola.zona,rec)
  const medio=530-Math.ceil(tinta(titulo,e,rec).d)-11
  const alta=foto('alta',1920,1080,[900,530-medio,120,2*medio])
  await revisar({...alta,titulo:'Una casa'},de('horizontal'))
  await assert.rejects(revisar({...alta,titulo:'Una casa',movimiento:{tipo:'acercar',velocidad:10}},de('horizontal')),({errores})=>{
    const e=errores.find(e=>e.codigo==='REGION_TAPADA')
    assert.equal(e.cuadro,Math.ceil(FPS*Math.log((medio+11)/medio)/Math.log(1.1)))
    assert.match(e.mensaje+e.ingles,/menos velocidad.*a lower velocidad/)
    return true
  })
})

test('speed limits, whole mode and inheritance by format',async t=>{
  const {foto,revisar}=proyecto(t), centro=[900,900,200,200]
  const p=foto('foto',2000,2000,centro), otra=foto('otra',2000,2000,centro)
  const mover=velocidad=>({movimiento:{tipo:'acercar',velocidad}})
  for (const v of [1,10]) await revisar({...p,...mover(v)})
  for (const [v,limite] of [[.99,'at least 1.'],[10.01,'at most 10.']])
    for (const mal of [{...p,...mover(v)},{...p,vertical:mover(v)}])
      await assert.rejects(revisar(mal),e=>e.codigo==='LIMITE_INVALIDO' && e.ingles.endsWith(limite))

  let mueven
  // Size of the region at the end in each format: still, 200 px times 0.96.
  async function final(extra) {
    const largos={}
    mueven={}
    for (const l of await revisar({...p,...extra},libre)) {
      mueven[l.formato]=l.escenas[0].movimiento
      const [W,H]=MEDIDAS[l.formato]
      largos[l.formato]=medir((await lienzo(l))(N-1,0,H/2,W,1)).largo/192
    }
    return largos
  }
  const cerca=(a,b)=>Math.abs(a-b)<1e-3, crece=v=>(1+v/100)**((N-1)/FPS)
  const {movimiento}=mover(4)
  for (const [extra,horizontal,vertical] of [
    [{},1,1],
    [{movimiento:{tipo:'acercar'}},crece(2),crece(2)],
    [{movimiento,vertical:{proteger:p.proteger}},crece(4),crece(4)],
    [{movimiento,vertical:mover(8)},crece(4),crece(8)],
    [{horizontal:{movimiento}},crece(4),1],
    [{movimiento,vertical:otra},crece(4),1]
  ]) {
    const v=await final(extra)
    assert.ok(cerca(v.horizontal,horizontal) && cerca(v.vertical,vertical),JSON.stringify([extra,v]))
    // The mark that selects the frame order check, only in the format that moves.
    assert.deepEqual(mueven,{horizontal:horizontal>1||undefined,vertical:vertical>1||undefined})
  }
  for (const [extra,formatos] of [[{modo:'entera',movimiento},['horizontal','vertical']],
    [{movimiento,vertical:{modo:'entera'}},['vertical']]])
    await assert.rejects(revisar({...p,...extra}),({errores})=>{
      assert.deepEqual(errores.map(e=>[e.codigo,e.formato]),formatos.map(f=>['MOVIMIENTO_SIN_LLENA',f]))
      assert.match(errores[0].ingles,/needs modo "llena"/)
      return true
    })
})

test('enlargement is measured in the most enlarged frame',async t=>{
  const {foto,revisar}=proyecto(t)
  // With 970 px, llena enlarges 1.979 times: it passes 2x only at the end.
  const probar=(lado,movimiento)=>revisar({...foto('foto',lado,lado,[lado/2-20,lado/2-20,40,40]),movimiento},de('vertical'))
  const minimo=Math.ceil(1920*1.02**((N-1)/FPS)/2)
  assert.equal(minimo,979)
  for (const tipo of ['acercar','alejar']) {
    await probar(970,{tipo,velocidad:1})
    await probar(minimo,{tipo})
    await assert.rejects(probar(970,{tipo}),e=>e.codigo==='IMAGEN_CHICA' && e.errores[0].minAncho===minimo)
  }
})

test('an image larger than the frame does not flicker',async t=>{
  const {foto,revisar,imagenes}=proyecto(t)
  const celda=createCanvas(2,2), k=celda.getContext('2d')
  k.fillStyle='#fff'
  k.fillRect(0,0,2,2)
  k.fillStyle='#000'
  k.fillRect(0,0,1,1)
  k.fillRect(1,1,1,1)
  // A one-pixel checkerboard, the worst case. Badly reduced it goes from 0 to 255. Done
  // well it is even gray with much to spare, and loses contrast with little.
  for (const [a,b,rango] of [[7000,3940,8],[3264,1836,220]]) {
    const p=foto('foto',a,b,[a/2-100,b/2-70,200,140])
    const c=createCanvas(a,b), ctx=c.getContext('2d')
    ctx.fillStyle=ctx.createPattern(celda,'repeat')
    ctx.fillRect(0,0,a,b)
    writeFileSync(imagenes.foto,c.encodeSync('png'))
    for (const tipo of ['acercar','derecha']) {
      const [l]=await revisar({...p,movimiento:{tipo}},de('horizontal'))
      const ver=await lienzo(l)
      for (const f of [0,1,N-1]) {
        const datos=ver(f,200,200,400,400).filter((_,i)=>i%4===0).sort()
        assert.ok(datos.at(-1)-datos[0]<=rango,[a,tipo,f,datos[0],datos.at(-1)].join(' '))
      }
    }
  }
})

test('stripes too thin for the screen do not flicker, and those that fit keep their contrast',async t=>{
  const {foto,revisar,imagenes}=proyecto(t)
  // Width of the image, period of the stripes and the levels they may span: 1.44 and
  // 1.37 px on screen are almost even gray, 2.9 px are plain stripes.
  for (const [a,periodo,desde,hasta] of [[4000,3,0,45],[7000,5,0,45],[4000,6,200,255]]) {
    const b=a*9/16, p=foto('foto',a,b,[a/2-100,b/2-70,200,140])
    const c=createCanvas(a,b), ctx=c.getContext('2d')
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,a,b)
    ctx.fillStyle='#000'
    for (let x=0;x<a;x+=periodo) ctx.fillRect(x,0,Math.ceil(periodo/2),b)
    writeFileSync(imagenes.foto,c.encodeSync('png'))
    for (const tipo of ['acercar','derecha']) {
      const [l]=await revisar({...p,movimiento:{tipo}},de('horizontal'))
      const ver=await lienzo(l), datos=[0,1,2,N-1].map(f=>ver(f,600,540,720,1).filter((_,i)=>i%4===0))
      const que=[a,periodo,tipo].join(' '), todos=Buffer.concat(datos).sort(), rango=todos.at(-1)-todos[0]
      assert.ok(rango>=desde && rango<=hasta,que+' range '+rango)
      // From one frame to the next, on average.
      const cambio=datos[0].reduce((s,v,i)=>s+Math.abs(v-datos[1][i]),0)/720
      t.diagnostic(que+' range '+rango+', change '+cambio.toFixed(1))
      if (!desde) assert.ok(cambio<=4,que+' change '+cambio)
    }
  }
})

test('each shot moves on its own, for as long as it lasts',async t=>{
  const {foto,revisar}=proyecto(t), lista=de('horizontal',libre)
  const p=foto('foto',3600,1800,[1500,900,240,200])
  const zoom={...p,movimiento:{tipo:'acercar',velocidad:10}}, viaje={...p,movimiento:{tipo:'derecha',velocidad:10}}
  const [l]=await revisar({planos:[zoom,viaje,p]},lista,45)
  assert.equal(l.escenas[0].movimiento,true)
  const ver=dibujante(l)
  t.after(()=>ver.cerrar())
  const todo=c=>Buffer.from(c.getImageData(0,0,1920,1080).data)
  for (const [i,plano] of [zoom,viaje,p].entries()) {
    // The same shot as a whole scene of 15 frames.
    const [sola]=await revisar(plano,lista,15), ella=dibujante(sola)
    for (const f of [0,7,14]) {
      await ver.preparar(l.escenas[0],15*i+f)
      ver.dibujar(15*i+f)
      await ella.preparar(sola.escenas[0],f)
      ella.dibujar(f)
      assert.ok(todo(ver.ctx).equals(todo(ella.ctx)),'shot '+i+', frame '+f)
    }
    await ella.cerrar()
  }

  // The protected region is checked in the frame of its own shot.
  const ancha=foto('ancha',1920,1080,[135,500,1650,80])
  const sale=Math.ceil(FPS*Math.log(1728/1650)/Math.log(1.1))
  await assert.rejects(revisar({planos:[ancha,{...ancha,movimiento:{tipo:'acercar',velocidad:10}}]},de('horizontal'),60),
    ({errores:[e]})=>e.codigo==='REGION_FUERA' && e.cuadro===30+sale)
})

test('the zoom punch goes on top of the movement, without a jump or an empty edge',async t=>{
  const {foto,revisar}=proyecto(t), CORTE=15, FIN=9
  const antes=foto('antes',1920,1920,[900,900,120,120])
  for (const [formato,[W,H]] of Object.entries(MEDIDAS)) for (const tipo of ['acercar','alejar','derecha','abajo']) {
    // Off center, to notice a punch from any other point.
    const p={...foto('foto',2880,2880,[1290,1190,600,800]),movimiento:{tipo,velocidad:10}}
    const [con,sin]=await Promise.all([{...p,transicion:'golpe'},p].map(async x=>{
      const [l]=await revisar({planos:[antes,{...x,en:CORTE/FPS}]},de(formato,libre),45), d=dibujante(l)
      return async(f,...zona)=>{
        await d.preparar(l.escenas[0],f)
        d.dibujar(f)
        return Buffer.from(d.ctx.getImageData(...zona).data)
      }
    }))
    // Length and center of the region on each axis, through the center of the frame.
    const lugar=async(ver,f)=>[medir(await ver(f,0,H/2,W,1)),medir(await ver(f,W/2,0,1,H))]
    for (const n of [...Array(FIN+1).keys(),29]) {
      const f=CORTE+n, que=formato+' '+tipo+', frame '+n, k=n<FIN ? 1+.08*(1-n/FIN)**3 : 1
      if (n<=FIN) {
        // 8% larger at first, around the center of the frame, from where the movement is by then.
        const [a,b]=[await lugar(con,f),await lugar(sin,f)]
        // Sampling the edges moves a length up to half a pixel; the punch adds more than 30.
        for (const [i,medio] of [W/2,H/2].entries()) {
          assert.ok(Math.abs(a[i].largo-b[i].largo*k)<.6,que+' length '+a[i].largo+' '+b[i].largo*k)
          assert.ok(Math.abs(a[i].centro-medio-(b[i].centro-medio)*k)<.21,que+' center')
        }
      }
      // From the end of the punch on, it is the movement alone.
      if (n===FIN || n===29) assert.ok((await con(f,0,0,W,H)).equals(await sin(f,0,0,W,H)),que)
      for (const zona of [[0,0,W,1],[0,H-1,W,1],[0,0,1,H],[W-1,0,1,H]])
        assert.ok((await con(f,...zona)).every((v,i)=>v===(i%4===3 ? 255 : 204)),que+' edge '+zona)
    }
  }
})

test('centro stays still in a zoom, and recorte moves like the image it leaves',async t=>{
  const {foto,revisar,imagenes}=proyecto(t), lista=de('horizontal',libre)
  const mitad=[1200,810,240,200], {proteger,...libreDe}=foto('foto',2880,1620,mitad)
  const centro={x:(mitad[0]+120)/2880,y:(mitad[1]+100)/1620}
  const [l]=await revisar({...libreDe,centro,movimiento:{tipo:'acercar',velocidad:10}},lista)
  const ver=await lienzo(l), en=f=>medir(ver(f,0,560,1920,1))
  assert.ok(en(N-1).largo>en(0).largo*1.09)
  // The image fits the frame exactly at the start, so there is no room to center it.
  for (const f of [0,10,N-1]) assert.ok(Math.abs(en(f).centro-1320/1.5)<.25,'frame '+f+' '+en(f).centro)

  // The right half of a double image, against that half on its own.
  const doble=createCanvas(5760,1620), ctx=doble.getContext('2d')
  ctx.fillStyle='#f00'
  ctx.fillRect(0,0,2880,1620)
  ctx.fillStyle='#ccc'
  ctx.fillRect(2880,0,2880,1620)
  ctx.fillStyle='#333'
  ctx.fillRect(2880+mitad[0],...mitad.slice(1))
  imagenes.doble=imagenes.foto+'-doble'
  writeFileSync(imagenes.doble,doble.encodeSync('png'))
  for (const tipo of ['acercar','izquierda']) {
    const mover={modo:'llena',proteger,movimiento:{tipo,velocidad:10}}
    const [a,b]=await Promise.all([{imagen:'foto',...mover},{imagen:'doble',...mover,recorte:{x:.5,y:0,ancho:.5,alto:1}}]
      .map(async x=>lienzo((await revisar(x,lista))[0])))
    for (const f of [0,N-1]) assert.ok(a(f,0,0,1920,1080).equals(b(f,0,0,1920,1080)),tipo+' '+f)
  }
})

test('a clip does not accept movimiento',()=>{
  const linea={formato:'horizontal',salida:'s',fps:FPS,zona:{x0:0,x1:1920,y0:0,y1:1080},
    clips:{c:{ancho:1920,alto:1080,duracion:9,fps:FPS}}}
  const errores=extra=>ajuste(linea,{id:'e',inicio:0,fin:N},[{clip:'c',modo:'llena',...extra}],()=>[])
  assert.deepEqual(errores({}),[])
  for (const modo of ['llena','entera']) {
    const [e,...mas]=errores({modo,movimiento:{tipo:'acercar'}})
    assert.deepEqual([e.codigo,mas.length],['MOVIMIENTO_EN_CLIP',0])
    assert.match(e.ingles,/Clip c.*only works with images/)
  }
})
