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
import { cifra } from '../src/dato.mjs'
import { recursos, trozos, caja, visible } from '../src/texto.mjs'
import { FORMATOS } from '../src/formatos.mjs'
import { FPS } from '../src/reloj.mjs'
import { EN_PRUEBA, salidaDe } from './comun.mjs'

setPriority(10)

const dir=mkdtempSync(join(tmpdir(),'dato-'))
test.after(()=>rmSync(dir,{recursive:true,force:true}))
const lienzo=createCanvas(1080,1920), g=lienzo.getContext('2d')
g.fillStyle='white'
g.fillRect(0,0,1080,1920)
const imagenes={foto:join(dir,'foto.png')}
writeFileSync(imagenes.foto,lienzo.encodeSync('png'))

const NUMERO={etiqueta:'THE SHIELD',valor:930,prefijo:'≈ ',sufijo:' °C',detalle:'carbon foam',
  fuente:'Illustration: NASA GSFC/CIL/Brian Monroe'}
const palabras={a:'The shield faces about 930 degrees'.split(' ')
  .map((palabra,i)=>({palabra,inicio:12000+i*24000,fin:30000+i*24000}))}

function revisar(formato,parametros,{fps=30,anim='dato',idioma='en',ventana=192000,voz=true}={}) {
  const escena={id:'e',anim,ventana,parametros:JSON.parse(JSON.stringify({imagen:'foto',...parametros})),
    voz:voz?[{toma:'a',frase:'The shield faces about 930 degrees'}]:[],...(voz && {subtitulos:{palabras:4}})}
  return chequear({version:1,fps,...(idioma && {idioma}),total:0,salidas:[salidaDe(formato)],escenas:[escena]},
    {palabras:voz?palabras:{},imagenes}).then(([l])=>l)
}
function textos(l) {
  const [e]=l.escenas
  return MODULOS[e.anim].componer[l.formato]({escena:e,parametros:e.parametros,fps:l.fps,linea:l},l.zona,recursos(l.fuente))
}
const numeros=lista=>lista.filter(t=>t.id.startsWith('numero'))
const dicho=t=>t.renglones.map(r=>r.texto).join(' ')
const pisa=(p,q)=>p.a<q.b && p.b>q.a && p.c<q.d && p.d>q.c

test('miles y decimales según el idioma',()=>{
  assert.equal(cifra(1234567.25,2,'en'),'1,234,567.25')
  assert.equal(cifra(1234567.25,2,'es'),'1.234.567,25')
  assert.equal(cifra(930,0),'930')
  assert.equal(cifra(-1500,0,'en'),'-1,500')
  assert.equal(cifra(-0.001,1,'en'),'0.0')
})

test('el número sigue el idioma del guion',async()=>{
  for (const [idioma,final] of [['en','12,742.5 km'],['es','12.742,5 km'],[null,'12.742,5 km']]) {
    const l=await revisar('vertical',{etiqueta:'Earth',valor:12742.5,decimales:1,sufijo:' km'},{idioma})
    assert.equal(dicho(numeros(textos(l)).at(-1)),final)
  }
})

for (const formato of EN_PRUEBA) test(formato+': cuenta, queda quieto y dura lo mismo a cada fps',async()=>{
  for (const fps of FPS) {
    const l=await revisar(formato,{...NUMERO,en:0.5},{fps})
    const [e]=l.escenas, lista=textos(l), cuenta=numeros(lista), en=e.parametros.en
    assert.equal(en,e.inicio+Math.round(fps/2))
    assert.equal(dicho(cuenta[0]),'≈ 0 °C')
    assert.equal(cuenta[0].desde,en)
    const valores=cuenta.map(t=>Number(dicho(t).replace(/[^\d]/g,'')))
    assert.ok(valores.every((v,i)=>!i || v>valores[i-1]))
    const final=cuenta.at(-1)
    assert.equal(dicho(final),'≈ 930 °C')
    assert.equal(final.hasta,e.fin)
    // La cuenta termina antes de 0,9 s y el número queda quieto el resto.
    assert.ok((final.desde-en)/fps>0.6 && (final.desde-en)/fps<=0.9,fps+' '+(final.desde-en)/fps)
    assert.ok(cuenta.every((t,i)=>!i || t.desde===cuenta[i-1].hasta))
    // La entrada sube 24 px en 0,35 s.
    const dy=final.dy.slice(en-e.inicio)
    assert.equal(dy[0],24)
    assert.equal(dy[Math.ceil(0.35*fps)],0)
    assert.ok(dy[Math.floor(0.1*fps)]>0)

    // El bloque no se mueve ni cambia de ancho mientras cuenta, y el borde
    // derecho del número queda donde termina.
    const rec=recursos(l.fuente)
    assert.equal(new Set(cuenta.map(t=>JSON.stringify(t.rect))).size,1)
    const derecha=t=>t.renglones[0].x+rec.medir(dicho(t),t.size).width/2
    assert.ok(cuenta.every(t=>Math.abs(derecha(t)-derecha(final))<1e-6))
    const bloque=lista.filter(t=>['etiqueta','detalle'].includes(t.id)).concat(final)
    assert.equal(new Set(bloque.map(t=>t.rect.a+' '+t.rect.b)).size,1)

    for (let f=e.inicio;f<e.fin;f++) {
      const vistos=lista.filter(t=>visible(t,f))
      assert.equal(vistos.some(t=>t.id==='etiqueta'),f>=en)
      for (const t of vistos) for (const p of trozos(t,f,e)) {
        const c=caja(rec.medir(p.texto,t.size),p.x,p.y)
        for (const k of [c,t.rect])
          assert.ok(k.a>=l.zona.x0 && k.b<=l.zona.x1 && k.c>=l.zona.y0 && k.d<=l.zona.y1,t.id+' '+f)
      }
      const credito=vistos.find(t=>t.id==='fuente')
      assert.equal(credito.size,FORMATOS[formato].minimo)
      for (const t of vistos) if (t!==credito) assert.ok(!pisa(t.rect,credito.rect) && t.rect.d<=credito.rect.c,t.id)
    }
    assert.ok(lista.some(t=>t.id==='subtitulo-0'))
  }
})

