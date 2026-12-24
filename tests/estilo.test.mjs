// El bloque estilo, lo destacado de un título y cuánto queda cada subtítulo. Dibuja
// cuadros y no renderiza.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { mkdtempSync,readFileSync,rmSync,truncateSync,writeFileSync } from 'node:fs'
import { setPriority,tmpdir } from 'node:os'
import { join } from 'node:path'
import { chequear } from '../src/index.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { FPS } from '../src/reloj.mjs'
import { COLORES, contraste } from '../src/formatos.mjs'
import { colorCredito, tinta } from '../src/rotulos.mjs'
import { sostener } from '../src/subtitulos.mjs'
import { recursos } from '../src/texto.mjs'

setPriority(10)

const dir=mkdtempSync(join(tmpdir(),'estilo-'))
test.after(()=>rmSync(dir,{recursive:true,force:true}))
const imagenes={foto:join(dir,'foto.png')}
const gris=createCanvas(1080,1920)
gris.getContext('2d').fillStyle='#777777'
gris.getContext('2d').fillRect(0,0,1080,1920)
writeFileSync(imagenes.foto,gris.encodeSync('png'))

// Una escena en vertical, con las palabras dichas en [texto, inicio, fin].
async function revisar({anim='imagen',parametros,dichas,estilo,fps=30,modulos}={}) {
  const palabras=dichas ? {a:dichas.map(([palabra,inicio,fin])=>({palabra,inicio,fin}))} : {}
  const [linea]=await chequear({version:1,fps,total:0,...(estilo && {estilo}),
    salidas:[{id:'v',formato:'vertical',zonas:[{nombre:'z',arriba:288,derecha:192,abajo:480,izquierda:120}]}],
    escenas:[{id:'e',anim,parametros:{...(anim!=='tarjeta' && {imagen:'foto'}),...parametros},
      ...(dichas ? {voz:[{toma:'a',frase:dichas.map(p=>p[0]).join(' ')}]} : {voz:[],ventana:96000})}]},
  {palabras,imagenes,modulos})
  const [e]=linea.escenas, rec=recursos(linea.fuente)
  const textos=MODULOS[anim].componer.vertical({escena:e,parametros:e.parametros,fps,linea},linea.zona,rec)
  return {linea,e,de:id=>textos.find(t=>t.id===id),ancho:t=>{ const {a,b}=tinta(t,e,rec); return b-a }}
}
const titulo=(texto,mas)=>({parametros:{titulo:texto,...mas}})
// Cuántos píxeles de cada color hay en un cuadro.
async function contar({linea,e},f,...colores) {
  const d=dibujante(linea)
  await d.preparar(e)
  const datos=d.dibujar(f).data(), pedidos=colores.map(c=>parseInt(c.slice(1),16)), n=colores.map(()=>0)
  for (let i=0;i<datos.length;i+=4) {
    const k=pedidos.indexOf(datos[i]<<16 | datos[i+1]<<8 | datos[i+2])
    if (k>=0) n[k]++
  }
  await d.cerrar()
  return n
}

test('los colores del estilo son los que se ven, y cada uno va en su lugar',async()=>{
  const colores={texto:'#FFF1CB',contorno:'#102030',resaltado:'#FF8A3D',fondo:'#204028'}
  const caso={anim:'tarjeta',parametros:{texto:'Tres corazones'},dichas:[['Uno',0,48000],['dos',48000,96000]]}
  const propios=Object.values(colores), fabrica=['#FFFFFF','#0E0F13','#4CC9FF','#16181D']
  const con=await contar(await revisar({...caso,estilo:{colores}}),30,...propios,...fabrica)
  assert.ok(con.slice(0,4).every(n=>n>500),con.join())
  assert.deepEqual(con.slice(4),[0,0,0,0])
  // Lo que no se nombra queda como viene.
  const uno=await contar(await revisar({...caso,estilo:{colores:{resaltado:colores.resaltado}}}),30,...propios,...fabrica)
  assert.deepEqual(uno.map(n=>n>500),[false,false,true,false,true,true,false,true])
})

test('un color que no se lee o no se distingue no pasa, y el límite es justo',async()=>{
  const con=colores=>revisar({...titulo('Uno'),estilo:{colores}})
  // WCAG 2 sobre negro: #747474 da 4,49 y #757575 da 4,56, con un mínimo de 4,5.
  await con({contorno:'#000000',texto:'#757575'})
  for (const cual of ['texto','resaltado']) await assert.rejects(con({contorno:'#000000',[cual]:'#747474'}),({errores})=>{
    assert.deepEqual(errores.map(d=>[d.codigo,d.campo]),[['COLOR_SIN_CONTRASTE','estilo/colores/'+cual]])
    assert.match(errores[0].ingles,/contrast 4\.4, minimum 4\.5/)
    return true
  })
  await assert.rejects(con({resaltado:'#F0F0F0'}),{codigo:'COLOR_IGUAL'})
  await con({resaltado:'#FFD400'})
  await assert.rejects(con({resaltado:'azul'}),{codigo:'PATRON_INVALIDO'})
})

