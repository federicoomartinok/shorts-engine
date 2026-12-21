// Los cuadros que recibe FFmpeg son los que se dibujaron, antes de comprimirlos.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync,mkdtempSync,readFileSync,rmSync } from 'node:fs'
import { setPriority } from 'node:os'
import { crc32 } from 'node:zlib'
import { chequear } from '../src/index.mjs'
import { componer,comprobarEntrada } from '../src/componer.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { minimo } from './minimo.mjs'
import { salidaDe } from './comun.mjs'

setPriority(10)

const distinta=cuadro=>e=>e.codigo==='ENTRADA_DISTINTA' && e.errores[0].cuadro===cuadro
test('un cuadro cambiado, repetido, de más o de menos no pasa',()=>{
  const crc=[1,2,2,0xffffffff]
  const texto=l=>'#hash: CRC32\n#codec_id 0: rawvideo\n'+
    l.map((h,f)=>'0, '+f+', '+f+', 1, 8294400, '+h.toString(16).padStart(8,'0')+'\n').join('')
  const falla=(l,cuadro)=>assert.throws(()=>comprobarEntrada(texto(l),crc,30),distinta(cuadro))
  comprobarEntrada(texto(crc),crc,30)
  falla([1,2,0xffffffff,2],2)
  falla([1,1,2,0xffffffff],1)
  falla([1,2,2],3)
  falla([...crc,1],4)
  falla([],0)
})

test('FFmpeg anota los cuadros dibujados y se nota uno que cambia en el camino',async t=>{
  mkdirSync('build',{recursive:true})
  const dir=mkdtempSync('build/entrada-')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const modulos={minimo}
  const [l]=await chequear({version:1,fps:30,total:0,salidas:[salidaDe('horizontal')],escenas:[
    {id:'e',anim:'minimo',voz:[],ventana:16000,parametros:minimo.ejemplo}]},{modulos,palabras:{}})
  await componer(l,dir,{modulos})
  const d=dibujante(l,modulos), dibujados=Array.from({length:l.cuadros},(_,f)=>crc32(d.dibujar(f).data()))
  comprobarEntrada(readFileSync(dir+'/entrada.txt','utf8'),dibujados,30)

  // El búfer que se envía es la memoria del lienzo: pintar enseguida cambia lo
  // que falta enviar del cuadro 5.
  const tarde={...minimo,dibujar(ctx,f,...resto) {
    minimo.dibujar(ctx,f,...resto)
    if(f===5) queueMicrotask(()=>ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height))
  }}
  await assert.rejects(componer(l,dir,{modulos:{minimo:tarde}}),distinta(5))
})
