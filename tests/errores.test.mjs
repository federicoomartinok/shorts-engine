import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { catalogo } from '../src/errores.mjs'
import { chequear, renderizar } from '../src/index.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { minimo } from './minimo.mjs'
import { dosTomas } from './comun.mjs'

test('solo el catálogo crea errores salvo los pendientes de ejecución',()=>{
  const pendientes={demo:1,firma:8,guardia:1,proceso:5,trabajo:4,verificar:2,voz:4}
  const encontrados={}
  for (const f of readdirSync('src',{recursive:true})) {
    if (!f.endsWith('.mjs') || f==='errores.mjs') continue
    const usos=readFileSync('src/'+f,'utf8').match(/\b(?:[A-Z]\w*)?Error\s*\(|\bnew\s+(?:\w*Error|DOMException)\b/g)
    if (usos) encontrados[f.slice(0,-4)]=usos.length
  }
  assert.deepEqual(encontrados,pendientes)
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

const en=valor=>e=>e.veredicto={valor:'?',en:valor}
const bloque=(texto,inicio,fin)=>({texto,inicio,fin})
const bloques=[bloque('uno',0,24000),bloque('dos',48000,64000)]
const barra=e=>Object.assign(e,{anim:'minimo',parametros:{texto:'X',en:0.4,sale:0.2}})
for (const [codigo,cambiar] of [
  ['CAMPO_FALTA',e=>delete e.voz],
  ['CAMPO_DESCONOCIDO',e=>e.extra=1],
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
  ['GLIFO_FALTA',e=>e.parametros.texto='😀'],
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
  ['SOLAPE',(e,m,p,d,s)=>{s.zonas[0].derecha=1260; e.parametros.rotulo='W'.repeat(12)}],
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
    assert.ok(dato.mensaje && dato.ingles)
    assert.doesNotMatch(dato.ingles,/undefined|\{\w+\}/)
    return true
  })
})

for (const [codigo,cambiar] of [
  ['ID_DE_TEXTO',t=>t.id=''],
  ['TEXTO_CHICO',t=>t.size=1],
  ['TEXTO_NO_SE_VE',t=>t.renglones[0].texto='']
]) test('composición '+codigo,async()=>{
  await assert.rejects(probar((e,m,p,d,s,r)=>{
    const {tarjeta}=r
    r.tarjeta={...tarjeta,componer:{horizontal(...args) {
      const textos=tarjeta.componer.horizontal(...args)
      cambiar(textos[0])
      return textos
    }}}
  }),{codigo})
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
  }),{codigo})
})