test('el crédito no baja del contraste mínimo con ningún color, y con los de fábrica no cambia',()=>{
  const {texto,contorno}=COLORES
  assert.equal(colorCredito({texto,contorno}),'#D6D6D7'.toLowerCase())
  for (const [texto,contorno] of [['#757575','#000000'],['#767676','#FFFFFF'],['#9A9A9A','#000000'],['#FFD400','#3A3A3A']]) {
    const color=colorCredito({texto,contorno}), llega=contraste(color,contorno)
    assert.ok(contraste(texto,contorno)>=4.5 && llega>=4.5,texto+': '+llega)
  }
  // Lo justo: el gris medio queda apagado y el que apenas llega va entero.
  assert.equal(colorCredito({texto:'#757575',contorno:'#000000'}),'#757575')
  assert.notEqual(colorCredito({texto:'#9A9A9A',contorno:'#000000'}),'#9A9A9A')
})

test('el tamaño cambia el título y los subtítulos, y el lugar no',async()=>{
  const caso={...titulo('Uno dos'),dichas:[['Uno',0,24000],['dos.',24000,72000],['Tres',96000,120000]]}
  for (const [tamano,parte] of [['chico',0.85],['normal',1],['grande',1.2]]) {
    const r=await revisar({...caso,estilo:{tamano}})
    for (const [id,medida] of [['titulo',104],['subtitulo-0',88]])
      assert.ok(Math.abs(r.de(id).size-medida*parte)<=2,tamano+' '+id+': '+r.de(id).size)
    assert.equal(r.linea.centroSubtitulos,Math.round(1920*0.62))
  }
})

test('el título entra con un golpe corto que no se pasa, o suave si el estilo lo pide',async()=>{
  for (const fps of FPS) {
    const {escalas}=(await revisar({...titulo('Uno'),fps})).de('titulo').golpe
    assert.ok(Math.abs(escalas[0]-0.7)<1e-9)
    escalas.forEach((k,i)=>assert.ok(k<=1 && (!i || k>=escalas[i-1]),fps+' fps, cuadro '+i))
    assert.equal(escalas.findIndex(k=>k===1),Math.ceil(0.2*fps))
    const suave=(await revisar({...titulo('Uno'),fps,estilo:{entrada:'suave'}})).de('titulo')
    assert.equal(suave.golpe,undefined)
    assert.ok(suave.dy[0]>0 && suave.dy.slice(Math.ceil(0.3*fps)).every(v=>v===0))
  }
})

test('destacado pinta esa parte del título, sin mirar mayúsculas, y falla si no está',async()=>{
  const resaltado='#4CC9FF', ver=async mas=>(await contar(await revisar(titulo('Tres corazones',mas)),20,resaltado))[0]
  assert.equal(await ver(),0)
  assert.ok(await ver({destacado:'CORAZONES'})>2000)
  for (const [anim,campo,parametros] of [['tarjeta','texto',{texto:'Tres corazones'}],['imagen','titulo',{titulo:'Tres corazones'}],
    ['cierre','pregunta',{pregunta:'Tres corazones'}]])
    // Una palabra a medias tampoco es una parte.
    for (const destacado of ['cuatro','coraz']) await assert.rejects(revisar({anim,parametros:{...parametros,destacado}}),({errores:[d]})=>{
      assert.deepEqual([d.codigo,d.campo,d.en],['DESTACADO_NO_ENCONTRADO','parametros.destacado',campo])
      return true
    })
})

test('placa ya no existe y el error dice qué usar',async()=>{
  for (const anim of ['imagen','tarjeta']) await assert.rejects(revisar({anim,parametros:{[anim==='imagen'?'titulo':'texto']:'Uno',placa:true}}),({errores:[d]})=>{
    assert.equal(d.codigo,'CAMPO_DESCONOCIDO')
    assert.match(d.ingles,/Text has no box behind it anymore\. Remove placa; change the look with estilo\./)
    return true
  })
})

