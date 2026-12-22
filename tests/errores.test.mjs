import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { revisarParametros } from '../src/registro.mjs'
import { catalogo } from '../src/errores.mjs'
import { chequear, renderizar } from '../src/index.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { minimo } from './minimo.mjs'
import { dosTomas } from './comun.mjs'

test('solo el catálogo crea errores',()=>{
  const encontrados={}
  for (const f of readdirSync('src',{recursive:true})) {
    if (!f.endsWith('.mjs') || f==='errores.mjs') continue
    const usos=readFileSync('src/'+f,'utf8').match(/\b(?:[A-Z]\w*)?Error\s*\(|\bnew\s+(?:\w*Error|DOMException)\b/g)
    if (usos) encontrados[f.slice(0,-4)]=usos.length
  }
  assert.deepEqual(encontrados,{})
})

test('ERRORS.md enumera el catálogo una sola vez',()=>{
  const lista=readFileSync('ERRORS.md','utf8').match(/(?<=`)[A-Z][A-Z_]+(?=`)/g)
  assert.deepEqual(lista.sort(),Object.keys(catalogo).sort())
})

function probar(cambiar) {
  const {fuente,huella,palabras,...datos}=dosTomas()
  const modulos={...MODULOS,minimo}
  cambiar(...datos.escenas,palabras,datos,datos.salidas[0],modulos)
  return chequear(datos,{palabras,modulos})
}

test('errores juntos conservan orden, datos y texto',async()=>{
  await assert.rejects(probar((e,m)=>{delete m.ventana; m.subtitulos={palabras:1}}),e=>{
    assert.ok(e instanceof Error)
    assert.equal(e.codigo,'VENTANA_FALTA')
    assert.deepEqual(e.errores.map(x=>[x.codigo,x.escena,x.mensaje]),[
      ['VENTANA_FALTA','segunda','segunda VENTANA_FALTA'],
      ['SUBTITULOS_SIN_VOZ','segunda','segunda SUBTITULOS_SIN_VOZ']])
    assert.equal(e.message,'segunda VENTANA_FALTA\nsegunda SUBTITULOS_SIN_VOZ')
    assert.equal(e.ingles,'(2 errors) '+e.errores[0].ingles)
    return true
  })
  await assert.rejects(renderizar({}),{codigo:'TRABAJO_FALTA'})
})

const ingles={
  CAMPO_DESCONOCIDO:'Scene primera, Field escenas/0/color — This field is not supported. Remove it or correct its spelling.',
  ZONA_VACIA:'Output horizontal — The margins leave no room. Reduce them until there is space for the text.',
  GLIFO_FALTA:'Scene primera, Field parametros/texto — The font cannot display “😀”, “🌙”. Replace these characters.',
  FRASE_EQUIVOCADA:'Scene primera, Take a, Word 1 — Expected “uno” but found “two”. Match frase to the words in palabras.',
  VOZ_NO_ENTRA:'Scene primera — Speech lasts 1.333 s and the scene allows 0.667 s. Extend the scene or shorten the voice track.',
  TIEMPOS_DESORDENADOS:'Scene primera, Field parametros/en, Frame 12 (0.400 s) — The events are out of order. Move this event before parametros/sale at frame 6 (0.200 s).',
  EVENTO_FUERA_DE_ESCENA:'Scene primera, Field veredicto/en, Value 10, Frame 300 (10.000 s) — The event falls outside the scene. Keep it within frames 0 (0.000 s) through 39 (1.300 s) and allow at least one frame.',
  TOTAL_INCORRECTO:'Field total — The number of definite verdicts is 0 but total is 1. Set total to 0.',
  BLOQUES_NO_COINCIDEN:'Scene primera, Word 2 — Expected “dos” but found the end of the text. Match the caption to the spoken words.',
  SOLAPE:'Output horizontal, Scene primera, Field parametros.rotulo, Text ID etiqueta, Frame 0 (0.000 s) — It overlaps the score counter. 12 characters, about 9 fit depending on the letters. The first word is too long. Shorten the text.',
  TEXTO_DESBORDA:'Output horizontal, Scene primera, Field parametros.texto, Text ID texto, Frame 0 (0.000 s) — 60 characters, about 15 fit depending on the letters. The first word is too long. Shorten the text.',
  TEXTO_CHICO:'Output horizontal, Scene primera, Text ID etiqueta, Frame 0 (0.000 s) — The text is 1 px. Increase its size to at least 28 px.',
  TEXTO_NO_SE_VE:'Output horizontal, Scene primera, Text ID etiqueta, Frame 19 (0.633 s) — Only 0% of the text is visible. Increase contrast or move covering elements.',
  ESCALA_DESPAREJA:'Output horizontal, Scene primera, Text ID etiqueta, Frame 0 (0.000 s) — The text is distorted (scale 1.000 by 0.980). Use equal scales without reflection or skew.'
}

test('listas y alternativas de subtítulos',async()=>{
  await assert.rejects(probar((e,m,p,d)=>d.escenas=[]),{ingles:'Field escenas — The list is too short. Add at least 1 item.'})
  await assert.rejects(probar(e=>e.parametros={...e.parametros,color:'red'}),{
    ingles:'Scene primera, Field escenas/0/parametros/color — This field is not supported. Remove it or correct its spelling.'})
  await assert.rejects(probar(e=>e.ventana=63999),{
    ingles:'Scene primera — Speech lasts 1.33333 s and the scene allows 1.33331 s. Extend the scene or shorten the voice track.'})
  const consejo='Choose one caption format. Set either palabras or bloques in subtitulos.'
  await assert.rejects(probar(e=>e.subtitulos={}),e=>{
    assert.equal(e.ingles,'(3 errors) Scene primera, Field escenas/0/subtitulos/palabras — '+consejo)
    assert.deepEqual(e.errores.map(x=>x.ingles),['Scene primera, Field escenas/0/subtitulos/palabras — '+consejo,
      'Scene primera, Field escenas/0/subtitulos/bloques — '+consejo,'Scene primera, Field escenas/0/subtitulos — '+consejo])
    return true
  })
})

const en=valor=>e=>e.veredicto={valor:'?',en:valor}
const bloque=(texto,inicio,fin)=>({texto,inicio,fin})
const bloques=[bloque('uno',0,24000),bloque('dos',48000,64000)]
const barra=e=>Object.assign(e,{anim:'minimo',parametros:{texto:'X',en:0.4,sale:0.2}})
for (const [codigo,cambiar] of [
  ['CAMPO_FALTA',e=>delete e.voz],
  ['CAMPO_DESCONOCIDO',e=>e.color=1],
  ['TIPO_INVALIDO',e=>e.voz=false],
  ['VALOR_INVALIDO',e=>e.anim='missing'],
  ['PATRON_INVALIDO',e=>e.voz[0].toma='A'],
  ['LIMITE_INVALIDO',e=>e.ventana=-1],
  ['ESTRUCTURA_INVALIDA',e=>e.subtitulos={}],
  ['SALIDA_REPETIDA',(e,m,p,d,s)=>d.salidas.push(s)],
  ['ZONA_FALTA',(e,m,p,d,s)=>delete s.zonas],
  ['ZONA_VACIA',(e,m,p,d,s)=>s.zonas[0].arriba=2000],
  ['ESCENA_REPETIDA',(e,m)=>m.id=e.id],
  ['TIEMPOS_TOMA',(e,m,p)=>p.a[0].fin=0],
  ['GLIFO_FALTA',e=>e.parametros.texto='😀🌙😀'],
  ['VENTANA_CORTA',(e,m)=>m.ventana=800],
  ['PAUSA_CON_VENTANA',e=>{e.ventana=80000; e.voz[1].pausa=1}],
  ['RECORTE_SIN_VENTANA',e=>e.recortarVoz=true],
  ['TOMA_REPETIDA',e=>e.voz.push(e.voz[0])],
  ['TOMA_DESCONOCIDA',e=>e.voz[0].toma='c'],
  ['FRASE_EQUIVOCADA',e=>e.voz[0].frase='two'],
  ['VOZ_NO_ENTRA',e=>e.ventana=32000],
  ['CAPA_SIN_DIBUJO',e=>en(0)(barra(e))],
  ['TIEMPOS_DESORDENADOS',barra],
  ['ANCLA_INVALIDA',en('@!')],
  ['ANCLA_NO_ENCONTRADA',en('@three')],
  ['ANCLA_RECORTADA',e=>{en('@dos')(e); e.ventana=32000; e.recortarVoz=true}],
  ['EVENTO_FUERA_DE_ESCENA',en(10)],
  ['PALABRA_SIN_CUADRO',(e,m,p)=>p.a[0].fin=1],
  ['TOTAL_INCORRECTO',(e,m,p,d)=>d.total=1],
  ['ENFASIS_INVALIDO',e=>e.subtitulos={palabras:1,enfasis:['!']}],
  ['ENFASIS_NO_ENCONTRADO',e=>e.subtitulos={palabras:1,enfasis:['three']}],
  ['BLOQUES_NO_COINCIDEN',e=>e.subtitulos={bloques:[bloques[0]]}],
  ['BLOQUE_CRUZA_TOMAS',e=>e.subtitulos={bloques:[bloque('uno dos',0,64000)]}],
  ['TIEMPOS_BLOQUE',e=>e.subtitulos={bloques:[bloques[0],bloque('dos',1,64000)]}],
  ['ENFASIS_FUERA_DE_BLOQUE',e=>e.subtitulos={enfasis:['dos'],bloques:[bloques[0],bloque('dos',24000,32000)]}],
  ['ENFASIS_SIN_TIEMPO',(e,m,p)=>{
    p.a[0].palabra=e.voz[0].frase='uno tres'
    e.subtitulos={enfasis:['uno'],bloques:[bloque('uno',0,12000),bloque('tres',12000,24000),bloques[1]]}
  }],
  ['COMPOSICION_FALTA',(e,m,p,d,s,r)=>r.tarjeta={...r.tarjeta,componer:{}}],
  ['SOLAPE',(e,m,p,d,s)=>{d.total=1; m.veredicto={valor:'CIERTO',en:0}; s.zonas[0].derecha=1260; e.parametros.rotulo='W'.repeat(12)}],
  ['TEXTO_DESBORDA',e=>e.parametros.texto='W'.repeat(60)],
  ['BLOQUE_NO_ENTRA',(e,m,p)=>{
    p.a[0].palabra=e.voz[0].frase='extraordinario '.repeat(12).trim()
    e.subtitulos={palabras:20,renglones:1}
  }]
]) test('guion '+codigo,async()=>{
  await assert.rejects(probar(cambiar),e=>{
    assert.ok(e instanceof Error)
    const dato=e.errores.find(x=>x.codigo===codigo)
    assert.ok(dato,e.message)
    if (ingles[codigo]) assert.equal(dato.ingles,ingles[codigo])
    if (codigo==='CAMPO_DESCONOCIDO') assert.deepEqual([dato.escena,dato.campo],['primera','escenas/0/color'])
    assert.ok(dato.mensaje && dato.ingles)
    assert.doesNotMatch(dato.ingles,/undefined|\{\w+\}/)
    return true
  })
})

for (const [codigo,cambiar,esperado=ingles[codigo]] of [
  ['ID_DE_TEXTO',t=>t.id=''],
  ['BLOQUE_NO_ENTRA',t=>{t.maximo=1; t.renglones.push(t.renglones[0])},
    'Output horizontal, Scene primera, Text ID etiqueta, Frame 0 (0.000 s) — The text needs 2 lines and the limit is 1. Shorten it or allow more lines.'],
  ['TEXTO_CHICO',t=>t.size=1],
  ['TEXTO_NO_SE_VE',t=>t.renglones[0].texto='']
]) test('composición '+codigo,async()=>{
  await assert.rejects(probar((e,m,p,d,s,r)=>{
    const {tarjeta}=r
    r.tarjeta={...tarjeta,componer:{...tarjeta.componer,horizontal(...args) {
      const textos=tarjeta.componer.horizontal(...args)
      cambiar(textos[0])
      return textos
    }}}
  }),esperado?err=>{
    assert.equal(err.codigo,codigo)
    assert.equal(err.errores[0].ingles,esperado)
    if (['BLOQUE_NO_ENTRA','TEXTO_CHICO'].includes(codigo)) {
      assert.equal(err.ingles,'(2 errors) '+esperado)
      assert.deepEqual(err.errores.map(d=>[d.escena,d.codigo,d.campo]),
        [['primera',codigo,undefined],['segunda',codigo,undefined]])
    } else assert.equal(err.ingles,esperado)
    return true
  }:{codigo})
})

for (const [codigo,alterar] of [
  ['TEXTO_POR_OTRO_CAMINO',ctx=>ctx.fillText('X',100,100)],
  ['ESCALA_DESPAREJA',ctx=>ctx.scale(1,0.98)],
  ['CAJA_DISTINTA',ctx=>ctx.translate(3,0)],
  ['RESTORE_SIN_SAVE',ctx=>ctx.restore()],
  ['SAVE_SIN_RESTORE',ctx=>ctx.save()],
  ['TEXTO_NO_DIBUJADO',(ctx,d)=>d.shift()],
  ['TEXTO_SIN_DECLARAR',(ctx,d)=>d[0].renglones[0].texto='other']
]) test('dibujo '+codigo,async()=>{
  await assert.rejects(probar((e,m,p,d,s,r)=>{
    const {tarjeta}=r
    r.tarjeta={...tarjeta,dibujar(ctx,f,textos,config) {
      alterar(ctx,textos)
      tarjeta.dibujar(ctx,f,textos,config)
    }}
  }),codigo==='TEXTO_POR_OTRO_CAMINO'?e=>{
    assert.equal(e.errores[0].texto,'X')
    assert.match(e.message,/"X" cuadro 0 TEXTO_POR_OTRO_CAMINO/)
    return e.codigo===codigo
  }:ingles[codigo]?{codigo,ingles:ingles[codigo]}:{codigo})
})

for(const [keyword,type,x,esperado] of [
  ['minLength','string','a','at least 2 characters'],['maxLength','string','abc','at most 2 characters'],
  ['maxItems','array',[1,2,3],'at most 2 items'],['multipleOf','number',3,'a multiple of 2'],
  ['exclusiveMinimum','number',2,'more than 2'],['exclusiveMaximum','number',2,'less than 2'],
  ['minProperties','object',{},'at least 2 properties'],['maxProperties','object',{a:1,b:2,c:3},'at most 2 properties']
]) test('límite de módulo '+keyword,()=>{
  const esquema={type:'object',additionalProperties:false,properties:{x:{type,[keyword]:2}}}
  const [d]=revisarParametros('a',{...minimo,esquema},{x})
  assert.equal(d.codigo,'LIMITE_INVALIDO')
  assert.equal(d.ingles,'Scene a, Field parametros/x — The value is outside the allowed range. Use '+esperado+'.')
})
