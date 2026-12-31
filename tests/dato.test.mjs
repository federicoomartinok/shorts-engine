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
import { tinta } from '../src/rotulos.mjs'
import { recursos, cajas, visible } from '../src/texto.mjs'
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
    const l=await revisar(formato,{...NUMERO,en:0.5,contar:true},{fps})
    const [e]=l.escenas, lista=textos(l), cuenta=numeros(lista), en=e.parametros.en
    assert.equal(en,e.inicio+Math.round(fps/2))
    assert.equal(dicho(cuenta[0]),'≈ 100 °C')
    assert.equal(cuenta[0].desde,en)
    const valores=cuenta.map(t=>Number(dicho(t).replace(/[^\d]/g,'')))
    assert.ok(valores.every((v,i)=>!i || v>valores[i-1]))
    const final=cuenta.at(-1)
    assert.equal(dicho(final),'≈ 930 °C')
    assert.equal(final.hasta,e.fin)
    // La cuenta termina antes de 0,9 s y el número queda quieto el resto.
    assert.ok((final.desde-en)/fps>0.6 && (final.desde-en)/fps<=0.9,fps+' '+(final.desde-en)/fps)
    assert.ok(cuenta.every((t,i)=>!i || t.desde===cuenta[i-1].hasta))
    // El número crece de 0,7 a 1 en 0,2 s y la etiqueta sube 24 px en 0,3 s, sin pasarse.
    const escalas=final.golpe.escalas.slice(en-e.inicio)
    assert.ok(Math.abs(escalas[0]-0.7)<1e-9)
    assert.ok(escalas[Math.floor(0.1*fps)]<1)
    assert.ok(escalas.every((k,i)=>k<=1 && (!i || k>=escalas[i-1]) && (i<0.2*fps || k===1)))
    const etiqueta=lista.find(t=>t.id==='etiqueta'), dy=etiqueta.dy.slice(en-e.inicio)
    assert.equal(dy[0],24)
    assert.ok(dy[Math.floor(0.1*fps)]>0)
    assert.ok(dy.every((v,i)=>v>=0 && (i<0.3*fps || v===0)))

    // La cuenta entra como un solo texto y no se mueve: comparte punto, altura y
    // letra, y el borde derecho del número queda donde termina.
    const rec=recursos(l.fuente)
    assert.equal(new Set(cuenta.map(t=>JSON.stringify([t.golpe,t.size,t.renglones[0].y]))).size,1)
    const derecha=t=>t.renglones[0].x+rec.medir(dicho(t),t.size).width/2
    assert.ok(cuenta.every(t=>Math.abs(derecha(t)-derecha(final))<1e-6))
    // Con las mismas cifras desde el primer cuadro, el número queda centrado: su medio
    // no se corre ni un cuarto de cifra.
    const ancho=rec.medir('0',final.size).width
    assert.ok(cuenta.every(t=>Math.abs(t.renglones[0].x-final.renglones[0].x)<ancho/4),
      String(Math.max(...cuenta.map(t=>Math.abs(t.renglones[0].x-final.renglones[0].x)))/ancho))

    for (let f=e.inicio;f<e.fin;f++) {
      const vistos=lista.filter(t=>visible(t,f))
      assert.equal(vistos.some(t=>t.id==='etiqueta'),f>=en)
      const enteras=t=>cajas(t,f,e,rec.medir,t.borde)
      for (const t of vistos) for (const k of enteras(t))
        assert.ok(k.a>=l.zona.x0 && k.b<=l.zona.x1 && k.c>=l.zona.y0 && k.d<=l.zona.y1,t.id+' '+f)
      const credito=vistos.find(t=>t.id==='fuente')
      assert.equal(credito.size,FORMATOS[formato].credito)
      const [abajo]=enteras(credito)
      for (const t of vistos) if (t!==credito) for (const k of enteras(t)) assert.ok(k.d<=abajo.c,t.id)
    }
    assert.ok(lista.some(t=>t.id==='subtitulo-0'))
  }
})

test('una escena corta cuenta en la mitad del tiempo',async()=>{
  const l=await revisar('vertical',{...NUMERO,contar:true},{ventana:48000,voz:false})
  const final=numeros(textos(l)).at(-1)
  assert.ok(final.desde<=15 && final.hasta===30)
})

