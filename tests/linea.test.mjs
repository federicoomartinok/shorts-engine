import test from 'node:test'
import assert from 'node:assert/strict'
import fc from 'fast-check'
import { createCanvas } from '@napi-rs/canvas'
import { validar } from '../src/leer.mjs'
import { compilar, intervalos } from '../src/compilar.mjs'
import { estado, tarjeta } from '../src/tarjeta.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { recursos } from '../src/texto.mjs'
import { FORMATOS, zonaSegura } from '../src/formatos.mjs'
import { FPS } from '../src/reloj.mjs'
import { readFileSync } from 'node:fs'
import { hash } from '../scripts/reglas.mjs'
import { dichas, leer, EN_PRUEBA, salidaDe } from './comun.mjs'

for (const formato of EN_PRUEBA) test(formato+': el borde del sello cuenta aunque su texto quede libre',async ()=>{
  const datos=leer(), salida=salidaDe(formato)
  const linea=await compilar(datos,{salida}), escena=linea.escenas[1], rec=recursos(datos.fuente)
  const disposicion=tarjeta.componer[formato]({parametros:escena.parametros,escena,fps:linea.fps,linea},zonaSegura(salida),rec)
  const {rect}=disposicion.find(d=>d.id==='sello'), titulo=disposicion.find(d=>d.id==='texto')
  const ultimo=titulo.renglones.at(-1)
  // Lo que falta desde el contorno del título hasta el borde de arriba del fondo del sello.
  const hueco=Math.floor(rect.c-ultimo.y-rec.medir(ultimo.texto,titulo.size).actualBoundingBoxDescent-titulo.borde)
  // Sin subtítulos, que quedan entre los dos, y con el título quieto.
  const bajar=dy=>({tarjeta:{...tarjeta,componer:{...tarjeta.componer,[formato]:(...a)=>tarjeta.componer[formato](...a)
    .filter(t=>!t.id.startsWith('subtitulo-'))
    .map(t=>t.id!=='texto' ? t : {...t,golpe:undefined,renglones:t.renglones.map(r=>({...r,y:r.y+dy}))})}}})
  await compilar(datos,{salida,modulos:bajar(hueco)})
  await assert.rejects(()=>compilar(datos,{salida,modulos:bajar(hueco+1)}),({errores:[e]})=>{
    assert.deepEqual([e.codigo,e.escena,e.id,e.con,e.cuadro],['SOLAPE','respuesta','sello','texto',330])
    return true
  })
})

// Lo que lee el esquema, sin lo que agrega leer().
function guion() {
  const {palabras,fuente,huella,...datos}=leer()
  return {datos,palabras}
}

test('esquemas, identidad de toma y tiempos',()=>{
  for (const [cambiar,error] of [
    [e=>e.id='respuesta',/repetido/],
    [e=>e.voz[0].toma='otra',/desconocida/],
    [e=>e.anim='libre',/anim must be equal to one of the allowed values/],
    [e=>e.extra=1,/additional/],
    [e=>delete e.parametros.texto,/texto/],
    [(_,p)=>p[1].inicio=50000,/desordenados/],
    [(_,p)=>p.at(-1).fin=288001,/VOZ_NO_ENTRA/],
    [(_,p)=>p[0].palabra='Otro',/equivocada/],
    [e=>e.voz[0].pausa=0,/pausa con ventana/],
    [e=>{delete e.ventana; e.recortarVoz=true},/recortarVoz sin ventana/],
    [(e,p,d)=>d.version=2,/constant/],
    [(e,p,d)=>d.fps=29,/allowed values/],
    [(e,p,d)=>d.idioma='fr',/allowed values/],
    [(e,p,d)=>d.salidas[1].formato='cuadrado',/allowed values/],
    [(e,p,d)=>d.salidas[1].id='horizontal',/ID de salida repetido/],
    [(e,p,d)=>d.salidas[1].id='../fuera',/pattern/],
    [(e,p,d)=>delete d.salidas[1].zonas,/vertical ZONA_FALTA/],
    [(e,p,d)=>d.salidas[0].zonas=[],/horizontal ZONA_FALTA/],
    [(e,p,d)=>d.salidas[1].zonas[0].izquierda=960,/vertical ZONA_VACIA/]
  ]) {
    const {datos,palabras}=guion()
    cambiar(datos.escenas[0],palabras.lado,datos)
    assert.throws(()=>validar(datos,palabras),error)
  }
  const {datos,palabras}=guion()
  validar(datos,palabras)
  assert.throws(()=>leer('ejemplos/inexistente'),/ENOENT/)
})

