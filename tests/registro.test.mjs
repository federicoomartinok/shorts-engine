// Los cuadros y las muestras esperados están escritos a mano.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync,mkdtempSync,readFileSync,rmSync } from 'node:fs'
import { setPriority } from 'node:os'
import { hash } from '../scripts/reglas.mjs'
import { validar } from '../src/leer.mjs'
import { compilar } from '../src/compilar.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { trabajo } from '../src/trabajo.mjs'
import { componer } from '../src/componer.mjs'
import { proceso } from '../src/proceso.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { registrar, revisarParametros } from '../src/registro.mjs'
import { tarjeta } from '../src/tarjeta.mjs'
import { EN_PRUEBA, salidaDe, solo, dosTomas, vigente } from './comun.mjs'
import { minimo } from './minimo.mjs'

setPriority(10)

const REGISTRO = registrar({minimo})

// Las dos escenas de M2a con el módulo mínimo: 0 a 40 y 40 a 70 cuadros.
function guion(primera={en:'@b:dos+0.1'},segunda={en:0.3},texto='Barra') {
  const d=dosTomas()
  d.escenas=d.escenas.map((e,i)=>
    ({...e,anim:'minimo',parametros:{texto,...[primera,segunda][i]}}))
  return d
}
const revisar=({fuente,huella,palabras,...datos},modulos=REGISTRO)=>validar(datos,palabras,modulos)
const linea=(d,formato='horizontal',modulos=REGISTRO)=>
  compilar(d,{salida:salidaDe(formato,d),modulos})
const conSegunda=parametros=>guion(undefined,parametros)

// Zonas fijadas a mano. El texto va centrado en la zona segura de cada formato
// (960,540 y 510,820) y la barra, 60 px más abajo, mide 600 de ancho.
const ZONAS={
  horizontal:{texto:[760,450,400,110],barra:[660,600,600,40],final:[1250,620]},
  vertical:{texto:[310,730,400,110],barra:[210,880,600,40],final:[800,900]}
}
const claros=(datos,desde=0)=>{
  let n=0
  for (let i=desde;i<datos.length;i+=4) if (datos[i]>200) n++
  return n
}
// Qué hay en los píxeles de un cuadro: texto, barra y barra completa.
async function vista(d,formato,f) {
  const ctx=dibujante(await linea(d,formato),REGISTRO).dibujar(f).getContext('2d')
  const zona=ZONAS[formato], leer=r=>ctx.getImageData(...r).data
  return {
    texto:claros(leer(zona.texto))>500,
    barra:claros(leer(zona.barra))>0,
    completa:claros(leer([...zona.final,1,1]))===1
  }
}
const nada={texto:false,barra:false,completa:false}
const soloTexto={texto:true,barra:false,completa:false}

test('cada módulo registrado trae un ejemplo válido',()=>{
  for (const modulo of [...Object.values(MODULOS),minimo]) {
    assert.deepEqual(revisarParametros('ejemplo',modulo,modulo.ejemplo),[])
    assert.notDeepEqual(revisarParametros('ejemplo',modulo,{...modulo.ejemplo,sobra:1}),[])
  }
})

for (const formato of EN_PRUEBA) test(formato+': el texto entra en su cuadro',async ()=>{
  const d=guion()
  revisar(d)
  const l=await linea(d,formato)
  assert.equal(l.escenas[0].parametros.en,33)
  assert.equal(l.escenas[1].parametros.en,49)
  assert.deepEqual(l.escenas.map(e=>[e.version,e.parametros.texto,e.parametros.sale]),
    [[3,'Barra',40],[3,'Barra',70]])
  assert.deepEqual(await vista(d,formato,32),nada)
  assert.deepEqual(await vista(d,formato,33),soloTexto)
  assert.deepEqual(await vista(d,formato,48),nada)
  assert.deepEqual(await vista(d,formato,49),soloTexto)
})