test('una escena corta cuenta en la mitad del tiempo',async()=>{
  const l=await revisar('vertical',NUMERO,{ventana:48000,voz:false})
  const final=numeros(textos(l)).at(-1)
  assert.ok(final.desde<=15 && final.hasta===30)
})

for (const formato of EN_PRUEBA) test(formato+': texto como valor, en cada lugar',async()=>{
  const posiciones=[]
  for (const lugar of ['arriba','centro','abajo']) {
    const l=await revisar(formato,{etiqueta:'REAL IMAGE',valor:'ITS OWN CAMERA',detalle:'December 2024',lugar})
    const bloque=textos(l).filter(t=>['etiqueta','valor','detalle'].includes(t.id))
    assert.equal(bloque.length,3)
    posiciones.push(bloque[0].rect.c)
    const d=dibujante(l)
    await d.preparar(l.escenas[0])
    const {rect}=bloque[0]
    const [r,v]=d.dibujar(l.escenas[0].fin-1).getContext('2d').getImageData(rect.a+2,rect.c+2,1,1).data
    // La placa oscura sobre la foto blanca.
    assert.ok(r<60 && v<90)
  }
  assert.ok(posiciones[0]<posiciones[1] && posiciones[1]<posiciones[2],String(posiciones))
})

for (const formato of EN_PRUEBA) test(formato+': lo que no entra dice qué acortar',async()=>{
  const largo='Much too long '.repeat(20).trim()
  const base={etiqueta:'Label',valor:'Value',detalle:'Detail'}
  for (const campo of ['etiqueta','valor','detalle','fuente'])
    await assert.rejects(revisar(formato,{...base,[campo]:largo},{voz:false}),e=>{
      assert.match(e.ingles,new RegExp('Field parametros\\.'+campo+', .*about \\d+ fit'))
      return true
    },campo)
  await assert.rejects(revisar(formato,{...NUMERO,sufijo:' degrees'.repeat(30)},{voz:false}),
    e=>e.errores.some(d=>d.codigo==='TEXTO_DESBORDA' && d.id.startsWith('numero')))
})

test('prefijo, sufijo y decimales son solo de un número',async()=>{
  for (const extra of [{prefijo:'≈ '},{sufijo:' °C'},{decimales:1}]) {
    await assert.rejects(revisar('vertical',{etiqueta:'A',valor:'text',...extra}),/valor must be number/)
    await revisar('vertical',{etiqueta:'A',valor:1,...extra})
  }
  await assert.rejects(revisar('vertical',{etiqueta:'A',valor:1,decimales:4}),/decimales must be <= 3/)
})

test('la foto toma el crédito y sin él no cambia',async()=>{
  for (const formato of EN_PRUEBA) {
    const parametros={titulo:'A title',lugar:'abajo'}
    const sin=textos(await revisar(formato,parametros,{anim:'imagen'}))
    const con=textos(await revisar(formato,{...parametros,fuente:NUMERO.fuente},{anim:'imagen'}))
    const credito=con.find(t=>t.id==='fuente')
    assert.equal(sin.some(t=>t.id==='fuente'),false)
    for (const id of ['titulo','subtitulo-0']) {
      const [a,b]=[sin,con].map(lista=>lista.find(t=>t.id===id).rect)
      assert.equal(a.d-b.d,con.find(t=>t.id==='fuente').rect.d-credito.rect.c+8,id)
    }
  }
})

test('con modo llena el bloque no tapa la región protegida',async()=>{
  const p={...NUMERO,modo:'llena',proteger:{x:0.4,y:0.55,ancho:0.2,alto:0.1}}
  await revisar('vertical',p)
  await assert.rejects(revisar('vertical',{...p,proteger:{x:0,y:0,ancho:1,alto:1}}),/REGION/)
})

test('dato y cierre llevan planos y clips como imagen, y su en es solo del texto',async()=>{
  const planos=[{imagen:'foto'},{imagen:'foto',modo:'llena',centro:{x:0.5},movimiento:{tipo:'acercar'},en:1}]
  for (const [anim,textos] of [['dato',{etiqueta:'THE SHIELD',valor:930}],['cierre',{pregunta:'Would you go?'}]]) {
    const m=MODULOS[anim]
    assert.deepEqual(m.fondo({clip:'c',inicio:2,velocidad:0.5,en:30,...textos},'vertical').map(p=>[p.clip,p.inicio,p.velocidad,p.en]),
      [['c',2,0.5,undefined]])
    assert.deepEqual([{clip:'c'},{imagen:'foto'},{planos}].map(p=>m.mueve(p,'vertical')),[true,false,true])
    const l=await revisar('vertical',{imagen:undefined,planos,...textos,en:2},{anim})
    assert.deepEqual([l.escenas[0].parametros.en,l.escenas[0].parametros.planos[1].en],[60,30])
    await assert.rejects(revisar('vertical',{imagen:undefined,...textos},{anim}),e=>/imagen|clip|planos/.test(e.message))
  }
})
