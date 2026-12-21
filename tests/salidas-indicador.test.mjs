import test from 'node:test'
import assert from 'node:assert/strict'
import fs,{ existsSync,readFileSync,readdirSync,rmSync,writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { setPriority } from 'node:os'
import { leer } from '../src/leer.mjs'
import { componer } from '../src/componer.mjs'
import { EN_PRUEBA, solo, demo } from './comun.mjs'
import { aprobadas, carpeta } from './carpetas.mjs'

setPriority(10)

test('las dos salidas de un mismo guion',async t=>{
  const dir=carpeta(t,'indicador')
  await demo(dir)
  const indicador=dir+'/aprobado.json'
  const falla=async()=>{ throw Error('se cayó') }

  await t.test('si falla la última salida, el indicador y las corridas quedan byte a byte',async()=>{
    const antes=aprobadas(dir)
    await assert.rejects(demo(dir,leer(),(l,d)=>l.formato===EN_PRUEBA.at(-1) ? falla() : componer(l,d)),/se cayó/)
    assert.deepEqual(aprobadas(dir),antes)
  })

  await t.test('si falla el cambio del indicador, todo lo anterior queda byte a byte',async t=>{
    const antes=aprobadas(dir)
    const real=fs.renameSync
    let intentos=0
    const espia=t.mock.method(fs,'renameSync',(origen,destino)=>{
      if(!String(destino).endsWith('aprobado.json')) return real(origen,destino)
      intentos++
      throw Object.assign(Error('disco lleno'),{code:'ENOSPC'})
    })
    syncBuiltinESMExports()
    try { await assert.rejects(demo(dir),{code:'ENOSPC'}) }
    finally {
      espia.mock.restore()
      syncBuiltinESMExports()
    }
    // Un solo cambio para todo el lote: no hay nada que restaurar.
    assert.equal(intentos,1)
    assert.deepEqual(aprobadas(dir),antes)
    assert.deepEqual(readdirSync(dir).sort(),['aprobado.json',...EN_PRUEBA].sort())
  })

  await t.test('un indicador ilegible no borra ninguna corrida',async()=>{
    const corridas=()=>EN_PRUEBA.flatMap(f=>readdirSync(dir+'/'+f+'/corridas').map(id=>dir+'/'+f+'/corridas/'+id))
    const fallar=async()=>{
      for(const f of EN_PRUEBA) await assert.rejects(demo(dir,solo(f),falla),/se cayó/)
    }
    const valido=readFileSync(indicador)
    try {
      for(const ilegible of ['{"salidas":[','{}','{"salidas":[{"id":"horizontal"}]}',null]) {
        if(ilegible===null) rmSync(indicador)
        else writeFileSync(indicador,ilegible)
        const antes=corridas()
        await fallar()
        for(const c of antes) assert.ok(existsSync(c),ilegible+' borró '+c)
      }
    } finally { writeFileSync(indicador,valido) }
    // Control: con el indicador legible, lo que no nombra sí se borra. Quedan la
    // aprobada y la rechazada de esta corrida.
    assert.ok(corridas().length>2*EN_PRUEBA.length)
    const antes=aprobadas(dir)
    await fallar()
    assert.equal(corridas().length,2*EN_PRUEBA.length)
    assert.deepEqual(aprobadas(dir),antes)
  })

  await t.test('un indicador que no nombra una corrida real de la salida no borra ninguna suya',async()=>{
    const corridas=f=>readdirSync(dir+'/'+f+'/corridas').map(id=>dir+'/'+f+'/corridas/'+id)
    const valido=readFileSync(indicador), {salidas}=JSON.parse(valido)
    const nombrar=corrida=>()=>EN_PRUEBA.map(id=>({id,corrida}))
    const borradas=[]
    try {
      for(const [caso,malo] of [
        ['sin salidas',()=>[]],
        ['corrida vacía',nombrar('')],
        ['carpeta que no existe',nombrar('no-existe')],
        ['solo la otra salida',f=>salidas.filter(s=>s.id!==f)]
      ]) for(const f of EN_PRUEBA) {
        writeFileSync(indicador,JSON.stringify({salidas:malo(f)}))
        const antes=corridas(f)
        await assert.rejects(demo(dir,solo(f),falla),/se cayó/)
        for(const c of antes) if(!existsSync(c)) borradas.push(caso+': '+c)
      }
    } finally { writeFileSync(indicador,valido) }
    assert.deepEqual(borradas,[])
    // Control: con el indicador bueno, lo que no nombra sí se borra.
    for(const f of EN_PRUEBA) {
      await assert.rejects(demo(dir,solo(f),falla),/se cayó/)
      assert.equal(corridas(f).length,2)
    }
  })
})