for (const formato of EN_PRUEBA) test(formato+': sale y la acción de la barra',async ()=>{
  let d=conSegunda({en:0.3,sale:0.6})
  assert.equal((await linea(d,formato)).escenas[1].parametros.sale,58)
  assert.deepEqual(await vista(d,formato,57),soloTexto)
  assert.deepEqual(await vista(d,formato,58),nada)

  d=conSegunda({desde:0.2,hasta:0.4,sale:0.6})
  const {desde,hasta,sale}=(await linea(d,formato)).escenas[1].parametros
  assert.deepEqual([desde,hasta,sale],[46,52,58])
  assert.deepEqual(await vista(d,formato,45),nada)
  assert.deepEqual(await vista(d,formato,46),{texto:true,barra:true,completa:false})
  assert.deepEqual(await vista(d,formato,51),{texto:true,barra:true,completa:false})
  const entera={texto:true,barra:true,completa:true}
  assert.deepEqual(await vista(d,formato,52),entera)
  assert.deepEqual(await vista(d,formato,57),entera)
  assert.deepEqual(await vista(d,formato,58),nada)

  d=conSegunda({desde:0.2,hasta:0.6,sale:0.6})
  revisar(d)
  assert.equal((await vista(d,formato,45)).texto,false)
  assert.equal((await vista(d,formato,46)).barra,true)
  assert.equal((await vista(d,formato,57)).barra,true)
  assert.deepEqual(await vista(d,formato,58),nada)

  d=conSegunda({desde:0.2,hasta:0.4})
  assert.deepEqual(await vista(d,formato,69),entera)
  // En la disposición, hasta es la salida y no el hasta del parámetro.
  const escena=(await linea(d,formato)).escenas[1]
  const [texto]=minimo.componer[formato]({parametros:escena.parametros,escena},
    (await linea(d,formato)).zona)
  assert.deepEqual([texto.desde,texto.hasta],[46,70])
})

test('los tiempos fuera de la escena o desordenados no compilan',async ()=>{
  for (const [parametros,error] of [
    [{en:0.3,sale:0.2},/segunda parametros\/en cuadro 49 y parametros\/sale cuadro 46 TIEMPOS_DESORDENADOS/],
    [{hasta:0.6,sale:0.4},/parametros\/hasta cuadro 58 y parametros\/sale cuadro 52 TIEMPOS_DESORDENADOS/],
    [{en:'fin'},/segunda parametros\/en cuadro 70 EVENTO_FUERA_DE_ESCENA/],
    [{en:0.3,sale:0.3},/en cuadro 49 y parametros\/sale cuadro 49 TIEMPOS_DESORDENADOS/],
    // Muestras 78400 y 78880: en orden, pero en el mismo cuadro.
    [{en:0.3,sale:0.31},/en cuadro 49 y parametros\/sale cuadro 49 TIEMPOS_DESORDENADOS/],
    // Cuadros en orden no alcanzan: acá las muestras coinciden o van al revés.
    [{desde:0.4,hasta:0.4},/parametros\/desde cuadro 52 y parametros\/hasta cuadro 52 TIEMPOS_DESORDENADOS/],
    [{desde:0.4,sale:0.4},/parametros\/desde cuadro 52 y parametros\/sale cuadro 52 TIEMPOS_DESORDENADOS/],
    [{desde:'fin'},/parametros\/desde cuadro 70 EVENTO_FUERA_DE_ESCENA/],
    [{hasta:1.1},/parametros\/hasta cuadro 73 EVENTO_FUERA_DE_ESCENA/],
    [{sale:'fin-1.1'},/parametros\/sale cuadro 37 EVENTO_FUERA_DE_ESCENA/],
    [{en:'@nadie'},/segunda parametros\/en @nadie ANCLA_NO_ENCONTRADA/],
    [{en:"@'—'"},/segunda parametros\/en @'—' ANCLA_INVALIDA/]
  ]) await assert.rejects(()=>linea(conSegunda(parametros)),error,JSON.stringify(parametros))
})

test('el tipo ancla: segundos, palabra o fin, sin tocar el guion',async ()=>{
  const primera=async en=>(await linea(guion({en}))).escenas[0].parametros.en
  for (const [en,f] of [[0,0],[0.5,15],['@dos',30],['@b:dos+0.1',33],['@a:uno',0],['fin-0.5',25]])
    assert.equal(await primera(en),f,String(en))
  for (const en of [-0.1,'fin+1','fin-','dos','1',true,null,[1]])
    assert.throws(()=>revisar(guion({en})),/primera parametros\/en must be un ancla/,String(en))
  const d=guion({en:'@dos',sale:'fin'},{desde:0.2,hasta:'fin'})
  const antes=structuredClone(d)
  revisar(d)
  await linea(d)
  assert.deepEqual(d,antes)
})

test('veredicto.en usa el mismo tipo',async ()=>{
  const conVeredicto=en=>{
    const d=dosTomas()
    d.escenas[1].veredicto={valor:'?',en}
    return d
  }
  const cuadro=async en=>{
    const d=conVeredicto(en)
    revisar(d,MODULOS)
    return (await compilar(d)).eventos[0].cuadro
  }
  assert.equal(await cuadro(0.5),55)
  assert.equal(await cuadro('fin-0.5'),55)
  await assert.rejects(()=>cuadro('fin'),/segunda veredicto fin cuadro 70 EVENTO_FUERA_DE_ESCENA/)
  for (const en of [-1,'fin+1']) assert.throws(()=>revisar(conVeredicto(en),MODULOS),/veredicto\/en/)
})

