import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { privacidad, tamano, licencias, mensaje, recurso, cambiosEnTests } from '../scripts/reglas.mjs'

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
test('cambios en tests explicados',()=>{
  const toca=['src/a.mjs','tests/oro/a.png']
  cambiosEnTests(['src/a.mjs','docs/tests/a'],'')
  for(const titulo of ['Test changes','Cambios en tests'])
    cambiosEnTests(toca,'## What changes\r\nx\r\n## '+titulo+'\r\n\r\nAdded one case.\r\n## How\r\n')
  for(const cuerpo of ['','## What changes\nx','## Test changes\n','## Test changes\n\n## How\nx',
    '## Test changes\n<!-- why -->\n','## Test changes\nTBD\n','<!--\n## Test changes\nx\n-->'])
    assert.throws(()=>cambiosEnTests(toca,cuerpo),/Test changes/)
  // La plantilla sin completar no alcanza.
  assert.throws(()=>cambiosEnTests(toca,readFileSync('.github/pull_request_template.md','utf8')),/Test changes/)
})
test('cambios en tests sin contenido real',()=>{
  const toca=['tests/a.mjs'], titulo='## Test changes\n'
  for(const relleno of ['### Added','### Added\n\n### Removed\n','- N/A','* n/a.','- **None**','- [ ]','- [x]','1. TBD','-\n-','---',
    '<!--','<!--\nAdded one case.','### Added\n- [ ]\n- N/A'])
    assert.throws(()=>cambiosEnTests(toca,titulo+relleno),/Test changes/,relleno)
  assert.throws(()=>cambiosEnTests(toca,'<!--\n'+titulo+'Added one case.'),/Test changes/)
  for(const texto of ['### Added\n- One case.','- [x] Added one case','- N/A for the references; added one case.',
    'Added one case.\n<!--','`tests/a.mjs`'])
    cambiosEnTests(toca,titulo+texto)
  cambiosEnTests(toca,'Mentions `<!--` here.\n'+titulo+'Added one case.')
})
