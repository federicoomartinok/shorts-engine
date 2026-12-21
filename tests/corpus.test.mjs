import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { revisarCorpus } from './corpus.mjs'

test('el corpus cumple lo esperado, salvo las fallas conocidas',async()=>{
  const {problemas,resumen}=await revisarCorpus(fileURLToPath(new URL('corpus',import.meta.url)))
  console.log(resumen)
  assert.deepEqual(problemas,[])
})

// Cada control del corpus, con un caso que lo tiene que hacer fallar.
test('el corpus señala lo que no coincide con la lista',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'tablero-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const invalido={codigo:'SOLAPE',escena:'a',campo:'x'}, valido={duracion:1,bloques:[]}
  const sale=(campo,codigo='SOLAPE')=>({error:{codigo,escena:'a',campo}})
  const anotada={motivo:'m',parte:'campo',campo:null,issue:'i'}
  const salida=hechos=>({salidas:[{...valido,...hechos}]})
  const casos={
    pasa:[invalido,sale('x')],
    conocida:[invalido,sale(null),anotada],
    rota:[invalido,sale(null)],
    arreglada:[invalido,sale('x'),anotada],
    'otra-parte':[invalido,sale(null,'OTRO'),anotada],
    'otro-codigo':[valido,sale(null,'OTRO'),{...anotada,parte:'error',codigo:'SOLAPE'}],
    'sin-codigo':[valido,sale(null),{...anotada,parte:'error'}],
    'sin-motivo':[invalido,sale(null),{...anotada,motivo:' '}],
    'sin-esperado':[undefined,sale('x')],
    'sin-resultado':[invalido,undefined],
    'esperado-vacio':[{},{salidas:[]}],
    'hecho-distinto':[valido,{salidas:[{duracion:1,bloques:[]},{duracion:2,bloques:[]}]}],
    'otro-campo':[invalido,sale('y'),anotada],
    'campo-sin-anotar':[invalido,sale(null),{...anotada,campo:undefined}],
    'veredicto-sin-declarar':[valido,salida({veredictos:[{escena:'a',valor:'CIERTO',segundo:0}],imagenes:[null]})],
    'imagen-sin-declarar':[valido,salida({veredictos:[],imagenes:[null,'pulpo']})],
    'sin-hechos-de-mas':[valido,salida({veredictos:[],imagenes:[null]})]
  }
  const fallas=[{caso:'sin-carpeta',...anotada}]
  for(const [caso,[esperado,,falla]] of Object.entries(casos)) {
    mkdirSync(join(dir,caso))
    if(esperado) writeFileSync(join(dir,caso,'esperado.json'),JSON.stringify(esperado))
    if(falla) fallas.push({caso,...falla})
  }
  writeFileSync(join(dir,'fallas.json'),JSON.stringify(fallas))
  const {problemas}=await revisarCorpus(dir,async carpeta=>casos[carpeta.slice(dir.length+1)][1])
  const señalados=Object.keys(casos).concat('sin-carpeta').filter(c=>problemas.some(p=>p.startsWith(c+':')))
  assert.deepEqual(señalados,['rota','arreglada','otra-parte','otro-codigo','sin-codigo','sin-motivo',
    'sin-esperado','sin-resultado','esperado-vacio','hecho-distinto',
    'otro-campo','campo-sin-anotar','veredicto-sin-declarar','imagen-sin-declarar','sin-carpeta'])
})

// El lector de hechos, con el motor de verdad: las imágenes cambiadas de escena.
test('el corpus nota las imágenes en la escena equivocada',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'cambiadas-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const caso=join(dir,'cambiadas')
  cpSync(new URL('corpus/imagenes-por-escena',import.meta.url),caso,{recursive:true})
  const esperado=JSON.parse(readFileSync(join(caso,'esperado.json'),'utf8'))
  writeFileSync(join(caso,'esperado.json'),JSON.stringify({...esperado,imagenes:esperado.imagenes.toReversed()}))
  writeFileSync(join(dir,'fallas.json'),'[]')
  const {problemas}=await revisarCorpus(dir)
  assert.match(problemas.join(),/^cambiadas: no cumple imagenes;/)
})
