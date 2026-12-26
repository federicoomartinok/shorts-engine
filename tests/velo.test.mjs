// El fondo se apaga atrás de un subtítulo o un crédito solo donde tiene mucho detalle.
// Dibuja cuadros y no renderiza.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { mkdtempSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority,tmpdir } from 'node:os'
import { join } from 'node:path'
import { chequear } from '../src/index.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { VELO,fuerza,medir } from '../src/velo.mjs'

setPriority(10)

// Un recorte gris con rayas verticales de un ancho y un contraste dados.
function rayas(ancho,alto,paso,claro,oscuro) {
  const datos=new Uint8ClampedArray(4*ancho*alto)
  for (let y=0;y<alto;y++) for (let x=0;x<ancho;x++) datos.fill(Math.floor(x/paso)%2 ? claro : oscuro,4*(y*ancho+x),4*(y*ancho+x)+3)
  return datos
}

test('el detalle se mide al ancho de un trazo, y un fondo liso no tiene',()=>{
  const de=(paso,claro,oscuro,celda=8)=>medir(rayas(320,96,paso,claro,oscuro),320,96,celda,255)
  assert.deepEqual(de(8,128,128),{detalle:0,cerca:1-127/255})
  // Rayas del ancho de la celda: cada vecino de al lado cambia todo el contraste.
  const fuerte=de(8,255,0)
  assert.ok(fuerte.detalle>120 && Math.abs(fuerte.cerca-0.5)<0.01,JSON.stringify(fuerte))
  // Más finas que el trazo se promedian y no molestan; con poco contraste, tampoco.
  assert.equal(de(4,255,0).detalle,0)
  assert.ok(de(8,132,124).detalle<5)
  // Un recorte más chico que dos celdas no se mide.
  assert.deepEqual(medir(rayas(10,10,2,255,0),10,10,8,255),{detalle:0,cerca:0})
})

test('la fuerza es cero hasta un límite, crece sin saltos y tiene un tope',()=>{
  // Con el fondo a media luz, la medida es el detalle.
  const con=(detalle,size)=>fuerza({detalle,cerca:0.5},size)
  assert.deepEqual([con(0),con(VELO.desde),con(VELO.hasta),con(255)],[0,0,VELO.maximo,VELO.maximo])
  let antes=0
  for (let d=VELO.desde;d<=VELO.hasta;d+=0.25) {
    const ahora=con(d)
    assert.ok(ahora>=antes && ahora-antes<0.02,d+': '+antes+' → '+ahora)
    antes=ahora
  }
  // El mismo detalle molesta más si el fondo tiene la luz del texto, y más en letra chica.
  assert.ok(fuerza({detalle:12,cerca:1})>fuerza({detalle:12,cerca:0.2}))
  assert.ok(con(12,30)>con(12,60) && con(12,60)===con(12,120))
  assert.equal(con(VELO.desde/1.5,30),0)
})

const dir=mkdtempSync(join(tmpdir(),'velo-'))
test.after(()=>rmSync(dir,{recursive:true,force:true}))
// Una foto lisa, una llena de rayas, y una con rayas solo en la mitad de arriba.
const imagenes={}
for (const [nombre,hasta] of [['lisa',0],['cargada',1920],['mitad',960]]) {
  const lienzo=createCanvas(1080,1920), g=lienzo.getContext('2d')
  g.fillStyle='#777'
  g.fillRect(0,0,1080,1920)
  g.fillStyle='#eee'
  for (let x=0;x<1080;x+=18) g.fillRect(x,0,9,hasta)
  writeFileSync(imagenes[nombre]=join(dir,nombre+'.png'),lienzo.encodeSync('png'))
}
const ZONA={nombre:'z',arriba:250,derecha:180,abajo:440,izquierda:60}
function decir(frase) {
  let t=4800
  return frase.split(' ').map(palabra=>{ const p={palabra,inicio:t,fin:t+14400}; t+=14400; return p })
}
async function revisar(escenas,estilo) {
  const palabras={}
  const lista=escenas.map(({frase,...parametros},i)=>{
    palabras['t'+i]=decir(frase)
    return {id:'e'+i,anim:'imagen',voz:[{toma:'t'+i,frase}],parametros:{fuente:'Foto: archivo',...parametros}}
  })
  const [linea]=await chequear({version:1,fps:30,idioma:'es',total:0,...(estilo && {estilo}),salidas:[{id:'vertical',formato:'vertical',zonas:[ZONA]}],escenas:lista},{palabras,imagenes})
  return linea
}
const FRASE='Esta frase alcanza para dos subtítulos seguidos'
const textos=(linea,i=0)=>linea.composicion.escenas[i].textos

