import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { tmpdir,setPriority } from 'node:os'
import { join } from 'node:path'
import { chequear } from '../src/index.mjs'
import { dibujante } from '../src/lienzo.mjs'

setPriority(10)
const {salidas}=JSON.parse(readFileSync('ejemplos/demo/escenas.json'))
const MEDIDAS={horizontal:[1920,1080],vertical:[1080,1920]}
const N=30, FPS=30
const libre=salidas.map(s=>({...s,zonas:[{nombre:'nada',arriba:0,derecha:0,abajo:0,izquierda:0}]}))
const de=(formato,lista=salidas)=>lista.filter(s=>s.formato===formato)

function proyecto(t) {
  const dir=mkdtempSync(join(tmpdir(),'movimiento-')), imagenes={}
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  // Gris claro con la región en gris oscuro: sin los extremos no se recorta nada.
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
  const revisar=(parametros,lista=salidas)=>chequear({version:1,fps:FPS,salidas:lista,total:0,
    escenas:[{id:'e',anim:'imagen',voz:[],ventana:N*48000/FPS,parametros}]},{imagenes,palabras:{}})
  return {foto,revisar,imagenes}
}
async function lienzo(l) {
  const d=dibujante(l)
  await d.preparar(l.escenas[0])
  return (f,...zona)=>{ d.dibujar(f); return Buffer.from(d.ctx.getImageData(...zona).data) }
}
// Largo y centro de lo oscuro en una línea, con fracciones de píxel. Muestrear cada
// borde agrega hasta una décima: por eso los márgenes de abajo.
function medir(datos) {
  let largo=0, suma=0
  for (let i=0;i<datos.length;i+=4) {
    const negro=(204-datos[i])/153
    largo+=negro
    suma+=negro*(i/4+.5)
  }
  return {largo,centro:suma/largo}
}

// Sin el motor: en cada eje, dónde cae el centro de la región y cuánto mide.
function esperado(tipo,velocidad,foto,region,cuadro,f) {
  const t=f/FPS, total=(N-1)/FPS, v=velocidad/100
  const eje={izquierda:0,derecha:0,arriba:1,abajo:1}[tipo]
  const signo=tipo==='derecha' || tipo==='abajo'?1:-1
  const camino=[0,1].map(i=>i===eje?cuadro[i]*v*total:0)
  const base=Math.max(...[0,1].map(i=>(cuadro[i]+camino[i])/foto[i]))
  const k=base*(tipo==='acercar'?(1+v)**t:tipo==='alejar'?(1+v)**(total-t):1)
  return [0,1].map(i=>{
    const dentro=(region[i]+region[i+2]/2)*base, sobra=foto[i]*base-cuadro[i]-camino[i]
    // A mitad de camino la foto empieza entre estos dos lugares.
    const inicio=Math.min(Math.max(dentro-cuadro[i]/2,camino[i]/2),camino[i]/2+Math.max(0,sobra))
    return {largo:region[i+2]*k,centro:dentro-inicio-(i===eje?signo*cuadro[i]*v*(t-total/2):0)}
  })
}

for (const formato of Object.keys(MEDIDAS)) for (const medidas of [[3600,1200],[1200,3600]])
test(formato+', foto de '+medidas.join(' × ')+': cada tipo cae donde corresponde y avanza parejo',async t=>{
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
        assert.ok(ver(f,...orilla).every(v=>v>=190),tipo+' borde vacío en el cuadro '+f)
    }
    for (const i of [0,1]) {
      const zoom=tipo==='acercar'?1.1**(1/FPS):tipo==='alejar'?1.1**(-1/FPS):1
      const paso=vistos.slice(1).map((v,f)=>v[i].centro-vistos[f][i].centro)
      for (const d of paso) assert.ok(Math.abs(d-paso[0])<.25,tipo+' salto '+paso)
      vistos.slice(1).forEach((v,f)=>assert.ok(Math.abs(v[i].largo-vistos[f][i].largo*zoom)<.35,[tipo,'factor',f,v[i].largo,vistos[f][i].largo*zoom].join(' ')))
    }
    // Un cuadro suelto es igual al dibujado en orden.
    const suelto=await lienzo(l)
    assert.ok(suelto(N/2,0,0,W,H).equals(ver(N/2,0,0,W,H)))
  }
})