// La letra del motor con otra cantidad de unidades por cuadratín: es otro archivo y se
// ve un 20 % más chica.
function tabla(b,nombre) {
  for (let i=12;;i+=16) if (b.toString('latin1',i,i+4)===nombre) return {entrada:i,p:b.readUInt32BE(i+8),largo:b.readUInt32BE(i+12)}
}
const original=()=>Buffer.from(readFileSync('assets/archivo/ArchivoSemiCondensed-Black.ttf'))
function achicada() {
  const b=original(), {p}=tabla(b,'head')
  b.writeUInt16BE(Math.round(b.readUInt16BE(p+18)*1.25),p+18)
  return b
}
// La tabla de caracteres pasa al final del archivo y le falta la mitad: abre bien y
// falla recién al buscar una letra.
function cortada() {
  const b=original(), {entrada,p,largo}=tabla(b,'cmap')
  b.writeUInt32BE(b.length,entrada+8)
  return Buffer.concat([b,b.subarray(p,p+Math.floor(largo/2))])
}

test('una letra propia se usa, entra en la huella por su contenido y su ruta no queda en la línea',async()=>{
  const [una,otra]=['una','otra'].map(n=>join(dir,n+'.ttf'))
  for (const ruta of [una,otra]) writeFileSync(ruta,achicada())
  const con=async letra=>{ const r=await revisar({...titulo('Corazones'),estilo:letra && {letra}}); return {...r,mide:r.ancho(r.de('titulo'))} }
  const fabrica=await con(), propia=await con(una)
  assert.ok(propia.mide<0.88*fabrica.mide && propia.mide>0.75*fabrica.mide,propia.mide+' contra '+fabrica.mide)
  assert.notEqual(propia.linea.huella,fabrica.linea.huella)
  assert.equal((await con(otra)).linea.huella,propia.linea.huella)
  const escrita=JSON.stringify(propia.linea)
  assert.ok(!escrita.includes('una.ttf') && !escrita.includes('estilo-'),'la ruta quedó en la línea')

  writeFileSync(join(dir,'rota.ttf'),'nada')
  writeFileSync(join(dir,'cortada.ttf'),cortada())
  for (const [archivo,pesa] of [['pesada.ttf',64*1024**2+1],['justa.ttf',64*1024**2]]) {
    writeFileSync(join(dir,archivo),'')
    truncateSync(join(dir,archivo),pesa)
  }
  for (const [archivo,codigo] of [['falta.ttf','LETRA_FALTA'],['rota.ttf','LETRA_ILEGIBLE'],['cortada.ttf','LETRA_ILEGIBLE'],
    ['pesada.ttf','LETRA_PESADA'],['justa.ttf','LETRA_ILEGIBLE']])
    await assert.rejects(con(join(dir,archivo)),e=>{
      assert.equal(e.codigo,codigo)
      assert.ok(e.ingles.includes(archivo) && !(e.ingles+e.message).includes('estilo-'),e.ingles)
      return true
    })
})

test('entre dos subtítulos la pantalla no parpadea: queda el anterior o hay 0,4 s vacíos',async()=>{
  const hasta=(hueco,limite=480000)=>sostener([{inicio:0,fin:48000},{inicio:48000+hueco,fin:200000}],limite).map(b=>b.visible)
  assert.deepEqual(hasta(38399),[86399,219200])
  assert.deepEqual(hasta(38400),[67200,219200])
  // Al final de la escena, igual.
  assert.deepEqual(hasta(0,210000),[48000,210000])
  // En el motor, con silencios de 0,1 a 1,5 s.
  let t=0
  const dichas=[0.1,0.5,0.75,0.85,1,1.5,0].map((s,i)=>{ const p=['palabra'+i,t,t+28800]; t+=28800+s*48000; return p })
  for (const fps of FPS) {
    const {subtitulos}=(await revisar({dichas,fps})).e
    const huecos=subtitulos.slice(1).map((s,i)=>s.inicio-subtitulos[i].fin)
    assert.ok(huecos.every(n=>n===0 || n>=0.4*fps-1),fps+' fps: '+huecos)
    assert.ok(huecos.some(n=>n===0) && huecos.some(n=>n>0))
  }
})

test('el contorno que se pinta es el que se declara',async()=>{
  const {tarjeta}=MODULOS, con=cambiar=>revisar({anim:'tarjeta',parametros:{texto:'Uno'},modulos:{...MODULOS,
    tarjeta:{...tarjeta,dibujar:(ctx,f,textos,...resto)=>tarjeta.dibujar(ctx,f,textos.map(t=>({...t,borde:cambiar(t.borde)})),...resto)}}})
  await con(borde=>borde)
  await assert.rejects(con(borde=>borde+1),{codigo:'CAJA_DISTINTA'})
  await assert.rejects(con(()=>0),{codigo:'TEXTO_NO_DIBUJADO'})
})
