import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync,writeFileSync,rmSync } from 'node:fs'
import { setPriority,tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCanvas,loadImage,getTextRenderer } from '@napi-rs/canvas'
import { hash } from '../scripts/reglas.mjs'
import { leer } from '../src/leer.mjs'
import { compilar } from '../src/compilar.mjs'
import { chequear } from '../src/index.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { FORMATOS } from '../src/formatos.mjs'
import { EN_PRUEBA, salidaDe, MARCAS_DEMO, leer as leerGuion } from './comun.mjs'

setPriority(10)
const linea=(formato,datos=leer())=>compilar(datos,{salida:salidaDe(formato),marcas:MARCAS_DEMO})
const carpeta={horizontal:'tests/oro/win32-x64/',vertical:'tests/oro/win32-x64/vertical/'}
function comparar(a,b,exacto=false) {
  assert.equal(a.length,b.length)
  if (exacto) {
    if(hash(a)===hash(b)) return
    let pixeles=0, niveles=0
    for(let i=0;i<a.length;i+=4) {
      let delta=0
      for(let j=i;j<i+4;j++) delta=Math.max(delta,Math.abs(a[j]-b[j]))
      if(delta) pixeles++
      niveles=Math.max(niveles,delta)
    }
    assert.fail(pixeles+' píxeles distintos, máximo '+niveles+' niveles')
  }
  let malos=0
  for (let i=0;i<a.length;i+=4) {
    let delta=0
    for(let j=i;j<i+4;j++) delta=Math.max(delta,Math.abs(a[j]-b[j]))
    if (delta>32) throw Error('Más de 32 niveles')
    if (delta>2) malos++
  }
  if (malos>a.length/4*1e-5) throw Error('Demasiados píxeles')
}

for (const formato of EN_PRUEBA) test(formato+': oro y desplazamiento de 1 px',async()=>{
  const l=await linea(formato), {ancho,alto}=FORMATOS[formato]
  assert.equal(getTextRenderer(),'portable')
  const d=dibujante(l)
  for(const f of [30,180,329,330,331]) {
    const ref=createCanvas(ancho,alto)
    ref.getContext('2d').drawImage(await loadImage(carpeta[formato]+f+'.png'),0,0)
    comparar(ref.data(),d.dibujar(f).data(),process.platform==='win32' && process.arch==='x64')
  }
  const original=Buffer.from(d.dibujar(330).data())
  const pintar=d.ctx.fillText.bind(d.ctx)
  // El título va en mayúsculas y en vertical, partido en renglones.
  const titulo=l.escenas[1].parametros.texto.toUpperCase(), renglones=[titulo,...titulo.split(' ')]
  d.ctx.fillText=(s,x,y)=>pintar(s,x+Number(renglones.includes(s)),y)
  const movido=d.dibujar(330).data()
  assert.throws(()=>comparar(original,movido),/niveles|píxeles/)
  assert.throws(()=>comparar(original,movido,true))
  const cambio=Buffer.from(original)
  for(let i=0;i<21;i++) cambio[4*i]+=3
  assert.throws(()=>comparar(original,cambio),/píxeles/)
})

for (const formato of EN_PRUEBA) test(formato+': un guion sin idioma se ve como siempre',async()=>{
  const {ancho,alto}=FORMATOS[formato], exacto=process.platform==='win32' && process.arch==='x64'
  const d=dibujante(await linea(formato,leerGuion()))
  const ingles=dibujante(await linea(formato,{...leerGuion(),idioma:'en'}))
  for(const f of [30,330]) {
    const ref=createCanvas(ancho,alto)
    ref.getContext('2d').drawImage(await loadImage(carpeta[formato]+'es-'+f+'.png'),0,0)
    comparar(ref.data(),d.dibujar(f).data(),exacto)
    assert.throws(()=>comparar(ref.data(),ingles.dibujar(f).data(),exacto),/niveles|píxeles/)
  }
})

for (const formato of EN_PRUEBA) test(formato+': estado sucio y orden arbitrario',async ()=>{
  const l=await linea(formato)
  const frio=hash(dibujante(l).dibujar(330).data())
  const {dibujar,ctx}=dibujante(l)
  for(let i=0;i<50;i++) {
    dibujar(i*173%360)
    ctx.translate(50,80)
    ctx.globalAlpha=0.4
    ctx.rect(0,0,20,20)
    ctx.clip()
    ctx.setLineDash([2,8])
  }
  assert.equal(hash(dibujar(330).data()),frio)
  ctx.save()
  assert.throws(()=>dibujar(10),/save sin restore/)
})

