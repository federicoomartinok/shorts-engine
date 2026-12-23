import test from 'node:test'
import assert from 'node:assert/strict'
import { setPriority } from 'node:os'
import { marco } from '../src/rotulos.mjs'
import { compilar } from '../src/compilar.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { registrar } from '../src/registro.mjs'
import { tarjeta } from '../src/tarjeta.mjs'
import { escribir } from '../src/texto.mjs'
import { estiloDe } from '../src/formatos.mjs'
import { leer, EN_PRUEBA, salidaDe } from './comun.mjs'

setPriority(10)
// Un módulo sin textos propios: marcador, subtítulos y sello.
const soloCapas = (p,zona,rec)=>marco(p,zona,rec).cerrar()
const capas = {
  nombre:'capas',dibujaCapas:true,
  esquema:{type:'object',additionalProperties:false,properties:{}},
  componer:{horizontal:soloCapas,vertical:soloCapas},
  dibujar(ctx,f,textos,{escena,linea}) {
    ctx.fillStyle = estiloDe(linea).colores.fondo
    ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height)
    for (const t of textos) escribir(ctx,t,f,escena)
  }
}

for (const formato of EN_PRUEBA) test(formato+': capas sin tarjeta',async()=>{
  const datos = leer(), salida = salidaDe(formato,datos)
  // En vertical la tarjeta centra todo junto: con un lugar pedido, las capas no se mueven.
  datos.estilo = {lugar:'centro'}
  datos.escenas[0].subtitulos = {palabras:3,enfasis:['cuadrado']}
  datos.escenas[0].veredicto = {valor:'?',en:4}
  // La misma tarjeta sin sus textos: quedan sus capas, donde ella las puso.
  const propios = new Set(['etiqueta','texto'])
  const referencia = dibujante(await compilar(datos,{salida}),{tarjeta:{...tarjeta,componer:{
    [formato]:(...args)=>tarjeta.componer[formato](...args).filter(t=>!propios.has(t.id))}}})
  const guion = {...datos,escenas:datos.escenas.map(e=>({...e,anim:'capas',parametros:{}}))}
  const modulos = registrar({capas})
  const linea = await compilar(guion,{salida,modulos})
  const prueba = dibujante(linea,modulos)
  const [grupo,automaticos] = linea.escenas
  const [duda,punto] = linea.eventos.map(v=>v.cuadro)
  const comparar = (d,f)=>referencia.dibujar(f).data().equals(d.dibujar(f).data())
  for (const f of [grupo.subtitulos[0].enfasis[0].inicio,duda-1,duda,
    automaticos.subtitulos[0].inicio,punto-1,punto])
    assert.ok(comparar(prueba,f),'cuadro '+f)

  const sinSello = dibujante(linea,{capas:{...capas,
    componer:{[formato]:(...args)=>capas.componer[formato](...args).filter(t=>t.id!=='sello')}}})
  assert.ok(comparar(sinSello,duda-1))
  assert.equal(comparar(sinSello,duda),false)
})
