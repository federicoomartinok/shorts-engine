import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { tmpdir,setPriority } from 'node:os'
import { join } from 'node:path'
import { chequear } from '../src/index.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { imagen } from '../src/imagen.mjs'
import { tinta } from '../src/rotulos.mjs'
import { formato,recursos } from '../src/texto.mjs'

setPriority(10)
const {salidas}=JSON.parse(readFileSync('ejemplos/demo/escenas.json'))

// Luminancia relativa de un color, de 0 a 1.
function luzDe(color) {
  const canales=typeof color==='string' ? [1,3,5].map(i=>parseInt(color.slice(i,i+2),16)) : color
  return [0.2126,0.7152,0.0722].reduce((n,k,j)=>{
    const c=canales[j]/255
    return n+k*(c<=0.04045 ? c/12.92 : ((c+0.055)/1.055)**2.4)
  },0)
}

// Contraste del crédito a tamaño de teléfono, 360 px de ancho en vertical: la letra
// contra lo que la rodea, a un píxel. En horizontal, con la misma reducción. 4,5 es el
// mínimo de WCAG para letra chica.
function contrasteCredito(lienzo,t) {
  const achicar=(origen,dx,dy)=>{
    const c=createCanvas(Math.round(origen.width/3),Math.round(origen.height/3)), ctx=c.getContext('2d')
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(origen,-dx/3,-dy/3,c.width,c.height)
    return ctx.getImageData(0,0,c.width,c.height)
  }
  const letras=createCanvas(lienzo.width,lienzo.height), ctx=letras.getContext('2d')
  ctx.fillRect(0,0,letras.width,letras.height)
  ctx.fillStyle='#fff'
  formato(ctx,t.size,t.familia)
  for (const r of t.renglones) ctx.fillText(r.texto,r.x,r.y)
  const luz=(data,i)=>luzDe([data[4*i],data[4*i+1],data[4*i+2]])
  // Al achicar, tres filas y tres columnas caen en un píxel: se miden las nueve maneras.
  const dentro=[], fuera=[]
  for (let k=0;k<9;k++) {
    const corrido=[k%3,Math.floor(k/3)], {data:mascara,width:w}=achicar(letras,...corrido), {data}=achicar(lienzo,...corrido)
    for (let i=w;i<mascara.length/4-w;i++) {
      if (mascara[4*i]>200) dentro.push(luz(data,i))
      else if (mascara[4*i]<30 && [i-1,i+1,i-w,i+w].some(j=>mascara[4*j]>100)) fuera.push(luz(data,i))
    }
  }
  const media=l=>l.reduce((n,v)=>n+v,0)/l.length
  assert.ok(dentro.length>500 && fuera.length>500)
  return (media(dentro)+0.05)/(media(fuera)+0.05)
}

test('el crédito se lee en un teléfono sobre fondos claros, con detalle y oscuros',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'credito-')), imagenes={}
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  function foto(nombre,pintar) {
    const c=createCanvas(1920,1920)
    pintar(c.getContext('2d'),1920,1920)
    writeFileSync(imagenes[nombre]=join(dir,nombre+'.png'),c.encodeSync('png'))
  }
  const liso=color=>(ctx,w,h)=>{ ctx.fillStyle=color; ctx.fillRect(0,0,w,h) }
  const revisar=(fondo,p={})=>chequear({version:1,fps:30,salidas,total:0,escenas:[
    {id:'e',anim:'imagen',voz:[],ventana:3200,parametros:{imagen:fondo,...p}}]},{imagenes,palabras:{}})
  foto('claro',liso('#ffe36a'))
  foto('oscuro',liso('#0a0808'))
  foto('fuego',(ctx,w,h)=>{
    for (let i=0;i<w;i+=12) {
      ctx.fillStyle=['#ffb43c','#fff27a','#ffffff','#e07a20'][i/12%4]
      ctx.fillRect(i,0,12,h)
    }
  })
  for (const fondo of ['claro','oscuro','fuego'])
    for (const l of await revisar(fondo,{fuente:'Sun: NASA/SDO. Illustration: NASA'})) {
      const [e]=l.escenas, rec=recursos(l.fuente), d=dibujante(l)
      await d.preparar(e)
      const credito=imagen.componer[l.formato]({linea:l,escena:e,parametros:e.parametros,fps:l.fps},l.zona,rec).find(t=>t.id==='fuente')
      assert.equal(credito.size,{vertical:28,horizontal:40}[l.formato])
      assert.equal(credito.placa,undefined)
      // Discreto: el contorno más fino, menos blanco que los demás textos y contra el
      // borde de abajo de la zona segura.
      assert.equal(credito.borde,3)
      assert.ok(credito.color!=='#ffffff' && luzDe(credito.color)<0.75,credito.color)
      const abajo=tinta(credito,e,rec).d
      assert.ok(abajo<=l.zona.y1 && abajo>l.zona.y1-2,abajo+' '+l.zona.y1)
      const lienzo=d.dibujar(0), contraste=contrasteCredito(lienzo,credito)
      assert.ok(contraste>=4.5,fondo+' '+l.formato+': '+contraste)
      if (fondo==='oscuro') continue
      // Más apagado, con el color que tenía, no llega.
      const [sin]=(await revisar(fondo)).filter(m=>m.formato===l.formato), limpio=dibujante(sin)
      await limpio.preparar(sin.escenas[0])
      const apagado=limpio.dibujar(0), ctx=apagado.getContext('2d')
      formato(ctx,credito.size,credito.familia)
      Object.assign(ctx,{lineJoin:'round',lineWidth:6,strokeStyle:credito.contorno,fillStyle:'#BCBCBD'})
      for (const {texto,x,y} of credito.renglones) { ctx.strokeText(texto,x,y); ctx.fillText(texto,x,y) }
      const antes=contrasteCredito(apagado,credito)
      assert.ok(antes<4.5,fondo+' '+l.formato+' más apagado: '+antes)
    }
})
