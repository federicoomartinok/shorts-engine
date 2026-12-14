import test from 'node:test'
import assert from 'node:assert/strict'
import { privacidad, tamano, licencias, mensaje, recurso } from '../scripts/reglas.mjs'

test('datos privados',()=>{
  for (const dato of ['/'+'home/x', 'a'+'@'+'b.org', ['12345678','1234','1234','1234','123456789012'].join('-')])
    assert.throws(()=>privacidad(dato),/Privacidad/)
})
test('límites de archivo',()=>{
  assert.throws(()=>tamano('a',300001))
  assert.throws(()=>tamano('a.MP4',1,true))
})
test('licencia y recurso alterado',()=>{
  assert.throws(()=>licencias({packages:{x:{license:'X',integrity:'x'}}}))
  assert.throws(()=>recurso({origen:'test',spdx:'MIT',sha256:'x'},'a'))
  assert.throws(()=>recurso({origen:'test',spdx:'Apache-2.0',sha256:'x'},'a'))
})
test('firmas automáticas',()=>{
  const firma='Signed-off-by: dependabot[bot] <support'+'@github.com>'
  mensaje('Actualización\r\n\r\n'+firma+'\r\n',true)
  assert.throws(()=>mensaje(firma),/Privacidad/)
  for(const texto of [firma.replace('support','otro'),'x'+firma,firma+'x',firma+'\na'+'@b.org'])
    assert.throws(()=>mensaje(texto,true),/Privacidad/)
  for(const pie of ['Co-Authored-'+'By: bot','Generated '+'with bot'])
    assert.throws(()=>mensaje(pie),/Trailer/)
})
