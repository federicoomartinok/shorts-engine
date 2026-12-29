import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority,tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { compilar } from '../src/compilar.mjs'
import { chequear } from '../src/index.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { tarjeta } from '../src/tarjeta.mjs'
import { formato, recursos } from '../src/texto.mjs'
import { leer, salidaDe } from './comun.mjs'

setPriority(10)
// El título va en mayúsculas: cedillas arriba y acentos apilados abajo.
function guion() {
  const d=leer()
  d.total=0
  d.escenas.pop()
  d.escenas[0].parametros.texto='Ç'.repeat(6)+' '+'Ắ'.repeat(6)
  return d
}
const compilado=(d,modulos)=>compilar(d,{salida:salidaDe('vertical',d),modulos})

// Píxeles con tinta de dos renglones a la vez, dibujando cada uno por separado.
function compartidos({size,familia,renglones}) {
  const tintas=renglones.map(r=>{
    const ctx=createCanvas(1080,1920).getContext('2d')
    formato(ctx,size,familia)
    ctx.fillText(r.texto,r.x,r.y)
    return ctx.getImageData(0,0,1080,1920).data
  })
  let n=0
  for (let i=3;i<tintas[0].length;i+=4) if (tintas.filter(t=>t[i]).length>1) n++
  return n
}

test('dos renglones de un título no comparten tinta',async ()=>{
  const d=guion(), l=await compilado(d)
  const [escena]=l.escenas
  const titulo=tarjeta.componer.vertical({parametros:escena.parametros,escena,fps:l.fps,linea:l},
    l.zona,recursos(d.fuente)).find(t=>t.id==='texto')
  assert.equal(titulo.size,172)
  assert.deepEqual(titulo.renglones.map(r=>r.texto),['ÇÇÇÇÇÇ','ẮẮẮẮẮẮ'])
  assert.equal(compartidos(titulo),0)
  // Con el interlineado fijo de antes se pisan.
  const [a,b]=titulo.renglones
  assert.ok(compartidos({...titulo,renglones:[a,{...b,y:a.y+172}]})>0)
})

test('renglones pisados de un mismo texto no compilan',async ()=>{
  const fijo=(p,zona,rec)=>tarjeta.componer.vertical(p,zona,rec).map(t=>t.id!=='texto' ? t :
    {...t,renglones:t.renglones.map((r,i)=>({...r,y:t.renglones[0].y+i*172}))})
  const modulos={tarjeta:{...tarjeta,componer:{...tarjeta.componer,vertical:fijo}}}
  await assert.rejects(()=>compilado(guion(),modulos),/vertical pregunta texto cuadro \d+ SOLAPE/)
})

test('donde la tinta entra, el interlineado es el de siempre',()=>{
  const {pasos}=recursos(leer().fuente).ajustar('pan pan',{ancho:300,nominal:176,piso:112,maximo:4})
  assert.deepEqual(pasos,[197])
})

const dir=mkdtempSync(join(tmpdir(),'renglones-'))
test.after(()=>rmSync(dir,{recursive:true,force:true}))
const imagenes={foto:join(dir,'foto.png')}
writeFileSync(imagenes.foto,createCanvas(1080,1920).encodeSync('png'))
const CAMPO={tarjeta:['texto','texto'],imagen:['titulo','titulo'],cierre:['pregunta','pregunta']}
// El título de un módulo como queda en pantalla, y lo que lleva resaltado.
async function titulo(formato,anim,contenido,destacado) {
  const [campo,id]=CAMPO[anim]
  const parametros={...(anim!=='tarjeta' && {imagen:'foto'}),[campo]:contenido,...(destacado && {destacado})}
  const [l]=await chequear({version:1,fps:30,total:0,salidas:[{...leer().salidas.find(s=>s.formato===formato)}],
    escenas:[{id:'e',anim,parametros,voz:[],ventana:96000}]},{palabras:{},imagenes})
  const [e]=l.escenas
  const t=MODULOS[anim].componer[formato]({escena:e,parametros:e.parametros,fps:30,linea:l},l.zona,recursos(l.fuente)).find(t=>t.id===id)
  return {size:t.size,lista:t.renglones.map(r=>r.texto),
    resaltado:t.renglones.flatMap(r=>(r.tramos??[]).filter(p=>p.desde!==undefined).map(p=>p.texto)).join(' ')}
}

test('un título no deja sola una palabra de una o dos letras',async()=>{
  const cima=await titulo('vertical','cierre','¿Subirías a la cima?','la cima?')
  assert.deepEqual(cima.lista,['¿SUBIRÍAS','A LA CIMA?'])
  assert.equal(cima.resaltado,'LA CIMA?')
  // Para juntarlas la letra baja, pero poco: sin la «a» los renglones ya entraban.
  const sin=await titulo('vertical','cierre','¿Subirías la cima?','la cima?')
  assert.ok(cima.size<sin.size && cima.size>=0.8*sin.size,cima.size+' contra '+sin.size)
  for (const formato of ['vertical','horizontal']) for (const anim of Object.keys(CAMPO))
    for (const [contenido,destacado] of [['El lago','lago'],['Volver a empezar','empezar'],['Una luz y una sombra','una sombra'],
      ['Tres corazones a la vez','la vez'],['Would you go?','Would you'],['Would you go?']]) {
      const {lista,resaltado}=await titulo(formato,anim,contenido,destacado), donde=[formato,anim,...lista].join(' / ')
      assert.ok(!lista.some(r=>/^\P{L}*\p{L}{1,2}\P{L}*$/u.test(r)),donde)
      assert.equal(lista.join(' '),contenido.toUpperCase())
      assert.equal(resaltado,(destacado??'').toUpperCase(),donde)
    }
})

test('si no hay con quién juntarla, la palabra corta queda sola y el título pasa',async()=>{
  assert.deepEqual((await titulo('vertical','tarjeta','Sí')).lista,['SÍ'])
  // La palabra más larga que entra: con otra al lado ya no.
  let lista
  for (let n=1;;n++) {
    try { ({lista}=await titulo('vertical','tarjeta','Ya '+'m'.repeat(n))) }
    catch(e) { assert.ok(n>4,e.message); assert.deepEqual(lista,['YA','M'.repeat(n-1)]); break }
  }
})

test('lo destacado va en renglones propios solo si la letra no queda mucho más chica',async()=>{
  const cielo='Why does the sky turn red at sunset?', faro='The old lighthouse still guides small boats home'
  for (const [formato,anim,contenido,destacado,propios] of [
    ['vertical','imagen',cielo,'red',false],
    ['vertical','imagen',cielo,'red at sunset?',true],
    ['vertical','cierre',cielo,'red',false],
    ['horizontal','imagen',faro+' before every winter storm arrives','home',false],
    ['horizontal','tarjeta',faro,'lighthouse',false],
    ['horizontal','tarjeta',cielo,'red',true]]) {
    const liso=await titulo(formato,anim,contenido), con=await titulo(formato,anim,contenido,destacado)
    const donde=[formato,anim,destacado,con.size,'contra',liso.size,...con.lista].join(' / ')
    assert.equal(con.resaltado,destacado.toUpperCase(),donde)
    assert.ok(con.size>=0.8*liso.size,donde)
    if (propios) {
      // Más chica que sin destacar, pero no tanto: lo destacado empieza y termina renglón.
      assert.ok(con.size<liso.size,donde)
      assert.ok(con.lista.includes(destacado.toUpperCase()),donde)
    } else assert.deepEqual([con.size,con.lista],[liso.size,liso.lista],donde)
  }
})
