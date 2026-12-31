// Dónde va una imagen que no cubre el alto del cuadro, con los textos: ninguno queda sobre
// su borde. Y la composición que informa el motor. Dibuja cuadros y no renderiza.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { mkdtempSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority,tmpdir } from 'node:os'
import { join } from 'node:path'
import { chequear } from '../src/index.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { AIRE,BORDE,libre,ubicar } from '../src/banda.mjs'

setPriority(10)

// Un vertical: textos entre 250 y 1480, subtítulos de 1232 a 1380 y el crédito abajo.
const BASE={total:1920,inicio:250,fin:1452,fijos:[{c:1452,d:1480}]}, SUBTITULOS={c:1232,d:1380}
const pegado=(a,b)=>b.c-a.d

test('con lugar, el bloque va encima de la imagen y la imagen encima de los subtítulos, todo a 60 px',()=>{
  const {y,bloque,bien}=ubicar({...BASE,alto:608,bloque:226,subtitulos:SUBTITULOS})
  assert.deepEqual([bien,y,bloque],[true,SUBTITULOS.c-AIRE-608,SUBTITULOS.c-AIRE-608-AIRE-226])
  assert.ok(bloque>=BASE.inicio)
})

test('si el bloque no entra encima, la imagen sube y el bloque va entre ella y los subtítulos',()=>{
  const {y,bloque,bien}=ubicar({...BASE,alto:608,bloque:339,subtitulos:SUBTITULOS})
  assert.deepEqual([bien,bloque+339,y+608],[true,SUBTITULOS.c-AIRE,bloque-AIRE])
  // La imagen puede pasar de la zona de los textos; el bloque no.
  assert.ok(y>=0 && y<BASE.inicio && bloque>=BASE.inicio)
})

test('una imagen alta lleva los textos encima, lejos de sus bordes',()=>{
  const {y,bloque,bien}=ubicar({...BASE,alto:1400,bloque:339,subtitulos:SUBTITULOS})
  assert.deepEqual([bien,bloque],[true,BASE.inicio])
  for (const r of [{c:bloque,d:bloque+339},SUBTITULOS,...BASE.fijos]) assert.ok(y<=r.c-AIRE && y+1400>=r.d+AIRE,JSON.stringify(r))
})

test('sin subtítulos la imagen queda al medio, y sola con ellos va pegada encima',()=>{
  assert.deepEqual(ubicar({...BASE,alto:608}),{y:(1920-608)/2,bien:true})
  assert.deepEqual(ubicar({...BASE,alto:608,subtitulos:SUBTITULOS}),{y:SUBTITULOS.c-AIRE-608,bien:true})
  // Al medio el crédito quedaría sobre el borde: se corre lo justo.
  const {y,bien}=ubicar({...BASE,alto:1000})
  assert.ok(bien && y!==(1920-1000)/2 && libre(y,1000,BASE.fijos[0]))
})

test('with a title written at the top, the picture does not drop below the captions: they sit over it',()=>{
  const titulo={c:250,d:455}, subtitulos={c:1140,d:1221}
  // Under the captions no text would be on the picture, but it would end past fin.
  assert.deepEqual(ubicar({...BASE,alto:608,fijos:[titulo],subtitulos}),{y:subtitulos.d+AIRE-608,bien:true})
  // Captions high in the frame: under them is still inside, so nothing changes.
  const altos={c:500,d:581}
  assert.deepEqual(ubicar({...BASE,alto:608,fijos:[{c:250,d:400}],subtitulos:altos}),{y:altos.d+AIRE,bien:true})
})

test('under the captions, a third of the picture past the limit stays and one pixel more moves it',()=>{
  const caso=d=>ubicar({...BASE,alto:600,fijos:[{c:250,d:455}],subtitulos:{c:d-80,d}})
  // Under the captions the picture ends d+60+600: 200 px past 1452 with d=992.
  assert.deepEqual(caso(992),{y:992+AIRE,bien:true})
  const {y,bien}=caso(993)
  assert.ok(bien && y+600<=BASE.fin,String(y))
})

