import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { chequear } from '../src/index.mjs'
import { foto, guion } from './foto.mjs'

function carpeta(t) {
  const dir=mkdtempSync(join(tmpdir(),'fotos-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}

test('64 millones de píxeles inclusive',async t=>{
  const dir=carpeta(t), ruta=join(dir,'grande.jpg')
  const opciones={palabras:{},imagenes:{grande:ruta},modulos:{foto}}
  const c=createCanvas(8000,8000)
  const b=c.encodeSync('jpeg')
  writeFileSync(ruta,b)
  const [l]=await chequear(guion(['grande']),opciones)
  assert.equal(l.imagenes.grande.ancho,8000)
  // Cambiar el ancho en SOF. El rechazo debe preceder a la decodificación.
  const i=b.indexOf(Buffer.from([255,192]))
  assert.ok(i>0)
  b.writeUInt16BE(8001,i+7)
  writeFileSync(ruta,b)
  await assert.rejects(chequear(guion(['grande']),opciones),e=>{
    assert.equal(e.codigo,'IMAGEN_GRANDE')
    assert.match(e.ingles,/Scene e0, Image grande .*8001 × 8000.*64 megapixels/)
    return true
  })
})

function pico(dir,n,retener=false,real=false) {
  const codigo=`
    import { setPriority } from 'node:os'
    import { join } from 'node:path'
    import { chequear } from './src/index.mjs'
    import { imagen } from './src/imagen.mjs'
    import { foto, guion } from './tests/foto.mjs'
    setPriority(10)
    const nombres=Array.from({length:${n}},(_,i)=>'foto'+i)
    const imagenes=Object.fromEntries(nombres.map(n=>[n,join(process.argv[1],n+'.jpg')]))
    const retenidas=new Set()
    const modulo={...foto,dibujar(ctx,f,d,o) {
      if (${retener}) retenidas.add(o.imagen)
      foto.dibujar(ctx,f,d,o)
    }}
    const datos=guion(nombres)
    if (${real}) for (const e of datos.escenas) {
      e.anim='imagen'
      e.parametros={imagen:e.parametros.archivo}
    }
    const [l]=await chequear(datos,{palabras:{},imagenes,modulos:{foto:modulo,imagen}})
    console.log(JSON.stringify({pico:process.resourceUsage().maxRSS/1024,
      distintas:new Set(Object.values(l.imagenes).map(i=>i.sha256)).size,retenidas:retenidas.size}))
  `
  const r=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',codigo,dir],
    {windowsHide:true,encoding:'utf8'}))
  assert.equal(r.distintas,n)
  assert.equal(r.retenidas,retener?n:0)
  return Math.round(r.pico)
}

test('el chequeo libera las fotos de 12 MP entre escenas',t=>{
  const dir=carpeta(t), c=createCanvas(4000,3000), ctx=c.getContext('2d')
  let bytes=0
  for(let i=0;i<40;i++) {
    ctx.fillStyle='rgb('+i*6+',40,100)'
    ctx.fillRect(0,0,4000,3000)
    const b=c.encodeSync('jpeg',95)
    if (i>=5) bytes+=b.length
    writeFileSync(join(dir,'foto'+i+'.jpg'),b)
  }
  const corto=pico(dir,5), largo=pico(dir,40), control=pico(dir,20,true)
  const extra=bytes/1024**2
  t.diagnostic('Fotos 12 MP, maxRSS MiB: 5='+corto+' 40='+largo+' 20 retenidas='+control+' archivos extra='+extra)
  assert.ok(largo-corto-extra<150)
  assert.ok(control-corto>=150)
  const cinco=pico(dir,5,false,true), cuarenta=pico(dir,40,false,true)
  t.diagnostic('imagen maxRSS MiB: 5='+cinco+' 40='+cuarenta)
  assert.ok(cuarenta-cinco-extra<150)
})