test('los errores de parámetros dicen escena y ruta',async ()=>{
  for (const [cambiar,error] of [
    [p=>p.sobra=1,/segunda parametros\/sobra must NOT have additional properties/],
    [p=>p.rotulo='R',/segunda parametros\/rotulo must NOT have additional properties/],
    [p=>delete p.texto,/segunda parametros\/texto must have required property 'texto'/],
    [p=>p.texto=' ',/segunda parametros\/texto must match pattern/]
  ]) {
    const d=guion()
    cambiar(d.escenas[1].parametros)
    assert.throws(()=>revisar(d),error)
    await assert.rejects(()=>linea(d),error)
  }
  const d=dosTomas()
  d.escenas[1].parametros={rotulo:'R',texto:'T',sobra:1}
  assert.throws(()=>revisar(d,MODULOS),/segunda parametros\/sobra/)
  delete d.escenas[1].parametros
  assert.throws(()=>revisar(d,MODULOS),/required property 'parametros'/)
  // anim sale de los nombres del registro que se usa.
  assert.throws(()=>revisar(guion(),MODULOS),/anim must be equal to one of the allowed values/)
})

test('un módulo sin capas no admite veredicto ni subtítulos ni los inventa',async ()=>{
  for (const [campo,valor] of [['veredicto',{valor:'?',en:0.5}],['subtitulos',{palabras:1}]]) {
    const d=guion()
    d.escenas[0][campo]=valor
    const error=new RegExp('primera '+campo+' CAPA_SIN_DIBUJO')
    assert.throws(()=>revisar(d),error)
    await assert.rejects(()=>linea(d),error)
  }
  const [escena]=(await linea(guion())).escenas
  assert.deepEqual(escena.subtitulos,[])
  assert.deepEqual(escena.voz.map(v=>[v.toma,v.muestra,v.largo]),[['a',0,24000],['b',32000,32000]])
  // Con la tarjeta, la misma voz sí genera los automáticos.
  assert.deepEqual((await compilar(dosTomas())).escenas[0].subtitulos.map(s=>s.texto),['uno','dos'])
})

// Un módulo con parámetros anidados, para las rutas y las anclas dentro de listas.
const fila={type:'object',additionalProperties:false,properties:{
  texto:{type:'string'},en:{ancla:true},sale:{ancla:true}}}
const listas=registrar({listas:{...minimo,nombre:'listas',esquema:{type:'object',
  additionalProperties:false,required:['texto'],properties:{texto:{type:'string'},
    filas:{type:'array',items:fila},golpes:{type:'array',items:{ancla:true}}}}}}).listas

test('las anclas se convierten dentro de properties e items',async ()=>{
  const d=conSegunda({filas:[{texto:'x',en:0.3},{en:'@nadie'}]})
  d.escenas=[{...d.escenas[1],anim:'listas'}]
  const modulos={listas}
  const filas=d.escenas[0].parametros.filas
  await assert.rejects(()=>linea(d,'horizontal',modulos),
    /segunda parametros\/filas\/1\/en @nadie ANCLA_NO_ENCONTRADA/)
  filas[1].en='malo'
  assert.throws(()=>revisar(d,modulos),/segunda parametros\/filas\/1\/en must be un ancla/)
  filas[1]={en:0.3,sale:0.2}
  await assert.rejects(()=>linea(d,'horizontal',modulos),
    /parametros\/filas\/1\/en cuadro 9 y parametros\/filas\/1\/sale cuadro 6 TIEMPOS_DESORDENADOS/)
  filas[1]={en:0.3}
  d.escenas[0].parametros.golpes=['fin']
  await assert.rejects(()=>linea(d,'horizontal',modulos),
    /segunda parametros\/golpes\/0 cuadro 30 EVENTO_FUERA_DE_ESCENA/)
  d.escenas[0].parametros.golpes=[0.1,'fin-0.5']
  // Sola en el guion, la escena empieza en el cuadro 0.
  const p=(await compilar(d,{modulos})).escenas[0].parametros
  assert.deepEqual(p.filas,[{texto:'x',en:9,sale:30},{en:9,sale:30}])
  assert.deepEqual(p.golpes,[3,15])
})