function paisaje(w,h,dibujo=false) {
  const c=createCanvas(w,h), ctx=c.getContext('2d'), p=ctx.createImageData(w,h)
  // El sol y el grano crecen con las imágenes de más de 960 px de ancho.
  const escala=Math.max(1,w/960), columnas=Math.ceil(w/escala)
  let semilla=421
  const ruido=Array.from({length:columnas*Math.ceil(h/escala)},()=>{
    semilla=(Math.imul(1664525,semilla)+1013904223)>>>0
    return semilla>>>24===0?12:0
  })
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const u=Math.floor(x*256/w), v=Math.floor(y*256/h)
    const grano=ruido[Math.floor(y/escala)*columnas+Math.floor(x/escala)]
    const sol=(x-(w*3>>2))**2+(y-(h*3>>3))**2<(72*escala)**2
    const onda=n=>Math.abs((n&31)-16)
    const cresta=dibujo?0:onda(u*3)>>2
    const cerro=v>110+(Math.abs(u-82)>>1)+cresta
    const fondo=!dibujo && v>119+(Math.abs(u-208)>>2)+onda(u)
    const reflejo=!dibujo && Math.abs(u-192)<onda(y*7)
    const agua=v>178, luz=agua?((255-v)>>3)*6:(v>>3)*4
    const i=(y*w+x)*4
    const rgb=agua?(reflejo?[165,127,87]:[12,45+luz,73+luz]):
      cerro?[22,57,64]:fondo?[61,77,99]:sol?[253,181,70]:[15+luz,22+luz,52+luz]
    p.data[i]=rgb[0]+grano
    p.data[i+1]=rgb[1]+grano
    p.data[i+2]=rgb[2]+grano
    p.data[i+3]=dibujo && !sol && !cerro && !agua?0:255
  }
  ctx.putImageData(p,0,0)
  return c.encodeSync('png')
}

test('módulos de foto: paisajes y transparencia',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'oro-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const imagenes={}
  for(const [id,...args] of [['ancha',2400,1350],['alta',540,960],['dibujo',640,640,true]]) {
    imagenes[id]=join(dir,id+'.png')
    writeFileSync(imagenes[id],paisaje(...args))
  }
  const escenas=[['ancha','imagen',{imagen:'ancha',titulo:'El lago',destacado:'lago'}],
    ['alta','imagen',{imagen:'alta',titulo:'La cima'}],['dibujo','imagen',{imagen:'dibujo'}],
    ['dato','dato',{imagen:'ancha',etiqueta:'Altura',valor:1250.5,decimales:1,sufijo:' m',detalle:'sobre el lago',fuente:'Foto: archivo'}],
    ['cierre','cierre',{imagen:'alta',pregunta:'¿Subirías a la cima?',destacado:'la cima?',opciones:['Sí','No'],indicacion:'Elegí una',fuente:'Foto: archivo'}]
  ].map(([id,anim,parametros])=>({id,anim,voz:[],ventana:96000,parametros}))
  escenas[2].veredicto={valor:'CIERTO',en:0}
  const datos={version:1,fps:30,salidas:leer().salidas,total:1,escenas}
  for(const l of await chequear(datos,{imagenes,palabras:{}})) {
    const d=dibujante(l), {ancho,alto}=FORMATOS[l.formato]
    for(const e of l.escenas) {
      const {inicio,fin}=e
      if(e.id==='dibujo') e.subtitulos=[{inicio,fin,texto:'Luz de tarde',enfasis:[{palabra:0,inicio,fin}]}]
      await d.preparar(e)
      const ruta='tests/oro/win32-x64/imagen/'+l.formato+'-'+e.id+'.png'
      // El último cuadro: con todo adentro y quieto.
      const actual=d.dibujar(fin-1)
      const ref=createCanvas(ancho,alto)
      ref.getContext('2d').drawImage(await loadImage(ruta),0,0)
      try {
        comparar(ref.data(),actual.data(),process.platform==='win32' && process.arch==='x64')
      } catch(err) {
        // Conservar las cifras exactas en el log si falla la tolerancia.
        console.error(ruta,err.message)
        comparar(ref.data(),actual.data(),true)
        throw err
      }
      if(l.formato==='horizontal' && e.id==='alta')
        await variantes(t,l,e,Buffer.from(actual.data()))
    }
  }
})

async function variantes(t,l,e,original) {
  const proto=Object.getPrototypeOf(createCanvas(1,1).getContext('2d'))
  for(const caso of ['fillStyle','filter','drawImage','otra']) {
    const d=dibujante(l)
    await d.preparar(caso==='otra'?l.escenas[0]:e)
    if(caso==='drawImage') {
      const dibujar=proto.drawImage
      t.mock.method(proto,caso,function(foto,x,...args) {
        const mover=this.canvas.width===1920 && foto.width===540
        return dibujar.call(this,foto,x+Number(mover),...args)
      })
    } else if(caso!=='otra') {
      const {set}=Object.getOwnPropertyDescriptor(proto,caso)
      const [antes,despues]=caso==='filter'?['blur(4px)','blur(3px)']:
        ['rgba(0,0,0,0.45)','rgba(0,0,0,0.40)']
      t.mock.setter(proto,caso,function(v){ set.call(this,v===antes?despues:v) })
    }
    try {
      const cambio=d.dibujar(e.fin-1).data()
      assert.throws(()=>comparar(original,cambio),/niveles|píxeles/,caso)
      assert.throws(()=>comparar(original,cambio,true),/píxeles/,caso)
    } finally {
      t.mock.restoreAll()
    }
  }
}