test('reloj acumulado sin huecos ni solapes',()=>{
  for (const fps of FPS) fc.assert(fc.property(fc.array(fc.integer({min:48000/fps,max:500000}),{minLength:1}),ns=>{
    let suma=0,base=0
    for (const [i,t] of intervalos(ns,48000/fps).entries()) {
      assert.equal(t.inicio,suma)
      assert.equal(t.base,base)
      base+=ns[i]
      suma+=t.duracion
      assert.equal(t.fin,Math.round(base/(48000/fps)))
      assert.equal(t.fin,suma)
    }
    assert.equal(suma,Math.round(base/(48000/fps)))
  }),{seed:17})
})

for (const formato of EN_PRUEBA) test(formato+': sello y punto se mueven juntos',async ()=>{
  const d=leer(), salida=salidaDe(formato)
  for (const [en,f] of [['@cierto#1',201],['@cierto$',330],['@cierto+0.1',204]]) {
    d.escenas[1].veredicto.en=en
    const l=await compilar(d,{salida}), e=l.escenas[1]
    assert.deepEqual(l.eventos,[{escena:e.id,valor:'CIERTO',cuadro:f}])
    for(const i of [f-1,f,f+1])
      assert.deepEqual(estado(l,e,i),{sello:i<f?undefined:'CIERTO',puntos:Number(i>=f)})
    for(const s of l.escenas) for(const p of s.subtitulos)
      assert.ok(s.inicio<=p.inicio && p.inicio<p.fin && p.fin<=s.fin)
    assert.deepEqual(await compilar(d,{salida}),l)
  }
  d.escenas[1].veredicto.valor='?'
  await assert.rejects(()=>compilar(d,{salida}),/Total/)
  d.total=0
  const l=await compilar(d,{salida})
  assert.deepEqual(estado(l,l.escenas[1],330),{sello:'?',puntos:0})
})

for (const formato of EN_PRUEBA) test(formato+': idioma elige lo que escribe el motor',async ()=>{
  const d=leer(), salida=salidaDe(formato)
  for (const [idioma,puntos,palabras] of [
    [undefined,'PUNTOS',{CIERTO:'CIERTO',FALSO:'FALSO','?':'?'}],
    ['es','PUNTOS',{CIERTO:'CIERTO',FALSO:'FALSO','?':'?'}],
    ['en','SCORE',{CIERTO:'TRUE',FALSO:'FALSE','?':'?'}]
  ]) for (const [valor,sello] of Object.entries(palabras)) {
    const guion=structuredClone(d)
    if (idioma) guion.idioma=idioma
    guion.escenas[1].veredicto.valor=valor
    guion.total=Number(valor!=='?')
    const linea=await compilar(guion,{salida}), {ctx,dibujar}=dibujante(linea)
    const escritos=[], pintar=ctx.fillText.bind(ctx)
    ctx.fillText=(texto,...lugar)=>{ escritos.push(texto); pintar(texto,...lugar) }
    dibujar(330)
    assert.ok(escritos.includes(sello),idioma+' '+valor)
    assert.equal(escritos.includes(puntos+' 1'),valor!=='?')
    assert.equal(linea.eventos[0].valor,valor)
  }
})

