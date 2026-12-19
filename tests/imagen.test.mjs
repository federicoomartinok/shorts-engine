import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { tmpdir,setPriority } from 'node:os'
import { join } from 'node:path'
import { chequear } from '../src/index.mjs'
import { comprobar as validar, dibujante } from '../src/lienzo.mjs'
import { imagen } from '../src/imagen.mjs'
import { recursos } from '../src/texto.mjs'

setPriority(10)
const {salidas}=JSON.parse(readFileSync('ejemplos/demo/escenas.json'))
function proyecto(t) {
  const dir=mkdtempSync(join(tmpdir(),'imagen-')), imagenes={}
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  function foto(nombre,w,h,color) {
    const c=createCanvas(w,h), ctx=c.getContext('2d')
    if (typeof color==='function') color(ctx,w,h)
    else if (color) {
      ctx.fillStyle=color
      ctx.fillRect(0,0,w,h)
    }
    imagenes[nombre]=join(dir,nombre+'.png')
    writeFileSync(imagenes[nombre],c.encodeSync('png'))
    return c
  }
  function revisar(nombres,p={},otros={},opciones={}) {
    const escenas=nombres.map((imagen,i)=>({id:'e'+i,anim:'imagen',voz:[],ventana:3200,
      parametros:{imagen,...p},...otros}))
    return chequear({version:1,fps:30,salidas,total:otros.veredicto?1:0,escenas},{imagenes,palabras:{},...opciones})
  }
  return {foto,revisar}
}

function patron(color) {
  return (ctx,w,h)=>{
    ctx.fillStyle=color
    ctx.fillRect(0,0,w,h)
    ctx.fillStyle='#666'
    ctx.fillRect(0,0,w/2,h)
    for (const [x,y,c] of [[0,0,'red'],[w-16,0,'lime'],[0,h-16,'blue'],[w-16,h-16,'yellow']]) {
      ctx.fillStyle=c
      ctx.fillRect(x,y,16,16)
    }
  }
}
const pixel=(ctx,x,y)=>[...ctx.getImageData(x,y,1,1).data]
function comprobar(ctx,w,h,rojo) {
  const {width:W,height:H}=ctx.canvas
  const ancho=Math.min(W,H*w/h), alto=Math.min(H,W*h/w)
  const x=Math.floor((W-ancho)/2), y=Math.floor((H-alto)/2)
  assert.deepEqual(pixel(ctx,x,y),[255,0,0,255])
  assert.deepEqual(pixel(ctx,W-x-1,y),[0,255,0,255])
  assert.deepEqual(pixel(ctx,x,H-y-1),[0,0,255,255])
  assert.deepEqual(pixel(ctx,W-x-1,H-y-1),[255,255,0,255])
  assert.deepEqual(pixel(ctx,W/2+2,H/2),[rojo,80,80,255])
  if (x || y) {
    const borde=[pixel(ctx,0,y?0:H/2),pixel(ctx,W-1,y?0:H/2)]
    assert.deepEqual(borde.map(p=>p[3]),[255,255])
    assert.notDeepEqual(...borde)
    for (const [i,original] of [102,rojo].entries()) {
      assert.ok(borde[i][0]<original)
      assert.ok(Math.abs(borde[i][0]-(original*0.55+8*0.45))<=2,JSON.stringify(borde))
    }
    return borde
  }
}

test('encuadre, fondo, cambio de escena y marcas',async t=>{
  const {foto,revisar}=proyecto(t)
  const medidas={v:[960,1920],h:[1920,960],a:[1080,1080],b:[1080,1080],
    horizontal:[1920,1080],vertical:[1080,1920]}
  for (const [n,m] of Object.entries(medidas)) foto(n,...m,patron(n==='b'?'#dc5050':'#965050'))
  for (const l of await revisar([...Object.keys(medidas),'b','b','a'])) {
    const d=dibujante(l), fondos={}
    for (const e of l.escenas) {
      const n=e.parametros.imagen
      await d.preparar(e)
      d.dibujar(e.inicio)
      fondos[n]=comprobar(d.ctx,...medidas[n],n==='b'?220:150)
      if (n===l.formato) {
        l.marcas=[e.inicio+1]
        d.dibujar(e.inicio+1)
        const x=n==='horizontal'?64:478
        for (const i of [0,63]) assert.deepEqual(pixel(d.ctx,x+i,64+i),[255,241,203,255])
      }
    }
    assert.notDeepEqual(fondos.a,fondos.b)
  }
})

