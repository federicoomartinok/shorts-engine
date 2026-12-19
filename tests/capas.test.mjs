import test from 'node:test'
import assert from 'node:assert/strict'
import { setPriority } from 'node:os'
import { horizontal, vertical } from '../src/capas.mjs'
import { compilar } from '../src/compilar.mjs'
import { leer } from '../src/leer.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { registrar } from '../src/registro.mjs'
import { escribir, filtrando } from '../src/texto.mjs'
import { EN_PRUEBA, salidaDe } from './comun.mjs'

setPriority(10)
const soloCapas = formato=>(p,zona,rec)=>{
  const {marcador,subtitulos,sello} = formato(p,zona,rec)
  return [...marcador(),...subtitulos(),...sello()]
}
const capas = {
  nombre:'capas',dibujaCapas:true,
  esquema:{type:'object',additionalProperties:false,properties:{}},
  componer:{horizontal:soloCapas(horizontal),vertical:soloCapas(vertical)},
  dibujar(ctx,f,textos,{escena}) {
    for (const t of textos) escribir(ctx,t,f,escena)
  }
}

for (const formato of EN_PRUEBA) test(formato+': capas sin tarjeta',async()=>{
  const datos = leer(), salida = salidaDe(formato,datos)
  datos.escenas[0].subtitulos = {palabras:3,enfasis:['cuadrado']}
  datos.escenas[0].veredicto = {valor:'?',en:4}
  const tarjeta = dibujante(await compilar(datos,{salida}))
  const guion = {...datos,escenas:datos.escenas.map(e=>({...e,anim:'capas',parametros:{}}))}
  const modulos = registrar({capas})
  const linea = await compilar(guion,{salida,modulos})
  const prueba = dibujante(linea,modulos)
  const [grupo,automaticos] = linea.escenas
  const [duda,punto] = linea.eventos.map(v=>v.cuadro)
  const comparar = (d,f)=>{
    const referencia = filtrando(id=>id!=='etiqueta' && id!=='texto',()=>tarjeta.dibujar(f))
    return referencia.data().equals(d.dibujar(f).data())
  }
  for (const f of [grupo.subtitulos[0].enfasis[0].inicio,duda-1,duda,
    automaticos.subtitulos[0].inicio,punto-1,punto])
    assert.ok(comparar(prueba,f),'cuadro '+f)

  const sinSello = dibujante(linea,{capas:{...capas,
    componer:{[formato]:(...args)=>capas.componer[formato](...args).filter(t=>t.id!=='sello')}}})
  assert.ok(comparar(sinSello,duda-1))
  assert.equal(comparar(sinSello,duda),false)
})