for (const formato of EN_PRUEBA) test(formato+': errores antes de dibujar',async ()=>{
  const anchas=formato==='horizontal' ? 22 : 12
  for(const [cambiar,error] of [
    [d=>d.escenas[1].veredicto.en='fin-0.01',/respuesta veredicto .* cuadro 360 EVENTO_FUERA_DE_ESCENA/],
    [d=>d.escenas[1].veredicto.en='@cierto-1',/EVENTO_FUERA_DE_ESCENA/],
    // Una muestra antes de la escena redondea a su primer cuadro.
    [d=>d.escenas[1].veredicto.en='@Es-0.00002',/EVENTO_FUERA_DE_ESCENA/],
    [d=>d.escenas[1].veredicto.en='@cierto#3',/ANCLA_NO_ENCONTRADA/],
    // Sola en la escena no tiene vecina con la que mostrarse.
    [d=>d.palabras.lado=[{palabra:'Un',inicio:48000,fin:48001}],/pregunta Un PALABRA_SIN_CUADRO cuadro 30/],
    [d=>d.palabras.lado.at(-1).fin=300000,/EVENTO_FUERA_DE_ESCENA/],
    [d=>d.escenas[0].parametros.texto='😀',/GLIFO_FALTA/],
    [d=>d.escenas[0].parametros.texto='W'.repeat(anchas),/texto cuadro \d+ TEXTO_DESBORDA/]
  ]) {
    const d=leer()
    cambiar(d)
    await assert.rejects(()=>compilar(d,{salida:salidaDe(formato,d)}),error)
  }
})

for (const formato of EN_PRUEBA) test(formato+': un texto que se sale solo mientras se mueve no compila',async ()=>{
  const d=leer(), salida=salidaDe(formato,d), linea=await compilar(d,{salida}), [escena]=linea.escenas, rec=recursos(d.fuente)
  const f=escena.inicio+40, titulo=tarjeta.componer[formato]({parametros:escena.parametros,escena,fps:linea.fps,linea},linea.zona,rec).find(t=>t.id==='texto')
  const borde=Math.max(...titulo.renglones.map(r=>r.x+rec.medir(r.texto,titulo.size).actualBoundingBoxRight))+titulo.borde
  // En un solo cuadro del medio, el título se corre hasta el borde de la zona o un píxel más.
  const correr=n=>({tarjeta:{...tarjeta,componer:{...tarjeta.componer,[formato]:(p,...a)=>tarjeta.componer[formato](p,...a)
    .map(t=>t.id!=='texto' || p.escena.id!==escena.id ? t : {...t,dx:Array.from({length:escena.duracion},(_,i)=>i===40 ? n : 0)})}}})
  const hueco=Math.floor(linea.zona.x1-borde)
  await compilar(d,{salida,modulos:correr(hueco)})
  await assert.rejects(()=>compilar(d,{salida,modulos:correr(hueco+1)}),({errores:[e]})=>{
    assert.deepEqual([e.codigo,e.escena,e.id,e.cuadro],['TEXTO_DESBORDA',escena.id,'texto',f])
    return true
  })
})

test('dibujo sin reloj ni azar',()=>{
  const impuro=/\bDate\b|performance|Math\.random/
  for (const nombre of ['tarjeta','imagen','capas','lienzo','texto','espia','subtitulos'])
    assert.doesNotMatch(readFileSync('src/'+nombre+'.mjs','utf8'),impuro)
  assert.match('Math.random()',impuro)
})

test('ningún texto puede quedar en blanco',()=>{
  // Espacios, U+00A0, saltos, ancho cero y relleno invisible.
  const blancos=['   ','  ','\t\n','​','ㅤ']
  for (const [campo,cambiar] of [
    ['texto',(d,v)=>d.escenas[0].parametros.texto=v],
    ['frase',(d,v)=>d.escenas[0].voz[0].frase=v],
    ['rotulo',(d,v)=>d.escenas[0].parametros.rotulo=v],
    ['id',(d,v)=>d.escenas[0].id=v],
    ['toma',(d,v)=>d.escenas[0].voz[0].toma=v],
    ['palabra',(d,v)=>d.palabras.lado[0].palabra=v]
  ]) for (const blanco of blancos) {
    const {datos,palabras}=guion()
    cambiar({escenas:datos.escenas,palabras},blanco)
    assert.throws(()=>validar(datos,palabras),/pattern/,campo+' '+JSON.stringify(blanco))
  }
  const {datos,palabras}=guion()
  datos.escenas[0].parametros.texto=' ¿Cuatro lados?'
  validar(datos,palabras)
})