test('cuando no hay dónde, lo dice',()=>{
  // Tres cajas quietas y una imagen que siempre cruza alguna: no entra entre dos, no puede
  // tener adentro a una sin cruzar a su vecina, y afuera de todas no hay lugar.
  const fijos=[{c:100,d:200},{c:400,d:500},{c:700,d:800}]
  assert.equal(ubicar({total:1000,inicio:0,fin:1000,alto:450,fijos}).bien,false)
  // Una más baja entra después de la última.
  assert.deepEqual(ubicar({total:1000,inicio:0,fin:1000,alto:100,fijos}),{y:860,bien:true})
})

test('en 5.000 casos al azar, lo que queda bien no deja ningún texto a menos de 60 px de un borde',()=>{
  let semilla=7, bien=0
  const azar=n=>(semilla=(semilla*1103515245+12345)%2147483648)%n
  for (let i=0;i<5000;i++) {
    const alto=200+azar(1500), bloque=azar(3) ? 100+azar(400) : 0
    const subtitulos=azar(4) ? {c:900+azar(400),d:0} : undefined
    if (subtitulos) subtitulos.d=subtitulos.c+100+azar(120)
    const fijos=azar(2) ? [{c:1420+azar(30),d:1480}] : []
    const r=ubicar({total:1920,inicio:250,fin:fijos[0]?.c??1480,alto,bloque,fijos,subtitulos})
    assert.ok(r.y>=0 && r.y+alto<=1920+1,JSON.stringify(r))
    if (!r.bien) continue
    bien++
    const quietas=[...fijos,...(subtitulos ? [subtitulos] : [])], suyo=bloque && {c:r.bloque,d:r.bloque+bloque}
    for (const caja of [...quietas,...(suyo ? [suyo] : [])]) assert.ok(libre(r.y,Math.ceil(alto),caja),JSON.stringify({alto,bloque,subtitulos,fijos,r}))
    if (suyo) {
      assert.ok(suyo.c>=250 && suyo.d<=(fijos[0]?.c??1480),JSON.stringify({alto,bloque,r}))
      for (const q of quietas) assert.ok(pegado(suyo,q)>=AIRE || pegado(q,suyo)>=AIRE,JSON.stringify({alto,bloque,subtitulos,fijos,r}))
    }
  }
  assert.ok(bien>4000,String(bien))
})

const dir=mkdtempSync(join(tmpdir(),'banda-'))
test.after(()=>rmSync(dir,{recursive:true,force:true}))
const imagenes={apaisada:join(dir,'apaisada.png'),alta:join(dir,'alta.png'),cuadrada:join(dir,'cuadrada.png')}
for (const [ruta,w,h] of [[imagenes.apaisada,1920,1080],[imagenes.alta,1080,1920],[imagenes.cuadrada,1200,1200]]) {
  const lienzo=createCanvas(w,h), g=lienzo.getContext('2d')
  g.fillStyle='#777'
  g.fillRect(0,0,w,h)
  writeFileSync(ruta,lienzo.encodeSync('png'))
}
const ZONA={nombre:'z',arriba:250,derecha:180,abajo:440,izquierda:60}
function decir(frase) {
  let t=4800
  return frase.split(' ').map(palabra=>{ const p={palabra,inicio:t,fin:t+14400}; t+=14400; return p })
}
async function revisar(escenas,opciones={}) {
  const palabras={}, avisos=[]
  const lista=escenas.map(({frase,...e},i)=>{
    palabras['t'+i]=decir(frase)
    return {id:'e'+i,anim:'imagen',voz:[{toma:'t'+i,frase}],...e,parametros:{imagen:'apaisada',...e.parametros}}
  })
  const [linea]=await chequear({version:1,fps:30,idioma:'es',total:0,salidas:[{id:'vertical',formato:'vertical',zonas:[ZONA]}],escenas:lista},
    {palabras,imagenes,alAvisar:a=>{ avisos.push(a) },...opciones})
  return {linea,avisos}
}
const VIDEO=[
  {frase:'Millones de grados hoy y la nave sigue',parametros:{titulo:'Millones de grados',fuente:'Foto: archivo'}},
  {frase:'El frente llega a unos novecientos treinta grados y sigue',anim:'dato',parametros:{etiqueta:'Frente del escudo',valor:930,sufijo:' °C',fuente:'Foto: archivo'}},
  {frase:'Dos fotos seguidas del escudo',parametros:{imagen:undefined,planos:[{imagen:'apaisada'},{imagen:'apaisada',recorte:{x:0.2,y:0,ancho:0.6,alto:1}}]}},
  {frase:'Y una que cubre todo',parametros:{imagen:'alta',titulo:'Cubre todo'}}
]
// Lo que separa a un texto del borde de una imagen que no cubre el alto: negativo, lo cruza.
function alBorde(texto,imagen) {
  const c=texto.caja.y, d=c+texto.caja.alto, y=imagen.caja.y, fin=y+imagen.caja.alto
  return Math.max(Math.min(y-d,c-y)>=0 || d<=y ? y-d : -Infinity,c-fin,Math.min(c-y,fin-d))
}
const juntos=(t,i)=>t.desde<i.hasta && t.hasta>i.desde

