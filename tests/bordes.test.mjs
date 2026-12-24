// Un borde duro que se mueve no se desdibuja al comprimir: letras grandes que entran.
import test from 'node:test'
import assert from 'node:assert/strict'
import { setPriority } from 'node:os'
import { renderizar } from '../src/index.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { TOLERANCIA } from '../src/firma.mjs'
import { FPS } from '../src/reloj.mjs'
import { carpeta } from './carpetas.mjs'
import { voz, wav } from './voces.mjs'

setPriority(10)

const ZONA={arriba:250,derecha:180,abajo:440,izquierda:60}

// Dos renglones de trazos blancos con contorno, como letras muy gruesas, que crecen de
// 0,7 a 1 en 0,2 s. Son figuras y no texto: el caso no cambia con la letra del motor.
const letras={nombre:'letras',version:1,ejemplo:{alto:120},
  esquema:{type:'object',additionalProperties:false,required:['alto'],properties:{alto:{type:'integer'}}},
  componer:{vertical:()=>[]},
  dibujar(ctx,f,_,{escena:e,linea}) {
    const {width:w,height:h}=ctx.canvas, {alto}=e.parametros, grueso=Math.round(alto*0.27)
    ctx.fillStyle='#16181D'
    ctx.fillRect(0,0,w,h)
    const t=Math.min(1,(f-e.inicio)/(0.2*linea.fps)), k=1-0.3*(1-t)**3
    ctx.translate(Math.round(w*0.44),Math.round(h*0.4))
    ctx.scale(k,k)
    ctx.beginPath()
    for (const y of [-alto*1.05,alto*0.05]) for (let i=0;i<5;i++) {
      const x=(i-2.5)*alto*0.78
      ctx.rect(x,y,grueso,alto)
      for (const n of [0,1,2]) ctx.rect(x,y+n*(alto-grueso*0.8)/2,alto*0.62,grueso*0.8)
    }
    ctx.lineJoin='round'
    ctx.lineWidth=2*Math.round(alto*0.075)
    ctx.strokeStyle='#0E0F13'
    ctx.stroke()
    ctx.fillStyle='#FFFFFF'
    ctx.fill()
    ctx.resetTransform()
  }}

// Si un cuadro pasa el límite de la imagen, renderizar falla con IMAGEN_DETALLE.
async function aprobar(t,fps,escena,modulos) {
  const dir=carpeta(t,'bordes'), frase='Seeds sleep until spring.'
  wav(dir+'/a.wav',voz(frase).audio)
  const {salidas:[{informe}]}=await renderizar({version:1,fps,idioma:'en',total:0,
    salidas:[{id:'vertical',formato:'vertical',zonas:[{nombre:'z',...ZONA}]}],
    escenas:[{id:'e',voz:[{toma:'a',frase}],...escena}]},{voces:{a:dir+'/a.wav'},trabajo:dir+'/salida',modulos})
  assert.equal(informe.imagen.length,3)
  informe.imagen.forEach((v,k)=>assert.ok(v>0 && v<=TOLERANCIA[k],'canal '+k+': '+v))
}

for (const fps of FPS) for (const alto of [100,170]) test('trazos de '+alto+' px que entran a '+fps+' fps',t=>
  aprobar(t,fps,{anim:'letras',parametros:{alto}},{...MODULOS,letras}))

// Un proyecto real: la voz va sin tiempos de palabra y los calcula el motor.
test('una tarjeta corta a 24 fps con los tiempos que calcula el motor',t=>
  aprobar(t,24,{anim:'tarjeta',parametros:{rotulo:'—',texto:'Seeds sleep'},subtitulos:{palabras:3}}))