test('un esquema abierto o con un ancla fuera de lugar no se registra',()=>{
  const probar=esquema=>()=>registrar({minimo:{...minimo,esquema}})
  const raiz=(properties,extra)=>({type:'object',additionalProperties:false,properties,...extra})
  const marca={ancla:true}
  probar(raiz({a:marca,b:{type:'array',items:raiz({c:marca})}}))()
  // Un campo que se llama ancla, o un dato con esa clave, no es una marca.
  probar(raiz({ancla:{type:'string'},d:{type:'object',default:{ancla:1}}}))()
  for (const esquema of [
    {type:'object',properties:{}},
    {type:'object',properties:{},additionalProperties:true}
  ]) assert.throws(probar(esquema),/ESQUEMA_ABIERTO/)
  for (const esquema of [
    raiz({a:{anyOf:[marca,{type:'string'}]}}),
    raiz({a:{oneOf:[marca]}}),
    raiz({a:{allOf:[marca]}}),
    raiz({a:{not:marca}}),
    raiz({a:{type:'array',prefixItems:[marca]}}),
    raiz({a:{type:'object',additionalProperties:marca}}),
    raiz({a:{$ref:'#/$defs/t'}},{$defs:{t:marca}}),
    raiz({a:marca,b:{$ref:'#/properties/a'}}),
    raiz({},{ancla:true})
  ]) assert.throws(probar(esquema),/ANCLA_FUERA_DE_LUGAR/,JSON.stringify(esquema))
  assert.throws(()=>registrar({otro:minimo}),/NOMBRE_DISTINTO/)
  // Tampoco sirve saltearse registrar.
  const suelto={minimo:{...minimo,esquema:raiz({texto:{anyOf:[marca]}})}}
  assert.throws(()=>revisar(guion(),suelto),/ANCLA_FUERA_DE_LUGAR/)
})

for (const formato of EN_PRUEBA) test(formato+': texto y en cambian los cuadros',async ()=>{
  const cuadro=async (d,f)=>hash(dibujante(await linea(d,formato),REGISTRO).dibujar(f).data())
  assert.notEqual(await cuadro(guion(),33),await cuadro(guion(undefined,undefined,'Otra'),33))
  assert.notEqual(await cuadro(guion(),33),await cuadro(guion({en:'@b:dos+0.2'}),33))
})

// Dos módulos distintos del mismo nombre que uno del motor: si algún paso usara
// el registro por defecto, no saldría el que se pasó.
const comoTarjeta={...minimo,nombre:'tarjeta',version:7}
const bajado=(...a)=>minimo.componer.horizontal(...a)
  .map(t=>({...t,renglones:t.renglones.map(r=>({...r,y:r.y+200}))}))
const corrido={...comoTarjeta,version:8,componer:{horizontal:bajado,vertical:bajado}}
function conNombre(d) {
  d.escenas=d.escenas.map(e=>({...e,anim:'tarjeta'}))
  return d
}
// Los píxeles claros de la zona de la barra, en un cuadro decodificado del MP4.
async function barra(mp4,formato,f) {
  const [x,y,w,h]=ZONAS[formato].barra
  const {datos}=await proceso('cuadro',['-i',mp4,'-vf',"select='eq(n,"+f+")',crop="+
    w+':'+h+':'+x+':'+y,'-frames:v','1','-f','rawvideo','-pix_fmt','rgba','-'])
  assert.equal(datos.length,w*h*4)
  return claros(datos)
}

for (const formato of EN_PRUEBA) test(formato+': el video sale del registro que se pasó',async t=>{
  mkdirSync('build',{recursive:true})
  const raiz=mkdtempSync('build/registro-')
  t.after(()=>rmSync(raiz,{recursive:true,force:true}))
  const barras=[]
  for (const modulo of [comoTarjeta,corrido]) {
    const modulos=registrar({tarjeta:modulo})
    const d=conNombre(guion(undefined,{desde:0.2,hasta:0.4,sale:0.6}))
    const [informe]=await trabajo(raiz,solo(formato,d),componer,{modulos})
    assert.equal(informe.cuadros,70)
    assert.deepEqual(informe.desvios,[])
    const carpeta=vigente(raiz+'/'+formato)
    const l=JSON.parse(readFileSync(carpeta+'/linea.json'))
    assert.deepEqual(l.escenas.map(e=>e.version),[modulo.version,modulo.version])
    barras.push(await barra(carpeta+'/salida.mp4',formato,57))
  }
  // La barra completa mide 600×40; corrida 200 px, deja la zona vacía.
  assert.ok(barras[0]>23000,String(barras[0]))
  assert.equal(barras[1],0)
})

test('el glifo se revisa en los textos anidados de los parámetros',()=>{
  const d=conSegunda({filas:[{texto:'x'},{texto:'\u2800'}]})
  d.escenas=[{...d.escenas[1],anim:'listas'}]
  assert.throws(()=>revisar(d,{listas}),/segunda parametros\/filas\/1\/texto GLIFO_FALTA/)
  d.escenas[0].parametros.filas[1].texto='y'
  revisar(d,{listas})
})