// El módulo de tarjetas con la composición vertical cambiada.
const conVertical=vertical=>({tarjeta:{...tarjeta,componer:{...tarjeta.componer,vertical}}})
const vertical=(d=leer(),opciones)=>compilar(d,{salida:salidaDe('vertical',d),...opciones})

test('un módulo sin composición del formato pedido no compila',async ()=>{
  const modulos=conVertical(undefined)
  await compilar(leer(),{modulos})
  await assert.rejects(()=>vertical(leer(),{modulos}),/COMPOSICION_FALTA tarjeta vertical/)
})

test('la horizontal achicada no sirve de vertical',async ()=>{
  const escala=1080/1920
  const achicada=(p,zona,rec)=>tarjeta.componer.horizontal(p,{x0:96,y0:54,x1:1824,y1:1026},rec)
    .map(t=>({...t,size:t.size*escala,dx:undefined,
      rect:t.rect && {a:t.rect.a*escala,b:t.rect.b*escala,c:t.rect.c*escala+600,d:t.rect.d*escala+600},
      renglones:t.renglones.map(r=>({texto:r.texto,x:r.x*escala,y:r.y*escala+600}))}))
  await vertical()
  await assert.rejects(()=>vertical(leer(),{modulos:conVertical(achicada)}),/TEXTO_CHICO/)
})

test('un texto que solo se sale en vertical',async ()=>{
  const d=leer()
  d.escenas[0].parametros.texto='W'.repeat(12)
  await compilar(d,{salida:salidaDe('horizontal',d)})
  await assert.rejects(()=>vertical(d),/vertical pregunta texto cuadro \d+ TEXTO_DESBORDA/)
})

test('la marca vertical va en el eje del texto',async ()=>{
  const l=await vertical(leer(),{marcas:[30]})
  const c=dibujante(l).dibujar(30), pixel=x=>c.getContext('2d').getImageData(x,96,1,1).data[0]
  // El texto va centrado en el cuadro aunque la zona segura no lo esté (su medio es 510).
  const eje=FORMATOS.vertical.ancho/2
  assert.deepEqual([eje,(l.zona.x0+l.zona.x1)/2],[540,510])
  assert.ok(pixel(eje-32)>200 && pixel(eje+31)>200)
  assert.ok(pixel(eje-33)<100 && pixel(eje+32)<100)
})

test('con dos redes manda el mayor margen de cada lado',async ()=>{
  const d=leer(), salida=salidaDe('vertical',d)
  assert.deepEqual(zonaSegura(salida),{x0:80,y0:200,x1:940,y1:1440})
  d.escenas[0].parametros.texto='W'.repeat(9)
  const red=(nombre,lado)=>({nombre,arriba:200,derecha:lado,abajo:400,izquierda:lado})
  salida.zonas=[red('ancha',60)]
  await vertical(d)
  salida.zonas.push(red('angosta',220))
  await assert.rejects(()=>vertical(d),/pregunta texto cuadro \d+ TEXTO_DESBORDA/)
})

test('el chequeo y el dibujo usan la misma disposición',async ()=>{
  const corrida=dx=>conVertical((p,zona,rec)=>tarjeta.componer.vertical(p,zona,rec)
    .map(t=>t.id!=='texto' ? t : {...t,renglones:t.renglones.map(r=>({...r,x:r.x+dx}))}))
  const l=await vertical()
  const original=hash(dibujante(l).dibujar(30).data())
  // Hacia la izquierda: con el texto centrado en el cuadro, es el lado de la zona con lugar.
  const modulos=corrida(-20)
  await vertical(leer(),{modulos})
  assert.notEqual(hash(dibujante(l,modulos).dibujar(30).data()),original)
  await assert.rejects(()=>vertical(leer(),{modulos:corrida(600)}),/TEXTO_DESBORDA/)
})

