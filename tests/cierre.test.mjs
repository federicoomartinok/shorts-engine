// Dibuja cuadros y no renderiza: no necesita FFmpeg.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { mkdtempSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority,tmpdir } from 'node:os'
import { join } from 'node:path'
import { chequear } from '../src/index.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { recursos, cajas, visible } from '../src/texto.mjs'
import { tinta } from '../src/rotulos.mjs'
import { FPS } from '../src/reloj.mjs'
import { FORMATOS } from '../src/formatos.mjs'
import { EN_PRUEBA, salidaDe } from './comun.mjs'

setPriority(10)

const dir=mkdtempSync(join(tmpdir(),'cierre-'))
test.after(()=>rmSync(dir,{recursive:true,force:true}))
const lienzo=createCanvas(1080,1920), g=lienzo.getContext('2d')
g.fillStyle='white'
g.fillRect(0,0,1080,1920)
const imagenes={foto:join(dir,'foto.png')}
writeFileSync(imagenes.foto,lienzo.encodeSync('png'))

const CIERRE={pregunta:'WOULD YOU GO?',opciones:['Yes','No'],indicacion:'Pick one',
  fuente:'Illustration: NASA GSFC/CIL/Brian Monroe'}

function revisar(formato,parametros,{fps=30,ventana=144000}={}) {
  const escena={id:'e',anim:'cierre',ventana,voz:[],parametros:{imagen:'foto',...parametros}}
  return chequear({version:1,fps,total:0,salidas:[salidaDe(formato)],escenas:[escena]},
    {palabras:{},imagenes}).then(([l])=>l)
}
function textos(l) {
  const [e]=l.escenas
  return MODULOS.cierre.componer[l.formato]({escena:e,parametros:e.parametros,fps:l.fps,linea:l},l.zona,recursos(l.fuente))
}
const PROPIOS=['pregunta','opcion-1','opcion-2','indicacion']

for (const formato of EN_PRUEBA) test(formato+': entran de a una, a los mismos segundos en cada fps',async()=>{
  for (const fps of FPS) {
    const l=await revisar(formato,{...CIERRE,en:0.5},{fps})
    const [e]=l.escenas, lista=textos(l), rec=recursos(l.fuente), en=e.parametros.en
    const propios=PROPIOS.map(id=>lista.find(t=>t.id===id))
    propios.forEach((t,i)=>assert.equal(t.desde,en+i*Math.floor(0.4*fps),t.id+' '+fps))
    for (const t of propios) {
      assert.equal(t.hasta,e.fin)
      // La pregunta entra creciendo; lo demás sube 24 px.
      const i=t.desde-e.inicio
      if (t.id==='pregunta') assert.deepEqual([t.dy,t.golpe.escalas[i].toFixed(6),t.golpe.escalas[i+Math.ceil(0.2*fps)]],[undefined,'0.700000',1])
      else assert.deepEqual([t.golpe,t.dy[i],t.dy[i+Math.ceil(0.3*fps)]],[undefined,24,0])
    }
    // El eje de los textos es el del cuadro, no el de la zona segura.
    const [,uno,dos]=propios, eje=FORMATOS[formato].ancho/2
    assert.equal(uno.rect.c,dos.rect.c)
    assert.equal(uno.rect.b-uno.rect.a,dos.rect.b-dos.rect.a)
    assert.equal(dos.rect.a-uno.rect.b,28)
    assert.ok(Math.abs(eje-uno.rect.a-(dos.rect.b-eje))<=1)
    for (let f=e.inicio;f<e.fin;f++) for (const t of lista.filter(t=>visible(t,f)))
      for (const c of [...cajas(t,f,e,rec.medir,t.borde),...(t.rect ? [t.rect] : [])])
        assert.ok(c.a>=l.zona.x0 && c.b<=l.zona.x1 && c.c>=l.zona.y0 && c.d<=l.zona.y1,t.id+' '+f)
  }
})

for (const formato of EN_PRUEBA) test(formato+': la segunda opción todavía no se ve cuando entra la primera',async()=>{
  const l=await revisar(formato,CIERRE)
  const [,uno,dos]=textos(l)
  const d=dibujante(l)
  await d.preparar(l.escenas[0])
  const esquina=(f,t)=>d.dibujar(f).getContext('2d').getImageData(t.rect.a+2,t.rect.c+2,1,1).data[0]
  // La placa oscura sobre la foto blanca, o sobre su fondo apagado en horizontal.
  assert.ok(esquina(uno.desde,uno)<60)
  assert.ok(esquina(uno.desde,dos)>100)
  assert.ok(esquina(dos.desde,dos)<60)
})

for (const formato of EN_PRUEBA) test(formato+': sin opciones y en cada lugar',async()=>{
  const posiciones=[]
  for (const lugar of ['arriba','centro','abajo']) {
    const l=await revisar(formato,{pregunta:'Would you go to the Sun if you could come back?',lugar}), lista=textos(l)
    assert.deepEqual(lista.map(t=>t.id),['pregunta'])
    assert.ok(lista[0].renglones.length<=3)
    posiciones.push(tinta(lista[0],l.escenas[0],recursos(l.fuente)).c)
  }
  assert.ok(posiciones[0]<posiciones[1] && posiciones[1]<posiciones[2],String(posiciones))
  assert.equal(textos(await revisar(formato,{pregunta:'Go?',indicacion:'Comment below'})).length,2)
})

test('una escena corta junta las entradas',async()=>{
  const l=await revisar('vertical',CIERRE,{ventana:48000})
  assert.deepEqual(PROPIOS.map(id=>textos(l).find(t=>t.id===id).desde),[0,6,12,18])
})

for (const formato of EN_PRUEBA) test(formato+': lo que no entra dice qué acortar',async()=>{
  const largo='Much too long '.repeat(20).trim()
  for (const campo of ['pregunta','indicacion','fuente'])
    await assert.rejects(revisar(formato,{...CIERRE,[campo]:largo}),e=>{
      assert.match(e.ingles,new RegExp('Field parametros\\.'+campo+', .*about \\d+ fit'))
      return true
    },campo)
  for (const [opciones,id] of [[[largo,'No'],'opcion-1'],[['Yes','W'.repeat(40)],'opcion-2']])
    await assert.rejects(revisar(formato,{...CIERRE,opciones}),
      e=>e.errores.some(d=>d.id===id && /Shorten|shorten/.test(d.ingles)),id)
})

test('las opciones son dos o ninguna',async()=>{
  for (const opciones of [['Yes'],['Yes','No','Maybe']])
    await assert.rejects(revisar('vertical',{...CIERRE,opciones}),/opciones must NOT have (fewer|more) than 2/)
})
