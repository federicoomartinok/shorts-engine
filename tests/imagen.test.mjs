import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { tmpdir,setPriority } from 'node:os'
import { join } from 'node:path'
import { chequear } from '../src/index.mjs'
import { comprobar as validar, dibujante } from '../src/lienzo.mjs'
import { imagen } from '../src/imagen.mjs'
import { tinta } from '../src/rotulos.mjs'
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
      assert.ok(Math.abs(borde[i][0]-original*0.55)<=2,JSON.stringify(borde))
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
        // En vertical la marca va en el eje del cuadro: (1080-64)/2.
        const x=n==='horizontal'?64:508
        for (const i of [0,63]) assert.deepEqual(pixel(d.ctx,x+i,64+i),[255,255,255,255])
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
    ctx.fillStyle='#00000073'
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

// Qué parte de una caja del cuadro es casi blanca y cuál casi negra.
function claridad(ctx,{a,b,c,d}) {
  const [x,y]=[a,c].map(Math.floor), {data}=ctx.getImageData(x,y,Math.ceil(b)-x,Math.ceil(d)-y)
  let claros=0, oscuros=0
  for (let i=0;i<data.length;i+=4) {
    if (data[i]>240 && data[i+2]>240) claros++
    if (data[i]<20) oscuros++
  }
  return {claros:4*claros/data.length,oscuros:4*oscuros/data.length}
}
// El módulo con el título sin contorno.
const pelado=Object.fromEntries(Object.entries(imagen.componer).map(([formato,componer])=>
  [formato,(...a)=>componer(...a).map(t=>t.id==='titulo' ? {...t,borde:0} : t)]))

test('el título se lee sobre tres fondos por su contorno, sin caja',async t=>{
  const {foto,revisar}=proyecto(t), modulos={imagen:{...imagen,componer:pelado}}
  foto('clara',1920,1920,'white')
  foto('oscura',1920,1920,'black')
  foto('detalle',1920,1920,ctx=>{
    for (let i=0;i<1920;i+=2) {
      ctx.fillStyle=i%4?'#444':'#111'
      ctx.fillRect(i,0,2,1920)
    }
  })
  for (const lugar of ['arriba','centro','abajo']) {
    const p={titulo:'Tres corazones',lugar}, otros={ventana:16000}
    await assert.rejects(revisar(['clara'],p,otros,{modulos}),{codigo:'TEXTO_NO_SE_VE'})
    await revisar(['oscura','detalle'],p,otros,{modulos})
    for (const l of await revisar(['clara','oscura','detalle'],p,otros)) {
      const d=dibujante(l), {y0,y1}=l.zona, rec=recursos(l.fuente)
      for (const e of l.escenas) {
        const [titulo]=imagen.componer[l.formato]({escena:e,linea:l,parametros:p,fps:l.fps},l.zona,rec)
        const caja=tinta(titulo,e,rec)
        assert.equal(titulo.rect,undefined)
        // En vertical, arriba deja además un respiro.
        if (lugar==='arriba') assert.ok(caja.c>=y0 && caja.c<=y0+(l.formato==='vertical'?100:1),String(caja.c))
        if (lugar==='centro') assert.ok(Math.abs(caja.c+caja.d-y0-y1)<=2)
        // Abajo queda libre el renglón del crédito.
        if (lugar==='abajo') assert.ok(caja.d<=y1-28 && caja.d>=y1-100,String(caja.d))
        await d.preparar(e)
        d.dibujar(e.fin-1)
        const {claros,oscuros}=claridad(d.ctx,caja)
        assert.ok(claros>0.2 && oscuros>0.1,JSON.stringify({claros,oscuros}))
        if (e.parametros.imagen!=='clara') continue
        const otro=dibujante(l,modulos)
        await otro.preparar(e)
        otro.dibujar(e.fin-1)
        assert.ok(claridad(otro.ctx,caja).oscuros<0.01)
      }
    }
  }
  // La caja que tenía el texto ya no existe.
  for (const placa of [true,false])
    await assert.rejects(revisar(['clara'],{titulo:'Uno',placa}),{codigo:'CAMPO_DESCONOCIDO',ingles:/Remove placa/})
})

test('marcador, título, sello y dos líneas de subtítulos',async t=>{
  const {foto,revisar}=proyecto(t)
  foto('foto',1080,1080,'white')
  for (const l of await revisar(['foto'],{}, {veredicto:{valor:'CIERTO',en:0}})) {
    const [e]=l.escenas, vertical=l.formato==='vertical', rec=recursos(l.fuente)
    e.parametros.titulo='Una casa azul '.repeat(vertical?4:6).trim()
    const texto='Una casa azul '.repeat(vertical?3:6).trim()
    e.subtitulos=[{texto,inicio:0,fin:2,renglones:2,enfasis:[{palabra:0,inicio:0,fin:1}]}]
    await validar(l)
    const componer=()=>imagen.componer[l.formato]({escena:e,linea:l,parametros:e.parametros,fps:l.fps},l.zona,rec)
    const cajas=()=>Object.fromEntries(componer().map(t=>[t.id,t.rect??tinta(t,e,rec)]))
    assert.deepEqual(componer().map(t=>[t.id,t.renglones.length,!!t.rect]),
      [['marcador-0',1,false],['titulo',vertical?4:3,false],['subtitulo-0',2,false],['sello',1,true]])
    const arriba=cajas()
    assert.ok(arriba.titulo.c>=arriba['marcador-0'].d+27)
    e.parametros.lugar='abajo'
    await validar(l)
    const abajo=cajas()
    assert.ok(abajo.titulo.d<=abajo.sello.c && abajo.titulo.d>arriba.titulo.d)
    e.subtitulos[0].texto='W'.repeat(200)
    await assert.rejects(validar(l),err=>err.errores[0].campo==='subtitulos' && err.errores[0].entran>0)
  }
})

test('los subtítulos comparten la línea de base, con tildes o descendentes',async t=>{
  const {foto,revisar}=proyecto(t)
  foto('luz',1080,1080,'white')
  for (const l of await revisar(['luz'])) {
    const [e]=l.escenas, rec=recursos(l.fuente), frases=['Águila','voz','a color']
    e.subtitulos=frases.map((texto,i)=>({texto,inicio:i,fin:i+1}))
    // La escena dura dos cuadros: el tercero no llega a verse.
    const textos=imagen.componer[l.formato]({escena:e,linea:l,parametros:e.parametros,fps:l.fps},l.zona,rec)
    assert.equal(textos.length,3)
    assert.equal(new Set(textos.map(t=>t.renglones.length+' '+t.size+' '+t.renglones[0].y)).size,1)
    // Alinear cada tinta por arriba, en cambio, los movería.
    assert.ok(new Set(textos.map(t=>Math.round(rec.medir(t.renglones[0].texto,t.size).actualBoundingBoxAscent))).size>1)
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
    assert.deepEqual(pixel(d.ctx,500,500),[22,24,29,255])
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