test('detecta desplazamiento, deformación, recorte y sustitución',()=>{
  const ctx=createCanvas(1920,1080).getContext('2d')
  const c=createCanvas(1080,1080)
  patron('#965050')(c.getContext('2d'),1080,1080)
  function pintar(...args) {
    ctx.reset()
    ctx.drawImage(c,0,0,1920,1080)
    ctx.fillStyle='#082F3573'
    ctx.fillRect(0,0,1920,1080)
    ctx.drawImage(c,...args)
  }
  pintar(420,0)
  comprobar(ctx,1080,1080,150)
  assert.throws(()=>comprobar(ctx,1080,1080,220),assert.AssertionError)
  for (const args of [[422,0],[420,0,1040,1080],[30,30,1020,1020,420,0,1080,1080]]) {
    pintar(...args)
    assert.throws(()=>comprobar(ctx,1080,1080,150),assert.AssertionError)
  }
})

test('un píxel de margen llena el borde, dos dejan fondo y cada escena recompone una vez',async t=>{
  const {foto,revisar}=proyecto(t)
  for (const margen of [1,2]) foto('f'+margen,1920-2*margen,1080,(ctx,w,h)=>{
    ctx.fillStyle='blue'
    ctx.fillRect(0,0,w,h)
    ctx.fillStyle='red'
    ctx.fillRect(0,0,5,h)
  })
  const [l]=await revisar(['f1','f2','f2'])
  const d=dibujante(l)
  const llamadas=t.mock.method(d.ctx,'drawImage')
  const cuadros=[]
  for (const e of l.escenas) {
    await d.preparar(e)
    d.dibujar(e.inicio)
    const cuadro=llamadas.mock.calls.at(-1).arguments[0]
    assert.ok(!cuadros.includes(cuadro))
    cuadros.push(cuadro)
    d.dibujar(e.inicio+1)
    assert.equal(llamadas.mock.calls.at(-1).arguments[0],cuadro)
    assert.equal(pixel(d.ctx,0,540)[0]===255,e.id==='e0')
  }
})

test('título y placa sobre tres fondos',async t=>{
  const {foto,revisar}=proyecto(t)
  foto('clara',1080,1080,'white')
  foto('oscura',1080,1080,'black')
  foto('detalle',1080,1080,ctx=>{
    for (let i=0;i<1080;i+=2) {
      ctx.fillStyle=i%4?'#444':'#111'
      ctx.fillRect(i,0,2,1080)
    }
  })
  for (const lugar of ['arriba','centro','abajo']) for (const placa of [true,false]) {
    const p={titulo:'Tres corazones',lugar,placa}
    if (!placa) await assert.rejects(revisar(['clara'],p),{codigo:'TEXTO_NO_SE_VE',ingles:/Remove "placa": false/})
    for (const l of await revisar(placa?['clara','oscura','detalle']:['oscura','detalle'],p)) {
      const d=dibujante(l), {y0,y1}=l.zona
      for (const e of l.escenas) {
        await d.preparar(e)
        d.dibujar(e.inicio)
        const [titulo]=imagen.componer[l.formato]({escena:e,linea:l,parametros:p},l.zona,recursos(l.fuente))
        const {x,y}=titulo.renglones[0]
        const conPlaca=imagen.componer[l.formato]({escena:e,linea:l,parametros:{...p,placa:true}},l.zona,recursos(l.fuente))
        const {c,d:fin}=conPlaca[0].rect
        assert.equal(y,conPlaca[0].renglones[0].y)
        if (lugar==='arriba') assert.equal(c,y0)
        if (lugar==='centro') assert.ok(Math.abs(c+fin-y0-y1)<=1)
        if (lugar==='abajo') {
          const texto='Una casa azul '.repeat(l.formato==='vertical'?3:5).trim()
          const escena={...e,subtitulos:[{inicio:0,fin:2,texto,renglones:2}]}
          const [sub]=imagen.componer[l.formato]({escena,linea:l,parametros:{}},l.zona,recursos(l.fuente))
          assert.equal(sub.renglones.length,2)
          assert.equal(sub.size,l.formato==='vertical'?72:60)
          assert.equal(sub.rect.c-fin,16)
        }
        assert.equal(!!titulo.rect,placa)
        if (placa) {
          const {a,c}=titulo.rect
          const [r,g]=pixel(d.ctx,a+3,c+3)
          assert.ok(g>r+25)
        }
        const tinta=d.ctx.getImageData(x-200,y-40,400,40).data
        assert.ok(tinta.some((v,i)=>i%4===0 && v>240 && tinta[i+2]<220))
      }
    }
  }
})

