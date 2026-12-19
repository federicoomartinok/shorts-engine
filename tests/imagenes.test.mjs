import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { createCanvas } from '@napi-rs/canvas'
import { chequear } from '../src/index.mjs'
import { carpetaImagenes } from '../src/imagenes.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { comparar } from '../src/espia.mjs'
import { foto, guion } from './foto.mjs'
import { minimo } from './minimo.mjs'

function carpeta(t) {
  const dir=mkdtempSync(join(tmpdir(),'fotos-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}

function muestra(tipo='png',color='#ff0000') {
  const c=createCanvas(96,64), ctx=c.getContext('2d')
  for(const [i,tinta] of [color,'#00ff00','#0000ff','#ffffff'].entries()) {
    ctx.fillStyle=tinta
    ctx.fillRect(i%2*48,Math.floor(i/2)*32,48,32)
  }
  return c.encodeSync(tipo,98)
}

const opciones={palabras:{},modulos:{foto},ffmpeg:'inexistente'}
const probar=(nombres,extra)=>chequear(guion(nombres),{...opciones,...extra})
const comando=dir=>({[carpetaImagenes]:dir})
const pixel=(canvas,x,y)=>[...canvas.getContext('2d').getImageData(x,y,1,1).data].slice(0,3)

test('el comando resuelve nombres con espacios y extensiones mixtas solo si se piden',async t=>{
  const dir=carpeta(t)
  for(const [nombre,tipo] of [['IMG_1234.JPG','jpeg'],['otra foto.jPeG','jpeg'],['a.PnG','png'],['b.WEBP','webp']])
    writeFileSync(join(dir,nombre),muestra(tipo))
  for(const nombre of ['sin usar.png','sin usar.jpg']) writeFileSync(join(dir,nombre),'')
  const [l]=await probar(['IMG_1234','otra foto','a','b'],comando(dir))
  assert.deepEqual(Object.keys(l.imagenes),['IMG_1234','otra foto','a','b'])
})

test('errores juntos por escena, con nombres y acción en inglés',async t=>{
  const dir=carpeta(t)
  const nombres=['nada','celular','doble','vector','vacia','png','jpeg','webp','directorio']
  for(const n of ['celular.HEIC','doble.jpg','doble.PNG','vacia.png']) writeFileSync(join(dir,n),'')
  mkdirSync(join(dir,'directorio.png'))
  writeFileSync(join(dir,'vector.png'),'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"/>')
  for(const tipo of ['png','jpeg','webp']) {
    const b=muestra(tipo)
    writeFileSync(join(dir,tipo+'.png'),b.subarray(0,b.length/2))
  }
  await assert.rejects(probar(nombres,comando(dir)),({errores})=>{
    assert.deepEqual(errores.map(e=>e.codigo),['IMAGEN_FALTA','IMAGEN_FALTA','IMAGEN_REPETIDA',
      ...Array(6).fill('IMAGEN_ILEGIBLE')])
    errores.forEach(({escena,imagen,ingles},i)=>{
      assert.equal(escena,'e'+i)
      assert.equal(imagen,nombres[i])
      assert.ok(ingles.includes('Scene '+escena) && ingles.includes('Image '+imagen))
      assert.match(ingles,/Add|Keep|Export/)
    })
    assert.match(errores[1].ingles,/Convert celular.HEIC to JPEG, PNG or WebP/)
    assert.match(errores[2].ingles,/doble.PNG, doble.jpg/)
    return true
  })
})

test('la API valida la copia de imagenes y reconoce el contenido sin extensión',async t=>{
  for(const [imagenes,codigo] of [[{x:()=>{}},'ENTRADA_NO_COPIABLE'],[{x:4},'TIPO_INVALIDO'],
    [{x:''},'LIMITE_INVALIDO'],[[],'TIPO_INVALIDO'],[{},'IMAGEN_FALTA']])
    await assert.rejects(probar(['x'],{imagenes}),{codigo})
  const dir=carpeta(t), a=join(dir,'a'), b=join(dir,'b')
  const bytes=muestra()
  writeFileSync(a,bytes)
  writeFileSync(b,muestra('webp','#000000'))
  const imagenes={a,b,ignorada:dir}
  const nombres=['a','b','a'], vistos=[]
  const modulos={foto:{...foto,dibujar(ctx,f,d,o) {
    vistos.push([f,o.imagen])
    foto.dibujar(ctx,f,d,o)
  }}}
  const pendiente=probar(nombres,{imagenes,modulos,alAvanzar:()=>writeFileSync(a,'')})
  imagenes.b=a
  const [l]=await pendiente
  assert.deepEqual(vistos.map(([f])=>f),[0,1,2,3,4,5])
  assert.equal(vistos[0][1],vistos[1][1])
  assert.notEqual(vistos[0][1],vistos[2][1])
  assert.deepEqual(JSON.parse(JSON.stringify(l)).imagenes.a,{
    ancho:96,alto:64,sha256:createHash('sha256').update(bytes).digest('hex')})
  assert.equal(Object.keys(l.imagenes).length,2)
  const d=dibujante(l,{foto})
  for(const [i,rojo] of [255,0,255].entries()) {
    await d.preparar(l.escenas[i])
    assert.equal(pixel(d.dibujar(i*2),12,12)[0],rojo)
  }
  writeFileSync(a,bytes)
  const [igual]=await probar(nombres,{imagenes:{a,b}})
  assert.equal(igual.huella,l.huella)
  writeFileSync(a,muestra('png','#ffffff'))
  const [otra]=await probar(nombres,{imagenes:{a,b}})
  assert.notEqual(otra.huella,l.huella)
})

test('sin pedidos no cambia la línea ni se abre la carpeta',async t=>{
  const datos=guion(['x'])
  Object.assign(datos.escenas[0],{anim:'minimo',parametros:{texto:'Hola',sale:'fin'}})
  const config={palabras:{},modulos:{minimo}}
  const ruta=join(carpeta(t),'imagenes')
  writeFileSync(ruta,'')
  const [antes]=await chequear(datos,config)
  assert.ok(!Object.hasOwn(antes,'imagenes'))
  assert.deepEqual(await chequear(datos,{...config,...comando(ruta),imagenes:{x:ruta}}),[antes])
})

function orientar(jpeg,n) {
  const app=Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000000000000000000','hex')
  app[28]=n
  return Buffer.concat([jpeg.subarray(0,2),app,jpeg.subarray(2)])
}

test('las ocho orientaciones EXIF cambian las medidas y las cuatro esquinas',async t=>{
  const dir=carpeta(t), b=muestra('jpeg')
  const esquinas=['RGBW','GRWB','WBGR','BWRG','RBGW','BRWG','WGBR','GWRB']
  const nombres=esquinas.map((_,i)=>'foto'+i)
  nombres.forEach((nombre,i)=>writeFileSync(join(dir,nombre+'.jpg'),orientar(b,i+1)))
  const [l]=await probar(nombres,comando(dir))
  const d=dibujante(l,{foto})
  for(const [i,nombre] of nombres.entries()) {
    const [w,h]=i<4?[96,64]:[64,96]
    const {ancho,alto}=l.imagenes[nombre]
    assert.deepEqual([ancho,alto],[w,h])
    await d.preparar(l.escenas[i])
    const c=d.dibujar(2*i)
    const colores=[[12,12],[w-12,12],[12,h-12],[w-12,h-12]].map(([x,y])=>{
      const canales=pixel(c,x,y).map(v=>v>127?1:0).join('')
      return {'100':'R','010':'G','001':'B','111':'W'}[canales]
    })
    assert.equal(colores.join(''),esquinas[i])
  }
})

test('el EOI de una miniatura no completa el JPEG y los datos posteriores se admiten',async t=>{
  const dir=carpeta(t), b=muestra('jpeg'), mini=Buffer.alloc(4)
  mini.writeUInt16BE(0xffe1)
  mini.writeUInt16BE(b.length+2,2)
  const completo=Buffer.concat([b.subarray(0,2),mini,b,b.subarray(2)])
  const ruta=join(dir,'foto.jpg')
  writeFileSync(ruta,completo.subarray(0,-2))
  await assert.rejects(probar(['foto'],comando(dir)),{codigo:'IMAGEN_ILEGIBLE'})
  writeFileSync(ruta,Buffer.concat([completo,Buffer.from('extra')]))
  await probar(['foto'],comando(dir))
})

test('dos chequeos intercalados restauran el prototipo entre escenas',async t=>{
  const dir=carpeta(t), ctx=createCanvas(1,1).getContext('2d')
  writeFileSync(join(dir,'a.png'),muestra())
  const {fillText,strokeText}=ctx
  const orden=[], pausas=[]
  const correr=id=>{
    const modulos={foto:{...foto,dibujar(ctx,f,d,o) {
      if (f%2===0) orden.push(id)
      if (f%2===1) pausas.push(new Promise(resolve=>setImmediate(()=>resolve([ctx.fillText,ctx.strokeText]))))
      foto.dibujar(ctx,f,d,o)
    }}}
    return probar(['a','a','a'],{...comando(dir),modulos})
  }
  await Promise.all([correr(1),correr(2)])
  assert.deepEqual([...orden].sort(),[1,1,1,2,2,2])
  for(const par of await Promise.all(pausas)) assert.deepEqual(par,[fillText,strokeText])
  // Sin E/S asíncrona, el orden entre ambos recorridos es determinista.
  orden.length=0
  const escenas=[0,1,2].map(inicio=>({inicio,fin:inicio+1}))
  const intercalar=id=>comparar({escenas,zona:{},imagenes:{}},{
    preparar(){ assert.equal(ctx.fillText,fillText) },
    dibujar(){ orden.push(id) }
  },[[],[],[]])
  await Promise.all([intercalar(1),intercalar(2)])
  assert.deepEqual(orden,[1,2,1,2,1,2])
})
