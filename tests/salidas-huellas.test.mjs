import test from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { leer } from '../src/leer.mjs'
import { componer } from '../src/componer.mjs'
import { EN_PRUEBA, demo } from './comun.mjs'
import { aprobadas, carpeta } from './carpetas.mjs'

setPriority(10)

test('las dos salidas de un mismo guion',async t=>{
  await t.test('si un archivo ya verificado cambia antes del indicador, no se publica',async()=>{
    // Arma su propio estado aprobado para no depender de las pruebas anteriores.
    const dir=carpeta(t,'huellas')
    await demo(dir)
    const antes=aprobadas(dir)
    let primera
    await assert.rejects(demo(dir,leer(),async(l,d)=>{
      if(l.formato===EN_PRUEBA[0]) primera=d
      else appendFileSync(primera+'/salida.mp4','x')
      await componer(l,d)
    }),/horizontal salida\.mp4/)
    assert.deepEqual(aprobadas(dir),antes)
  })
})