test('marcador, dos líneas de título, sello y dos de subtítulos',async t=>{
  const {foto,revisar}=proyecto(t)
  foto('foto',1080,1080,'white')
  for (const l of await revisar(['foto'],{}, {veredicto:{valor:'CIERTO',en:0}})) {
    const [e]=l.escenas, vertical=l.formato==='vertical'
    e.parametros.titulo='Una casa azul '.repeat(vertical?2:4).trim()
    const texto='Una casa azul '.repeat(vertical?3:6).trim()
    e.subtitulos=[{texto,inicio:0,fin:2,renglones:2,enfasis:[{palabra:0,inicio:0,fin:1}]}]
    await validar(l)
    const textos=imagen.componer[l.formato]({escena:e,linea:l,parametros:e.parametros},l.zona,recursos(l.fuente))
    assert.deepEqual(textos.map(t=>[t.id,t.renglones.length,!!t.rect]),
      [['marcador-0',1,true],['titulo',2,true],['subtitulo-0',2,true],['sello',1,true]])
    assert.equal(textos[1].rect.c-textos[0].rect.d,16)
    e.parametros.lugar='abajo'
    await validar(l)
    const [,abajo]=imagen.componer[l.formato]({escena:e,linea:l,parametros:e.parametros},l.zona,recursos(l.fuente))
    assert.equal(textos[3].rect.c-abajo.rect.d,16)
    e.subtitulos[0].texto='W'.repeat(200)
    await assert.rejects(validar(l),err=>err.errores[0].campo==='subtitulos' && err.errores[0].entran>0)
  }
})

test('placas estables con tildes y descendentes',async t=>{
  const {foto,revisar}=proyecto(t)
  foto('luz',1080,1080,'white')
  for (const l of await revisar(['luz'])) {
    const [e]=l.escenas, rec=recursos(l.fuente)
    const frases=['Tres corazones','Águila, un color']
    e.subtitulos=frases.map((texto,i)=>({texto,inicio:i,fin:i+1}))
    const placas=[]
    for (const titulo of frases) {
      e.parametros.titulo=titulo
      await validar(l)
      const textos=imagen.componer[l.formato]({escena:e,linea:l,parametros:e.parametros},l.zona,rec)
      for (const {rect,size,renglones:[{texto,x,y}]} of textos) {
        const m=rec.medir(texto,size)
        assert.equal(rect.a,Math.floor(x-m.actualBoundingBoxLeft)-24)
        assert.equal(rect.b,Math.ceil(x+m.actualBoundingBoxRight)+24)
        assert.ok(rect.c<y-m.actualBoundingBoxAscent && rect.d>y+m.actualBoundingBoxDescent)
      }
      const [tit,a,b]=textos.map(({size,rect:{c,d}})=>[size,c,d])
      assert.deepEqual(a,b)
      assert.equal(a[2],l.zona.y1)
      placas.push(tit)
    }
    assert.deepEqual(...placas)
  }
})

test('límite de ampliación, transparencia y errores juntos',async t=>{
  const {foto,revisar}=proyecto(t)
  foto('justa',540,540)
  foto('chica',539,539)
  for (const l of await revisar(['justa'])) {
    const d=dibujante(l)
    await d.preparar(l.escenas[0])
    d.dibujar(0)
    assert.deepEqual(pixel(d.ctx,500,500),[8,47,53,255])
  }
  await assert.rejects(revisar(['chica','chica'],{titulo:'W'.repeat(160)}),e=>{
    assert.equal(e.errores.length,8)
    for (const d of e.errores) {
      if (d.codigo==='IMAGEN_CHICA') assert.match(d.ingles,/539 × 539.*540 × 540/)
      else assert.ok(d.campo==='parametros.titulo' && d.entran>0)
    }
    return true
  })
})