test('en un video, ningún texto queda a menos de 60 px del borde de una imagen que no cubre el alto',async()=>{
  const {linea}=await revisar(VIDEO), {composicion}=linea
  let medidos=0
  for (const e of composicion.escenas) for (const i of e.imagenes.filter(i=>i.relleno)) for (const t of e.textos.filter(t=>juntos(t,i))) {
    assert.ok(alBorde(t,i)>=AIRE,[e.id,t.id,JSON.stringify(t.caja),JSON.stringify(i.caja)].join(' '))
    medidos++
  }
  assert.ok(medidos>10,String(medidos))
  // Las tres primeras escenas llevan relleno y la última no.
  assert.deepEqual(composicion.escenas.map(e=>e.imagenes.map(i=>i.relleno)),[[true],[true],[true,true],[false]])
  // El texto va centrado en el cuadro aunque la zona segura no lo esté.
  for (const e of composicion.escenas) for (const t of e.textos) assert.ok(Math.abs(t.caja.x+t.caja.ancho/2-540)<=6,e.id+' '+t.id)
})

test('un texto sobre el borde de la imagen se rechaza; a 30 px pasa y a 29 no',async()=>{
  const escena=[VIDEO[0]], {linea}=await revisar(escena)
  const [{textos,imagenes:[foto]}]=linea.composicion.escenas, titulo=textos.find(t=>t.id==='titulo')
  // El mismo módulo con el título corrido para que termine a tantos px de la imagen.
  const corrido=falta=>{
    const abajo=titulo.caja.y>=foto.caja.y+foto.caja.alto
    const dy=abajo ? foto.caja.y+foto.caja.alto+falta-titulo.caja.y : foto.caja.y-falta-(titulo.caja.y+titulo.caja.alto)
    const vertical=(...args)=>MODULOS.imagen.componer.vertical(...args).map(t=>t.id!=='titulo' ? t :
      {...t,renglones:t.renglones.map(r=>({...r,y:r.y+dy})),...(t.golpe && {golpe:{...t.golpe,y:t.golpe.y+dy}})})
    return {...MODULOS,imagen:{...MODULOS.imagen,componer:{...MODULOS.imagen.componer,vertical:Object.assign(vertical,{campos:MODULOS.imagen.componer.vertical.campos})}}}
  }
  await revisar(escena,{modulos:corrido(BORDE)})
  for (const falta of [BORDE-1,0,-40]) {
    const e=await revisar(escena,{modulos:corrido(falta)}).then(()=>assert.fail('pasó con '+falta),e=>e)
    assert.equal(e.codigo,'TEXTO_SOBRE_BORDE',e.message)
    assert.match(e.ingles,/^Output vertical, Scene e0, Image apaisada, Text ID titulo, Frame 0 .* edge of the picture apaisada/)
  }
})

test('a low picture stays inside the safe area with lugar arriba, and in the second shot of a scene',async()=>{
  const frase='uno dos tres un sol mas', titulo='Three hidden rooms under northern bridge'
  const casos=[{imagen:'apaisada',titulo,lugar:'arriba'},{imagen:undefined,titulo,planos:[{imagen:'cuadrada'},{imagen:'apaisada'}]}]
  for (const parametros of casos) {
    const {linea}=await revisar([{frase,parametros}]), [{textos,imagenes:fotos}]=linea.composicion.escenas
    const {y,alto}=fotos.at(-1).caja
    assert.ok(textos.some(t=>t.clase==='subtitulo') && fotos.at(-1).relleno)
    assert.ok(y+alto<=1920-ZONA.abajo,JSON.stringify(fotos.map(f=>f.caja)))
  }
})