test('la cuenta empieza con las mismas cifras que el final y no cambia de largo',async()=>{
  for (const [valor,decimales,primero,final] of [[930,0,'100','930'],[7,0,'0','7'],[0.85,2,'0.00','0.85'],
    [-1500,0,'-1,000','-1,500'],[12742.5,1,'10,000.0','12,742.5'],[9.96,1,'10.0','10.0'],[1000,0,'1,000','1,000'],[0,0,'0','0']]) {
    const vistos=numeros(textos(await revisar('vertical',{etiqueta:'A',valor,decimales,contar:true}))).map(dicho)
    assert.deepEqual([vistos[0],vistos.at(-1)],[primero,final])
    assert.equal(new Set(vistos.map(t=>t.length)).size,1,vistos.join(' '))
  }
})

for (const formato of EN_PRUEBA) test(formato+': texto como valor, en cada lugar',async()=>{
  const posiciones=[]
  for (const lugar of ['arriba','centro','abajo']) {
    const l=await revisar(formato,{etiqueta:'REAL IMAGE',valor:'ITS OWN CAMERA',detalle:'December 2024',lugar},{voz:false})
    const bloque=textos(l).filter(t=>['etiqueta','valor','detalle'].includes(t.id))
    assert.equal(bloque.length,3)
    const caja=tinta(bloque[0],l.escenas[0],recursos(l.fuente))
    posiciones.push(caja.c)
    const d=dibujante(l)
    await d.preparar(l.escenas[0])
    const {data}=d.dibujar(l.escenas[0].fin-1).getContext('2d')
      .getImageData(Math.floor(caja.a),Math.floor(caja.c),Math.ceil(caja.b-caja.a),Math.ceil(caja.d-caja.c))
    let oscuros=0
    for (let i=0;i<data.length;i+=4) if (data[i]<40) oscuros++
    // Letras blancas sobre la foto blanca: lo que las separa es el contorno.
    assert.ok(oscuros/(data.length/4)>0.1,String(oscuros/(data.length/4)))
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

test('without decimales, the number shows those of valor, also while counting',async()=>{
  for (const [valor,primero,final] of [[3.8,'0.0','3.8'],[0.4,'0.0','0.4'],[-0.25,'0.00','-0.25'],
    [1930.125,'1,000.000','1,930.125'],[930,'100','930'],[0,'0','0'],[1e12,'1,000,000,000,000','1,000,000,000,000']]) {
    const vistos=async contar=>numeros(textos(await revisar('vertical',{etiqueta:'A',valor,contar}))).map(dicho)
    assert.deepEqual(await vistos(false),[final])
    const cuenta=await vistos(true)
    assert.deepEqual([cuenta[0],cuenta.at(-1)],[primero,final])
    assert.equal(new Set(cuenta.map(t=>t.split('.')[1]?.length??0)).size,1,cuenta.join(' '))
  }
})

test('more than 3 decimals are rejected unless the script says how many to show',async()=>{
  const mostrado=async(valor,decimales)=>numeros(textos(await revisar('vertical',{etiqueta:'A',valor,decimales}))).map(dicho)
  for (const valor of [0.1234,-0.1234,1e-7,0.1+0.2]) await assert.rejects(mostrado(valor),{codigo:'DECIMALES_DE_MAS',
    ingles:'Scene e, Field parametros.valor, Value '+valor+' — This number has more than 3 decimal places. Round valor, or set decimales (0 to 3) to choose how many to show.'})
  // Con decimales, se muestran esos aunque redondeen.
  assert.deepEqual([await mostrado(0.1234,3),await mostrado(3.8,0)],[['0.123'],['4']])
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
    assert.equal(con.filter(t=>t.id==='fuente').length,1)
    // El lugar del crédito está siempre reservado: con él o sin él, nada se mueve.
    assert.deepEqual(con.filter(t=>t.id!=='fuente'),sin)
  }
})

test('con modo llena el bloque no tapa la región protegida',async()=>{
  const p={...NUMERO,modo:'llena',proteger:{x:0.4,y:0.16,ancho:0.2,alto:0.1}}
  await revisar('vertical',p)
  await assert.rejects(revisar('vertical',{...p,proteger:{x:0,y:0,ancho:1,alto:1}}),/REGION/)
})

test('dato y cierre llevan planos y clips como imagen, y su en es solo del texto',async()=>{
  const planos=[{imagen:'foto'},{imagen:'foto',modo:'llena',centro:{x:0.5},en:1}]
  for (const [anim,textos] of [['dato',{etiqueta:'THE SHIELD',valor:930}],['cierre',{pregunta:'Would you go?'}]]) {
    const m=MODULOS[anim]
    assert.deepEqual(m.fondo({clip:'c',inicio:2,velocidad:0.5,en:30,...textos},'vertical').map(p=>[p.clip,p.inicio,p.velocidad,p.en]),
      [['c',2,0.5,undefined]])
    assert.deepEqual([{clip:'c'},{imagen:'foto'},{planos}].map(p=>m.mueve(p,'vertical')),[true,false,false])
    const l=await revisar('vertical',{imagen:undefined,planos,...textos,en:2},{anim})
    assert.deepEqual([l.escenas[0].parametros.en,l.escenas[0].parametros.planos[1].en],[60,30])
    await assert.rejects(revisar('vertical',{imagen:undefined,...textos},{anim}),e=>/imagen|clip|planos/.test(e.message))
  }
})

// A counting number in zones where it fills the width, so a few pixels matter.
const ZONES={
  vertical:{nombre:'z',arriba:200,derecha:140,abajo:480,izquierda:80},
  uneven:{nombre:'z',arriba:250,derecha:180,abajo:440,izquierda:60},
  horizontal:{nombre:'z',arriba:54,derecha:96,abajo:54,izquierda:96}
}
async function counted(zone,fps,valor,{contar=true,frase='It takes six hundred days.'}={}) {
  const formato=zone==='horizontal'?'horizontal':'vertical'
  const words=frase.split(' ').map((palabra,i)=>({palabra,inicio:i*24000,fin:i*24000+20000}))
  const [l]=await chequear({version:1,fps,idioma:'en',total:0,salidas:[{id:formato,formato,zonas:[ZONES[zone]]}],
    escenas:[{id:'e',anim:'dato',ventana:240000,parametros:{imagen:'foto',modo:'entera',etiqueta:'IT TAKES',valor,contar},
      voz:[{toma:'a',frase}],subtitulos:{palabras:4}}]},{palabras:{a:words},imagenes})
  return l
}
// How far right of the final number a step sits when both end at the same advance.
function alignedX(l,step,last) {
  const rec=recursos(l.fuente), width=t=>rec.medir(t.renglones[0].texto,t.size).width
  return last.renglones[0].x+(width(last)-width(step))/2
}

test('a count with a step that reaches past a side is accepted and only that step moves',async()=>{
  for (const [zone,fps,valor,side] of [['vertical',30,2000,'right'],['vertical',24,20000,'right'],['horizontal',24,1111111111,'left']]) {
    const l=await counted(zone,fps,valor), steps=numeros(textos(l)), last=steps.at(-1)
    const still=numeros(textos(await counted(zone,fps,valor,{contar:false})))[0]
    assert.equal(last.renglones[0].x,still.renglones[0].x)
    const moved=steps.map(t=>t.renglones[0].x-alignedX(l,t,last)).filter(d=>Math.abs(d)>1e-6)
    assert.ok(moved.length>0 && moved.length<steps.length/2,valor+' moved '+moved.length)
    assert.ok(moved.every(d=>side==='right' ? d<0 && d>-8 : d>0 && d<16),valor+' '+moved.join(' '))
  }
})

test('a count is not refused for a letter size its final number does not fit',async()=>{
  const frase='It takes 38368 days in the shade of it.'
  const last=numeros(textos(await counted('uneven',24,38368,{frase}))).at(-1)
  const still=numeros(textos(await counted('uneven',24,38368,{frase,contar:false})))[0]
  assert.deepEqual([last.size,last.renglones[0].x],[still.size,still.renglones[0].x])
})

// 141,234 is wider than the safe area only at full size, and it is drawn while it grows in.
test('a step that sticks out only at full size, never at the size drawn, keeps its place',async()=>{
  const l=await counted('vertical',30,300000), steps=numeros(textos(l)), last=steps.at(-1)
  const step=steps.find(t=>t.renglones[0].texto==='141,234')
  const rec=recursos(l.fuente), [r]=step.renglones
  assert.ok(r.x+rec.medir(r.texto,step.size).actualBoundingBoxRight+step.borde>l.zona.x1)
  assert.equal(r.x,alignedX(l,step,last))
})

test('a step that would move far makes the letters of the whole count smaller instead',async()=>{
  const l=await counted('horizontal',24,1111111111), steps=numeros(textos(l)), last=steps.at(-1)
  const still=numeros(textos(await counted('horizontal',24,1111111111,{contar:false})))[0]
  const moves=steps.map(t=>t.renglones[0].x-alignedX(l,t,last))
  assert.ok(moves.every((d,i)=>Math.abs(d-(moves[i-1]??0))<=0.02*last.size),moves.join(' '))
  assert.ok(steps.every(s=>s.size===last.size) && last.size<still.size,last.size+' '+still.size)
  assert.equal(last.renglones[0].x,still.renglones[0].x)
})