test('la región que se sale a mitad del movimiento falla en ese cuadro y más lento pasa',async t=>{
  const {foto,revisar}=proyecto(t), ancho=1650
  const p=foto('foto',1920,1080,[(1920-ancho)/2,500,ancho,80])
  const probar=velocidad=>revisar({...p,movimiento:{tipo:'acercar',velocidad}},de('horizontal'))
  // La zona segura mide 1728 px de ancho.
  const sale=v=>Math.ceil(FPS*Math.log(1728/ancho)/Math.log(1+v/100))
  assert.deepEqual([sale(10),sale(4.95),sale(4.8)],[15,29,30])
  for (const v of [10,4.95]) await assert.rejects(probar(v),({errores:[e,...mas]})=>{
    assert.deepEqual([e.codigo,e.cuadro,mas.length],['REGION_FUERA',sale(v),0])
    assert.match(e.mensaje,/menos velocidad, otro tipo/)
    assert.match(e.ingles,/a lower velocidad, another tipo/)
    return true
  })
  await probar(4.8)

  // La placa del título termina en 169 y la región, que empieza en 180, crece desde
  // su centro: la toca cuando su medio alto pasa de 350 a 361.
  const alta=foto('alta',1920,1080,[900,180,120,700])
  await revisar({...alta,titulo:'Una casa'},de('horizontal'))
  await assert.rejects(revisar({...alta,titulo:'Una casa',movimiento:{tipo:'acercar',velocidad:10}},de('horizontal')),({errores})=>{
    const e=errores.find(e=>e.codigo==='REGION_TAPADA')
    assert.equal(e.cuadro,Math.ceil(FPS*Math.log(361/350)/Math.log(1.1)))
    assert.match(e.mensaje+e.ingles,/menos velocidad.*a lower velocidad/)
    return true
  })
})

test('límites de velocidad, modo entera y herencia por formato',async t=>{
  const {foto,revisar}=proyecto(t), centro=[900,900,200,200]
  const p=foto('foto',2000,2000,centro), otra=foto('otra',2000,2000,centro)
  const mover=velocidad=>({movimiento:{tipo:'acercar',velocidad}})
  for (const v of [1,10]) await revisar({...p,...mover(v)})
  for (const [v,limite] of [[.99,'at least 1.'],[10.01,'at most 10.']])
    for (const mal of [{...p,...mover(v)},{...p,vertical:mover(v)}])
      await assert.rejects(revisar(mal),e=>e.codigo==='LIMITE_INVALIDO' && e.ingles.endsWith(limite))

  let mueven
  // Cuánto mide la región al final en cada formato: quieta, 200 px por 0,96.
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
    // La marca que elige el control de orden, solo en el formato que se mueve.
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

test('la ampliación se mide en el cuadro más ampliado',async t=>{
  const {foto,revisar}=proyecto(t)
  // Con 970 px, llena amplía 1,979 veces: se pasa del doble recién al final.
  const probar=(lado,movimiento)=>revisar({...foto('foto',lado,lado,[lado/2-20,lado/2-20,40,40]),movimiento},de('vertical'))
  const minimo=Math.ceil(1920*1.02**((N-1)/FPS)/2)
  assert.equal(minimo,979)
  for (const tipo of ['acercar','alejar']) {
    await probar(970,{tipo,velocidad:1})
    await probar(minimo,{tipo})
    await assert.rejects(probar(970,{tipo}),e=>e.codigo==='IMAGEN_CHICA' && e.errores[0].minAncho===minimo)
  }
})

test('una foto más grande que el cuadro no parpadea',async t=>{
  const {foto,revisar,imagenes}=proyecto(t)
  const celda=createCanvas(2,2), k=celda.getContext('2d')
  k.fillStyle='#fff'
  k.fillRect(0,0,2,2)
  k.fillStyle='#000'
  k.fillRect(0,0,1,1)
  k.fillRect(1,1,1,1)
  // Un tablero de un píxel, el peor caso. Mal achicado va de 0 a 255. Bien, es gris
  // parejo si sobra mucho y pierde contraste si sobra poco.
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