test('a dato moves its picture up at the default caption height, and one barely past the limit stays',async()=>{
  const frase='uno dos tres un sol mas'
  const foto=async estilo=>{
    const [linea]=await chequear({version:1,fps:30,idioma:'es',total:0,salidas:[{id:'vertical',formato:'vertical',zonas:[ZONA]}],
      escenas:[{id:'e0',anim:'dato',voz:[{toma:'t',frase}],parametros:{imagen:'apaisada',etiqueta:'Height',valor:'Ninety metres high',lugar:'arriba'}}],
      ...(estilo && {estilo})},{palabras:{t:decir(frase)},imagenes})
    const [{textos,imagenes:[i]}]=linea.composicion.escenas
    const subtitulos=textos.filter(t=>t.clase==='subtitulo').map(t=>t.caja.y+t.caja.alto)
    return {arriba:i.caja.y,abajo:i.caja.y+i.caja.alto,subtitulos:Math.max(...subtitulos)}
  }
  const limite=1920-ZONA.abajo, fabrica=await foto()
  assert.ok(fabrica.abajo<=limite,JSON.stringify(fabrica))
  // Captions at 40 %: the picture stays under them, a few pixels past the limit.
  const altos=await foto({lugar:40})
  assert.ok(altos.arriba>=altos.subtitulos && altos.abajo>limite && altos.abajo<limite+20,JSON.stringify(altos))
})

test('la composición dice dónde quedó cada cosa y no se guarda con la línea',async()=>{
  const {linea,avisos}=await revisar(VIDEO), {composicion}=linea
  assert.equal(JSON.stringify(linea).includes('composicion'),false)
  assert.deepEqual([composicion.version,composicion.cuadro,composicion.zona],
    [1,{ancho:1080,alto:1920,fps:30,cuadros:linea.cuadros},{x0:60,y0:250,x1:900,y1:1480}])
  assert.deepEqual(Object.keys(composicion.colores),['texto','resaltado','contorno'])
  assert.deepEqual(composicion.escenas.map(e=>[e.id,e.desde,e.hasta]),linea.escenas.map(e=>[e.id,e.inicio,e.fin]))
  const [gancho,dato]=composicion.escenas
  assert.deepEqual([...new Set(gancho.textos.map(t=>t.clase))],['titulo','subtitulo','credito'])
  assert.deepEqual([...new Set(dato.textos.map(t=>t.clase))],['etiqueta','numero','subtitulo','credito'])
  assert.deepEqual([...new Set(dato.textos.map(t=>t.bloque))],['principal','subtitulo','credito'])
  for (const e of composicion.escenas) {
    for (const t of e.textos) {
      const {x,y,ancho,alto}=t.caja
      assert.ok([x,y,ancho,alto,t.desde,t.hasta,t.quieto].every(Number.isInteger),t.id)
      assert.ok(t.desde>=e.desde && t.hasta<=e.hasta && t.quieto>=t.desde && t.quieto<t.hasta,t.id)
      assert.ok(x>=60 && x+ancho<=900 && y>=250 && y+alto<=1480 && t.letra>=28 && t.contorno>0,t.id)
      assert.equal(t.renglones,t.texto.split('\n').length)
    }
    for (const i of e.imagenes) assert.deepEqual([i.tipo,i.modo,i.caja.x,i.caja.ancho,i.desde>=e.desde,i.hasta<=e.hasta],['imagen','entera',0,1080,true,true])
  }
  // El título entra con un golpe: queda quieto unos cuadros después. El crédito no se mueve.
  const de=(e,clase)=>e.textos.find(t=>t.clase===clase)
  assert.ok(de(gancho,'titulo').quieto>de(gancho,'titulo').desde)
  assert.equal(de(gancho,'credito').quieto,de(gancho,'credito').desde)
  assert.equal(de(dato,'numero').texto,'930 °C')
  // Los avisos son los mismos que recibe alAvisar, con su escena.
  assert.deepEqual(composicion.avisos.map(a=>[a.codigo,a.ingles]),avisos.map(a=>[a.codigo,a.ingles]))
  const apurado=await revisar([{frase:'Son dos kilómetros y nada más que eso',anim:'dato',parametros:{etiqueta:'Largo',valor:2,dice:'dos'}}])
  assert.deepEqual(apurado.linea.composicion.avisos.map(a=>[a.codigo,a.escena]),[['NUMERO_CON_SUBTITULOS','e0']])
})
