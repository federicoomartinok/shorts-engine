// Un archivo de prueba por formato, para que los dos corran a la vez.
import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync,existsSync,mkdirSync,mkdtempSync,rmSync } from 'node:fs'
import { setPriority } from 'node:os'
import { componer } from '../src/componer.mjs'
import { solo, demo, copia, vigente } from './comun.mjs'

setPriority(10)

const PRODUCIDOS=['salida.part.mp4','linea.json','firmas.bin','mezcla.wav']

export const publicado=formato=>test(formato+': solo se publica lo compuesto en esta corrida',async t=>{
  mkdirSync('build',{recursive:true})
  const raiz=mkdtempSync('build/viejo-')
  t.after(()=>rmSync(raiz,{recursive:true,force:true}))
  // Una corrida anterior, completa y válida, que quedó sin publicar. Con otro
  // texto y otros tiempos, para que sus firmas y su mezcla sean distintas.
  const antes=solo(formato)
  antes.escenas[0].parametros.texto='¿Cuántos lados?'
  antes.palabras.lado.at(-1).fin-=4800
  await demo(raiz,antes)
  const dir=copia(raiz+'/'+formato)
  copyFileSync(dir+'/salida.mp4',dir+'/salida.part.mp4')
  for (const nombre of PRODUCIDOS) copyFileSync(dir+'/'+nombre,dir+'/anterior-'+nombre)

  await t.test('un render que no escribe nada no publica el candidato anterior',async()=>{
    await assert.rejects(demo(raiz,solo(formato),async()=>{}),/no escribió el candidato/)
    assert.equal(existsSync(raiz+'/'+formato+'/salida.part.mp4'),false)
  })
  await t.test('un candidato de otra corrida no se publica aunque reaparezca',async()=>{
    await assert.rejects(demo(raiz,solo(formato),async(l,d)=>{
      for (const nombre of PRODUCIDOS) copyFileSync(dir+'/anterior-'+nombre,d+'/'+nombre)
    }),/otra corrida/)
  })
  // Cada pieza vieja, sola, junto al resto recién compuesto.
  for (const [nombre,motivo] of [
    ['salida.part.mp4',/candidato de otra corrida/],
    ['linea.json',/línea de otra corrida/],
    ['firmas.bin',/IMAGEN firmas de otra composición/],
    ['mezcla.wav',/AUDIO mezcla de otra composición/]
  ]) await t.test('no se publica si '+nombre+' es de otra corrida',async()=>{
    const aprobada=vigente(raiz+'/'+formato)
    await assert.rejects(demo(raiz,solo(formato),async(l,d)=>{
      await componer(l,d)
      copyFileSync(dir+'/anterior-'+nombre,d+'/'+nombre)
    }),motivo)
    assert.equal(vigente(raiz+'/'+formato),aprobada)
  })
})
