import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { hash, NASA, privacidad, privacidadArchivo, tamano, licencias, mensaje, recurso, cambiosEnTests } from '../scripts/reglas.mjs'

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
test('la condición de NASA vale solo para el GIF del README',()=>{
  const item={...NASA,origen:'test',sha256:hash('a')}
  recurso(item,'a')
  assert.throws(()=>recurso({...item,ruta:'assets/diagramas/otro.gif'},'a'),/Recurso/)
  assert.throws(()=>recurso({...item,condiciones:undefined},'a'),/Recurso/)
  assert.throws(()=>recurso({...item,condiciones:'https://example.org/'},'a'),/Recurso/)
  assert.throws(()=>recurso({...item,spdx:'LicenseRef-otra'},'a'),/Recurso/)
  assert.throws(()=>recurso({...item,origen:' '},'a'),/Recurso/)
  assert.throws(()=>recurso(item,'b'),/Recurso/)
  // Las otras dos siguen valiendo en cualquier ruta y sin condiciones.
  for(const spdx of ['Apache-2.0','OFL-1.1'])
    recurso({ruta:'assets/diagramas/otro.gif',spdx,origen:'test',sha256:hash('a')},'a')
})
test('un archivo de más de 1 MB pasa por todas las reglas antes del commit',t=>{
  const raiz=mkdtempSync(join(tmpdir(),'control-'))
  t.after(()=>rmSync(raiz,{recursive:true,force:true}))
  const git=(...args)=>execFileSync('git',args,{cwd:raiz,windowsHide:true})
  const escribir=(ruta,datos)=>{ mkdirSync(dirname(join(raiz,ruta)),{recursive:true}); writeFileSync(join(raiz,ruta),datos) }
  git('init','-q')
  git('config','core.autocrlf','false')
  escribir('package-lock.json','{"packages":{}}')
  const ruta='assets/grande.svg', limpio='a b\n'.repeat(500000)
  const control=(datos,cambios)=>{
    escribir(ruta,datos)
    escribir('assets.json',JSON.stringify(cambios===null ? [] : [{ruta,origen:'test',spdx:'Apache-2.0',sha256:hash(datos),...cambios}]))
    git('add','.')
    return spawnSync(process.execPath,[resolve('scripts/control.mjs'),'staged'],{cwd:raiz,encoding:'utf8',windowsHide:true})
  }
  const bien=control(limpio)
  assert.equal(bien.status,0,bien.stderr)
  // La infracción va al final, después del primer megabyte.
  for(const [motivo,datos,cambios] of [
    [/Error: Privacidad en archivo/,limpio+'/'+'home/x'],
    [/Error: Tamaño o extensión en archivo/,limpio,null],
    [/Error: Recurso ausente o alterado en archivo/,limpio+'c',{sha256:hash(limpio)}],
    [/Error: Recurso ausente o alterado en archivo/,limpio,{spdx:NASA.spdx,condiciones:NASA.condiciones}]
  ]) {
    const mal=control(datos,cambios)
    assert.equal(mal.status,1)
    assert.match(mal.stderr,motivo)
  }
})
test('datos privados en un GIF',()=>{
  const mail='a'+'@'+'b.org', ruta='/'+'home/x', byte=(...n)=>Buffer.from(n)
  const trozos=(...textos)=>Buffer.concat([...textos.flatMap(t=>[byte(t.length),Buffer.from(t)]),byte(0)])
  const extension=(tipo,...textos)=>Buffer.concat([byte(0x21,tipo),trozos(...textos)])
  const comentario=(...textos)=>extension(0xfe,...textos), app=(...textos)=>extension(0xff,'NETSCAPE2.0',...textos)
  const cuadro=(...datos)=>Buffer.concat([byte(0x2c,0,0,0,0,1,0,1,0,0,2),trozos(...datos)])
  const cabeza=Buffer.concat([Buffer.from('GIF89a'),byte(1,0,1,0,0x80,0,0,0,0,0,255,255,255)])
  const gif=(...bloques)=>Buffer.concat([cabeza,...bloques,byte(0x3b)])
  const revisar=(datos,nombre='a.gif',item={ruta:nombre})=>privacidadArchivo(nombre,datos,item)
  revisar(gif(app('\x01\0\0'),comentario('hola'),cuadro('LQ'),cuadro('x '+mail+' x')))
  // El mismo mail pasa solo en los cuadros. Una ruta, en ningún lado.
  for(const malo of [
    gif(comentario(mail),cuadro('LQ')), gif(cuadro('LQ'),comentario(mail)), gif(comentario(mail.slice(0,3),mail.slice(3)),cuadro('LQ')),
    gif(app(mail),cuadro('LQ')), gif(extension(0x01,mail),cuadro('LQ')), gif(extension(0x77,mail),cuadro('LQ')),
    gif(comentario(ruta.slice(0,4),ruta.slice(4)),cuadro('LQ')), gif(cuadro('x '+ruta)), Buffer.from(mail)
  ]) assert.throws(()=>revisar(malo),/Privacidad/)
  const sano=gif(cuadro('LQ'))
  for(const roto of [Buffer.concat([sano,Buffer.from(mail)]),Buffer.concat([sano,byte(0)]),sano.subarray(0,-1),sano.subarray(0,-4),
    sano.subarray(0,8),gif(byte(0x99),cuadro('LQ'))])
    assert.throws(()=>revisar(roto),/GIF inválido/)
  // Se reconoce por lo que tiene adentro, no por el nombre.
  assert.throws(()=>revisar(gif(comentario(mail)),'a.png'),/Privacidad/)
  revisar(gif(cuadro(mail)),'a.dat')
  // Sin registrar, un GIF se lee entero con todas las reglas.
  assert.throws(()=>revisar(gif(cuadro(mail)),'a.dat',null),/Privacidad/)
  revisar(sano,'a.dat',null)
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