test('sobre una foto lisa no se apaga nada, y sobre una cargada, los subtítulos y el crédito',async()=>{
  const lisa=await revisar([{frase:FRASE,imagen:'lisa',titulo:'Esta frase'}])
  assert.equal(lisa.escenas[0].velos,undefined)
  assert.ok(textos(lisa).every(t=>t.oscurecido===undefined))
  const cargada=await revisar([{frase:FRASE,imagen:'cargada',titulo:'Esta frase'}])
  const chicos=textos(cargada).filter(t=>['subtitulo','credito'].includes(t.clase))
  assert.ok(chicos.length>=3 && chicos.every(t=>t.oscurecido===VELO.maximo),JSON.stringify(chicos.map(t=>[t.id,t.oscurecido])))
  // El título es grande y su contorno alcanza.
  assert.equal(textos(cargada).find(t=>t.clase==='titulo').oscurecido,undefined)
  // Se mide donde está el texto: con las rayas solo arriba, abajo no hace falta.
  const mitad=await revisar([{frase:FRASE,imagen:'mitad'}])
  assert.equal(mitad.escenas[0].velos,undefined)
})

test('la mancha es suave, queda atrás del texto y no toca el resto del cuadro',async()=>{
  const luz=(ctx,x,y,w,h)=>{
    const {data}=ctx.getImageData(x,y,w,h)
    let suma=0
    for (let p=0;p<data.length;p+=4) suma+=data[p]+data[p+1]+data[p+2]
    return suma/(3*w*h)
  }
  const cuadro=async estilo=>{
    const linea=await revisar([{frase:FRASE,imagen:'cargada'}],estilo), d=dibujante(linea)
    const sub=textos(linea).find(t=>t.clase==='subtitulo'), f=sub.hasta-1, {x,y,ancho,alto}=sub.caja
    await d.preparar(linea.escenas[0],f)
    const ctx=d.dibujar(f).getContext('2d')
    // Una franja pegada arriba del subtítulo, una a media distancia y otra lejos, arriba de todo.
    const medidas=[luz(ctx,x,y-12,ancho,8),luz(ctx,x,y-alto,ancho,8),luz(ctx,0,40,1080,36)]
    await d.cerrar()
    return {linea,medidas}
  }
  const con=await cuadro(), sin=await cuadro({oscurecer:false})
  assert.equal(sin.linea.escenas[0].velos,undefined)
  const [pegada,media,lejos]=con.medidas, [pegada0,media0,lejos0]=sin.medidas
  // Pegado al texto se apaga casi todo lo que dice VELO.maximo; más lejos, menos; arriba, nada.
  assert.ok(pegada<pegada0*(1-0.8*VELO.maximo),pegada+' '+pegada0)
  assert.ok(media>pegada+8 && media<media0-8,[pegada,media,media0].join(' '))
  assert.equal(lejos,lejos0)
})

test('con dos planos, la mancha es de cada plano y cambia con el corte',async()=>{
  const linea=await revisar([{frase:FRASE+' y un poco más de voz',imagen:undefined,planos:[{imagen:'cargada'},{imagen:'lisa',en:'@seguidos'}]}])
  const [e]=linea.escenas, corte=linea.composicion.escenas[0].imagenes[1].desde
  assert.ok(corte>e.inicio && corte<e.fin)
  assert.ok(e.velos.length>=2 && e.velos.every(v=>v.hasta<=corte && v.alfa===VELO.maximo),JSON.stringify(e.velos))
  // El crédito se ve toda la escena y solo se apaga en el primer plano.
  assert.deepEqual(e.velos.filter(v=>v.id==='fuente').map(v=>[v.desde,v.hasta]),[[e.inicio,corte]])
})
