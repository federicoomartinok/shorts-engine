import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { leer } from '../src/leer.mjs'
import { compilar } from '../src/compilar.mjs'
import { tarjeta } from '../src/tarjeta.mjs'

// maxRSS conserva el pico aunque el canvas ya haya soltado las lecturas.
// Cada duración arranca en un proceso nuevo para no heredar el máximo anterior.
function pico(n) {
  const codigo = `
    import { setPriority } from 'node:os'
    import { leer } from './src/leer.mjs'
    import { compilar } from './src/compilar.mjs'
    setPriority(10)
    const d=leer(), base=d.escenas[1]
    d.total=Number(process.argv[1])
    d.escenas=Array.from({length:d.total},(_,i)=>({...base,id:'e'+i}))
    await compilar(d,{salida:d.salidas.find(s=>s.formato==='horizontal')})
    console.log(process.resourceUsage().maxRSS/1024)
  `
  return Number(execFileSync(process.execPath,['--input-type=module','-e',codigo,String(n)],
    {windowsHide:true,encoding:'utf8'}))
}

test('el pico de memoria del chequeo no acumula las lecturas de todas las escenas',t=>{
  const corto=pico(2), largo=pico(10)
  t.diagnostic('Picos en MiB para 2 y 10 escenas: '+corto+' y '+largo)
  assert.ok(largo-corto<150,'Crecimiento del pico en MiB: '+(largo-corto))
})

for (const salida of leer().salidas) test(salida.id+': compilar rechaza si se tapa la segunda escena',async ()=>{
  const modulos={tarjeta:{...tarjeta,dibujar(ctx,f,d,opciones) {
    tarjeta.dibujar(ctx,f,d,opciones)
    if (opciones.escena.id==='respuesta') ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
  }}}
  await assert.rejects(compilar(leer(),{salida,modulos}),
    new RegExp('^Error: '+salida.id+' respuesta .* TEXTO_NO_SE_VE cambia el 0 %'))
})
