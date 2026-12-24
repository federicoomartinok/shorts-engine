import test from 'node:test'
import assert from 'node:assert/strict'
import { chequear } from '../src/index.mjs'
import { recursos } from '../src/texto.mjs'
import { tarjeta } from '../src/tarjeta.mjs'
import { bandas } from '../src/voz.mjs'
import { dosTomas } from './comun.mjs'

function proyecto() {
  const {fuente,huella,palabras,...datos}=dosTomas()
  return {datos,palabras}
}

test('el título horizontal comparte la tarjeta con todas las capas',async()=>{
  const {datos,palabras}=proyecto()
  const e=datos.escenas[0]
  datos.total=1
  e.veredicto={valor:'CIERTO',en:0}
  e.subtitulos={palabras:2,renglones:2}
  const palabra='W'.repeat(14)
  e.voz[0].pausa=0
  for(const v of e.voz) {
    palabras[v.toma][0].palabra=palabra
    v.frase=palabra
  }
  for(const texto of ['¿Siempre es felicidad?','Una charla con mamá']) {
    e.parametros.texto=texto
    await chequear(datos,{palabras})
  }
  datos.salidas=datos.salidas.filter(s=>s.formato==='horizontal')
  e.parametros.texto='Una casa azul '.repeat(8).slice(0,97)
  await chequear(datos,{palabras})
  e.parametros.texto='Una casa azul '.repeat(8).slice(0,99)
  await assert.rejects(chequear(datos,{palabras}),err=>
    err.errores.some(d=>d.salida==='horizontal' && d.entran===97))
})

test('un informe, un recorte por texto y salida',async()=>{
  const {datos,palabras}=proyecto()
  const largo='Una casa azul '.repeat(12).trim()
  datos.escenas.push({...datos.escenas[1],id:'tercera'})
  for (const e of datos.escenas) e.parametros={rotulo:'R',texto:largo}
  datos.escenas[1].parametros.rotulo=largo
  datos.escenas[2].parametros.texto='W'.repeat(60)
  const {errores}=await chequear(datos,{palabras}).then(()=>assert.fail(),e=>e)
  assert.equal(errores.length,8)
  for (const salida of datos.salidas) {
    const escenas=structuredClone(datos.escenas)
    const lista=errores.filter(d=>d.salida===salida.id)
    assert.deepEqual(lista.map(d=>d.escena),['primera','segunda','segunda','tercera'])
    for (const d of lista) {
      const p=escenas.find(e=>e.id===d.escena).parametros
      assert.match(d.campo,/^parametros\.(texto|rotulo)$/)
      const k=d.campo.split('.')[1]
      assert.equal(d.letras,p[k].length)
      assert.match(d.ingles,/about \d+ fit depending on the letters/)
      if (d.escena==='tercera') assert.match(d.ingles,/word is too long/)
      p[k]=p[k].slice(0,d.entran)
    }
    await chequear({...datos,escenas,salidas:[salida]},{palabras})
  }
})

test('subtítulos automáticos que no entran se cortan en menos palabras',async()=>{
  const {datos,palabras}=proyecto()
  const e=datos.escenas[0]
  palabras.a=Array.from({length:12},(_,i)=>({palabra:'ejemplo',inicio:i*2000,fin:(i+1)*2000}))
  e.voz[0].frase=Array(12).fill('ejemplo').join(' ')
  e.subtitulos={palabras:12,renglones:1}
  for (const l of await chequear(datos,{palabras})) {
    const grupos=l.escenas[0].subtitulos.map(b=>b.texto.split(' ')).filter(g=>g[0]==='ejemplo')
    assert.equal(grupos.flat().length,12)
    assert.ok(grupos.length>1 && grupos.length<12,l.formato+': '+grupos.length)
  }
  // Una entrada de varias palabras no se puede cortar.
  palabras.a=[{palabra:e.voz[0].frase,inicio:0,fin:24000}]
  await assert.rejects(chequear(datos,{palabras}),err=>{
    assert.deepEqual(err.errores.map(d=>d.codigo),['BLOQUE_NO_ENTRA','BLOQUE_NO_ENTRA'])
    return true
  })
})

test('solo un veredicto puntuable muestra el cero desde el comienzo',async()=>{
  const {datos,palabras}=proyecto()
  for (const valor of [null,'?','CIERTO']) {
    datos.total=Number(valor==='CIERTO')
    if (valor) datos.escenas[1].veredicto={valor,en:0}
    for (const linea of await chequear(datos,{palabras})) {
      const {formato,zona,fuente,fps,escenas:[escena]}=linea
      const textos=tarjeta.componer[formato]({escena,parametros:escena.parametros,linea,fps},zona,recursos(fuente))
      const marcador=textos.find(t=>t.id==='marcador-0')
      assert.equal(marcador?.renglones[0].texto,datos.total?'PUNTOS 0':undefined)
    }
  }
})

test('los desbordes al dibujar se agrupan sin atribuir campos al módulo',async()=>{
  const {datos,palabras}=proyecto()
  const modulos={tarjeta:{...tarjeta,dibujar(ctx,...args) {
    ctx.save()
    ctx.translate(0,4000)
    tarjeta.dibujar(ctx,...args)
    ctx.restore()
  }}}
  await assert.rejects(chequear(datos,{palabras,modulos}),err=>{
    assert.equal(err.errores.length,12)
    for (const d of err.errores) {
      assert.equal(d.codigo,'TEXTO_DESBORDA')
      assert.equal(d.campo,undefined)
      assert.equal(d.entran,undefined)
    }
    return true
  })
})

test('la compresión conserva las cifras y explica cómo reintentar',()=>{
  const b=bandas()
  b.medir([0,0])
  b.terminar()
  b.medir([1,0])
  assert.throws(()=>b.terminar(),{codigo:'AUDIO_BANDA',
    ingles:/^Video compression changed the sound\. Your recording is fine\. Use FFmpeg 9\.1\. If you already do, report this error \(audio band 0, [\d.]+ RMS, limit 0\.01\)\.$/})
})