// Una sola escena con la toma del ejemplo recortada a los segundos pedidos.
function corta(segundosDeVoz,cambios) {
  const d=leer()
  d.palabras={voz:[{palabra:'Hola',inicio:0,fin:24000},{palabra:'hola',inicio:48000,fin:segundosDeVoz*48000}]}
  d.total=0
  d.escenas=[{id:'sola',anim:'tarjeta',parametros:{rotulo:'R',texto:'T'},voz:[{toma:'voz',frase:'Hola hola',pausa:cambios.pausa}],ventana:cambios.ventana,recortarVoz:cambios.recortarVoz}]
  return d
}

for (const formato of EN_PRUEBA) test(formato+': la duración sale de la ventana o de la toma',async ()=>{
  const linea=d=>compilar(d,{salida:salidaDe(formato,d)})
  const rellena=await linea(corta(2,{ventana:144000}))
  assert.equal(rellena.cuadros,90)
  assert.equal(rellena.escenas[0].muestras,144000)
  await assert.rejects(()=>linea(corta(4,{ventana:144000})),/EVENTO_FUERA_DE_ESCENA/)
  const {palabras,fuente,huella,...datos}=corta(4,{ventana:144000})
  assert.throws(()=>validar(datos,palabras),/sola VOZ_NO_ENTRA/)
  const recortada=corta(4,{ventana:144000,recortarVoz:true})
  assert.equal((await linea(recortada)).cuadros,90)
  assert.deepEqual(dichas((await linea(recortada)).escenas[0]),[['Hola',0,15],['hola',30,90]])
  // Si el recorte no deja ni una palabra, no hay frase que decir.
  const muda=corta(4,{ventana:1600,recortarVoz:true})
  muda.palabras.voz[0].inicio=4800
  await assert.rejects(()=>linea(muda),/VOZ_NO_ENTRA/)
  // El último corte redondea hacia abajo: la voz que queda afuera se avisa.
  const justa=corta(2,{ventana:96700})
  justa.palabras.voz[1].fin=96600
  await assert.rejects(()=>linea(justa),/VOZ_NO_ENTRA en el último cuadro/)
  // Sin ventana: la voz más la pausa, completada hasta un cuadro entero.
  assert.equal((await linea(corta(2,{}))).cuadros,60)
  assert.equal((await linea(corta(2,{pausa:1}))).cuadros,61)
})

test('la cantidad de escenas es libre',async ()=>{
  for (const n of [1,5]) {
    const d=corta(2,{ventana:96000})
    d.escenas=Array.from({length:n},(_,i)=>({...d.escenas[0],id:'e'+i}))
    for (const formato of EN_PRUEBA)
      assert.equal((await compilar(d,{salida:salidaDe(formato,d)})).cuadros,60*n)
  }
  const {palabras,fuente,huella,...datos}=corta(2,{ventana:96000})
  datos.escenas=[]
  assert.throws(()=>validar(datos,palabras),/fewer than 1/)
})

test('la frase y la toma coinciden aunque difieran en la forma Unicode',()=>{
  for (const [enFrase,enToma] of [['NFC','NFD'],['NFD','NFC']]) {
    const {datos,palabras}=guion()
    datos.escenas[0].voz[0].frase='canción'.normalize(enFrase)
    palabras[datos.escenas[0].voz[0].toma]=[{palabra:'canción'.normalize(enToma),inicio:0,fin:4800}]
    validar(datos,palabras)
    palabras[datos.escenas[0].voz[0].toma][0].palabra='cancion'
    assert.throws(()=>validar(datos,palabras),/equivocada/)
  }
})
