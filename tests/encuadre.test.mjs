import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { tmpdir,setPriority } from 'node:os'
import { join } from 'node:path'
import { chequear } from '../src/index.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { imagen } from '../src/imagen.mjs'
import { recursos } from '../src/texto.mjs'
import { tinta } from '../src/rotulos.mjs'

setPriority(10)
const {salidas}=JSON.parse(readFileSync('ejemplos/demo/escenas.json'))
const MEDIDAS={horizontal:[1920,1080],vertical:[1080,1920]}
// Las zonas de la demo, escritas acá para no pedírselas al motor.
const ZONAS={horizontal:{x0:96,y0:54,x1:1824,y1:1026},vertical:{x0:80,y0:200,x1:940,y1:1440}}
const sinMargen=salidas.map(s=>({...s,zonas:[{nombre:'nada',arriba:0,derecha:0,abajo:0,izquierda:0}]}))
const salida=formato=>salidas.filter(s=>s.formato===formato)
const fraccion=([x,y,ancho,alto],w,h)=>({x:x/w,y:y/h,ancho:ancho/w,alto:alto/h})

function proyecto(t) {
  const dir=mkdtempSync(join(tmpdir(),'encuadre-')), imagenes={}
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  function guardar(nombre,bytes) {
    imagenes[nombre]=join(dir,nombre)
    writeFileSync(imagenes[nombre],bytes)
  }
  function foto(nombre,w,h,pintar) {
    const c=createCanvas(w,h)
    pintar(c.getContext('2d'),w,h)
    guardar(nombre,c.encodeSync('png'))
  }
  const revisar=(parametros,{palabras={},...otros}={},lista=salidas,modulos)=>chequear({version:1,fps:30,
    salidas:lista,total:otros.veredicto?1:0,
    escenas:[{id:'e',anim:'imagen',voz:[],ventana:48000,parametros,...otros}]},{imagenes,palabras,modulos})
  return {imagenes,guardar,foto,revisar}
}
const liso=color=>(ctx,w,h)=>{ ctx.fillStyle=color; ctx.fillRect(0,0,w,h) }

// Gris con un color en cada esquina de la región, en píxeles de la foto.
const COLORES={'100':'#f00','010':'#0f0','001':'#00f','110':'#ff0'}
const esquinas=([x,y,w,h])=>[[x,y,1,1],[x+w,y,-1,1],[x,y+h,1,-1],[x+w,y+h,-1,-1]]
const marcar=region=>(ctx,w,h)=>{
  liso('#b0b0b0')(ctx,w,h)
  const lado=Math.min(region[2],region[3])/4
  Object.values(COLORES).forEach((color,i)=>{
    const [x,y,sx,sy]=esquinas(region)[i]
    ctx.fillStyle=color
    ctx.fillRect(sx>0?x:x-lado,sy>0?y:y-lado,lado,lado)
  })
}

async function cuadro(l,f=0) {
  const d=dibujante(l)
  await d.preparar(l.escenas[0])
  d.dibujar(f)
  const {width:w,height:h}=d.ctx.canvas, {data}=d.ctx.getImageData(0,0,w,h)
  return {w,h,rgb:(x,y)=>[...data.subarray((y*w+x)*4,(y*w+x)*4+3)]}
}
const tono=rgb=>rgb.map(v=>Number(v>127)).join('')
const textosDe=l=>imagen.componer[l.formato]({escena:l.escenas[0],linea:l,
  parametros:l.escenas[0].parametros,fps:l.fps},l.zona,recursos(l.fuente))
// Lo que ocupa cada texto, con su contorno o su placa.
const cajasDe=l=>Object.fromEntries(textosDe(l).map(t=>[t.id,t.rect??tinta(t,l.escenas[0],recursos(l.fuente))]))

// Sin el motor: la escala es la que cubre y el corrimiento centra la región en
// el espacio libre, hasta donde la foto alcanza.
function esperado([a,b],[x,y,w,h],[W,H],[cx,cy]) {
  const k=Math.max(W/a,H/b)
  const correr=(centro,medio,largo,total)=>Math.min(0,Math.max(total-largo,centro-medio))
  return {k,dx:correr(cx,(x+w/2)*k,a*k,W),dy:correr(cy,(y+h/2)*k,b*k,H)}
}

// Cada esquina tiene su color tres píxeles adentro y no lo tiene tres afuera: eso
// fija lugar y escala en los dos ejes. El contorno del cuadro no tiene fondo.
function comprobar({w,h,rgb},region,{k,dx,dy}) {
  esquinas(region).forEach(([x,y,sx,sy],i)=>{
    const color=Object.keys(COLORES)[i], X=dx+x*k, Y=dy+y*k
    const ver=(px,py)=>tono(rgb(Math.floor(px),Math.floor(py)))
    assert.equal(ver(X+3*sx,Y+3*sy),color,'adentro '+i)
    if (X-3*sx>=0 && X-3*sx<w) assert.notEqual(ver(X-3*sx,Y+3*sy),color,'afuera en x '+i)
    if (Y-3*sy>=0 && Y-3*sy<h) assert.notEqual(ver(X+3*sx,Y-3*sy),color,'afuera en y '+i)
  })
  const lleno=(x,y)=>assert.ok(Math.max(...rgb(x,y))>=170,'borde vacío en '+x+','+y)
  for (let x=0;x<w;x++) { lleno(x,0); lleno(x,h-1) }
  for (let y=0;y<h;y++) { lleno(0,y); lleno(w-1,y) }
}

for (const formato of Object.keys(MEDIDAS)) test(formato+': llena cubre sin deformar y la región se ve completa',async t=>{
  const {foto,revisar}=proyecto(t), [W,H]=MEDIDAS[formato]
  for (const [a,b] of [[3000,1000],[1000,3000],[W,H]])
    for (const [px,py] of [[.5,.5],[0,.5],[1,.5],[.5,0],[.5,1],[0,0],[1,1]]) {
      const region=[px*(a-240),py*(b-200),240,200]
      foto('foto',a,b,marcar(region))
      const [l]=await revisar({imagen:'foto',modo:'llena',proteger:fraccion(region,a,b)},{},
        sinMargen.filter(s=>s.formato===formato))
      comprobar(await cuadro(l),region,esperado([a,b],region,[W,H],[W/2,H/2]))
    }
})

test('la región queda centrada entre los textos de arriba y de abajo, igual en toda la escena',async t=>{
  const {foto,revisar}=proyecto(t), region=[400,1400,200,200]
  foto('foto',1000,3000,marcar(region))
  // La palabra se dice cuando el título ya se fue.
  const palabras={a:[{palabra:'uno',inicio:96000,fin:120000}]}
  for (const l of await revisar({imagen:'foto',modo:'llena',titulo:'Una casa',proteger:fraccion(region,1000,3000)},
    {voz:[{toma:'a',frase:'uno'}],ventana:144000,palabras})) {
    const {x0,x1,y0,y1}=ZONAS[l.formato], {titulo,'subtitulo-0':sub}=cajasDe(l)
    // La franja libre más alta de las tres.
    const [[c,d]]=[[y0,titulo.c],[titulo.d,sub.c],[sub.d,y1]].sort((p,q)=>q[1]-q[0]-p[1]+p[0])
    const e=esperado([1000,3000],region,MEDIDAS[l.formato],[(x0+x1)/2,(c+d)/2])
    const {desde}=textosDe(l)[1]
    assert.ok(desde>0)
    for (const f of [0,desde]) comprobar(await cuadro(l,f),region,e)
  }
})

test('con el título al centro usa la franja donde la región entra',async t=>{
  const {foto,revisar}=proyecto(t)
  for (const y of [500,1900]) {
    const region=[400,y,200,200]
    foto('foto',1000,3000,marcar(region))
    const [l]=await revisar({imagen:'foto',modo:'llena',titulo:'Una casa',lugar:'centro',
      proteger:fraccion(region,1000,3000)},{},salida('vertical'))
    const {c,d}=cajasDe(l).titulo, centro=y===500?(200+c)/2:(d+1440)/2
    comprobar(await cuadro(l),region,esperado([1000,3000],region,[1080,1920],[510,centro]))
  }
})

test('la región entra justo o con un píxel libre, y falla con uno de más',async t=>{
  const {foto,revisar}=proyecto(t)
  for (const [formato,[W,H]] of Object.entries(MEDIDAS)) {
    foto('foto',W,H,liso('#204060'))
    const {x0,y0,x1,y1}=ZONAS[formato], w=x1-x0, h=y1-y0
    const probar=(modo,r)=>revisar({imagen:'foto',modo,proteger:fraccion(r,W,H)},{},salida(formato))
    for (const modo of ['entera','llena']) {
      await probar(modo,[x0,y0,w,h])
      await probar(modo,[x0+1,y0+1,w-2,h-2])
      for (const [r,porcentaje] of [[[x0-1,y0,w,h],99],[[x0,y0-1,w,h],99],[[x0+1,y0,w,h],99],
        [[x0,y0+1,w,h],99],[[x0-50,y0,100,100],50],[[0,0,20,20],0]])
        await assert.rejects(probar(modo,r),({errores:[e,...mas]})=>{
          assert.deepEqual([mas.length,e.codigo,e.formato,e.porcentaje],[0,'REGION_FUERA',formato,porcentaje])
          for (const texto of [e.mensaje,e.ingles]) {
            assert.ok(texto.includes(porcentaje+(texto===e.ingles?'%':' %')) && texto.includes(formato))
            assert.equal(texto.includes('modo "entera"'),modo==='llena')
          }
          return true
        })
    }
    // Con lugar para correrse, manda el tamaño y no la posición en la foto.
    foto('ancha',4*W,H,liso('#204060'))
    const ancha=largo=>revisar({imagen:'ancha',modo:'llena',proteger:fraccion([W,y0,largo,50],4*W,H)},{},salida(formato))
    await ancha(w-1)
    await assert.rejects(ancha(w+1),{codigo:'REGION_FUERA'})
  }
})

// Los textos en su primer lugar, sin correrse por la región.
const quieto=Object.fromEntries(Object.entries(imagen.componer).map(([formato,f])=>
  [formato,Object.assign(({region,...p},...resto)=>f(p,...resto),{campos:f.campos})]))

test('cada texto que pisa la región falla en su cuadro, por un píxel de su contorno o su placa',async t=>{
  const {foto,revisar}=proyecto(t)
  const otros={voz:[{toma:'a',frase:'uno'}],ventana:144000,palabras:{a:[{palabra:'uno',inicio:96000,fin:120000}]},
    veredicto:{valor:'CIERTO',en:0.5}}
  for (const [formato,[W,H]] of Object.entries(MEDIDAS)) {
    foto('foto',W,H,liso('#204060'))
    const p={imagen:'foto',titulo:'Una casa'}
    const [l]=await revisar(p,otros,salida(formato))
    // El título llega creciendo a ese píxel en el cuadro 4, y el subtítulo sube hasta él en tres.
    for (const [id,abajo,fallos] of [['titulo',true,[['titulo',4]]],['subtitulo-0',false,[['subtitulo-0',63]]],
      ['sello',false,[['sello',15]]],['marcador-1',true,[['marcador-0',0],['marcador-1',15]]]])
      for (const modo of ['entera','llena']) {
        const {a,b,c,d}=cajasDe(l)[id]
        const probar=(entra,modulos)=>revisar({...p,modo,
          proteger:fraccion([(a+b)/2-5,abajo?d-entra:c-10+entra,10,10],W,H)},otros,salida(formato),modulos)
        const fijos={imagen:{...imagen,componer:quieto}}
        await probar(0,fijos)
        await assert.rejects(probar(1,fijos),({errores})=>{
          assert.deepEqual(errores.map(e=>[e.codigo,e.id,e.cuadro]),fallos.map(f=>['REGION_TAPADA',...f]))
          errores.forEach((e,i)=>{
            assert.ok(e.mensaje.includes(fallos[i].join(' cuadro ')))
            assert.ok(e.ingles.includes('Text ID '+fallos[i][0]+', Frame '+fallos[i][1]))
          })
          return true
        })
        // El título se corre solo. Los subtítulos van a una sola altura en todo el
        // video, y el marcador y el sello tienen su lugar: esos fallan.
        if (id==='titulo') await probar(1)
        else await assert.rejects(probar(1),{codigo:'REGION_TAPADA'})
      }
  }
})

test('cada formato hereda solo lo que era de su foto',async t=>{
  const {foto,revisar,imagenes}=proyecto(t)
  foto('roja',2000,2000,liso('#f00'))
  foto('azul',2000,2000,liso('#00f'))
  const centro={x:.45,y:.45,ancho:.1,alto:.1}, base={imagen:'roja',modo:'llena',proteger:centro}
  // En cada formato: el color del medio y si la foto llega a todos los bordes.
  async function ver(p) {
    const vistas={}
    for (const l of await revisar(p)) {
      const {w,h,rgb}=await cuadro(l)
      vistas[l.formato]=[tono(rgb(w/2,h/2)),[[0,h/2],[w/2,0]].every(q=>Math.max(...rgb(...q))>250)]
    }
    return vistas
  }
  const roja=['100',true], azul=['001',true]
  for (const [propio,distinto] of [['horizontal','vertical'],['vertical','horizontal']])
    for (const [p,visto] of [[{},roja],[{modo:'entera'},['100',false]],[{proteger:{...centro,x:.4}},roja],
      [{imagen:'azul'},['001',false]],[{imagen:'azul',modo:'llena',proteger:centro},azul],[{imagen:'roja'},roja]])
      assert.deepEqual(await ver({...base,[propio]:p}),{[propio]:visto,[distinto]:roja},JSON.stringify(p))
  const fallos=async p=>(await revisar(p).then(()=>assert.fail('pasó'),e=>e)).errores.map(e=>[e.codigo,e.formato])
  // La otra foto no trae la región; sin otra foto, la región sigue aunque cambie el modo.
  assert.deepEqual(await fallos({...base,horizontal:{imagen:'azul',modo:'llena'}}),[['REGION_FALTA','horizontal']])
  assert.deepEqual(await fallos({...base,proteger:{x:0,y:0,ancho:1,alto:1},vertical:{modo:'entera'},
    horizontal:{proteger:centro}}),[['REGION_FUERA','vertical']])

  // Solo se carga lo que usa alguna salida, y todo lo cargado entra en la huella.
  const dos={imagen:'roja',horizontal:{imagen:'azul'}}
  const [{huella,imagenes:usadas}]=await revisar(dos)
  assert.deepEqual(Object.keys(usadas).sort(),['azul','roja'])
  foto('azul',2000,2000,liso('#00e'))
  assert.notEqual((await revisar(dos))[0].huella,huella)
  delete imagenes.azul
  const [sola]=await revisar(dos,{},salida('vertical'))
  assert.deepEqual(Object.keys(sola.imagenes),['roja'])
  await assert.rejects(revisar(dos),e=>e.errores.length===1 && e.codigo==='IMAGEN_FALTA' &&
    /azul en horizontal/.test(e.message) && /Image azul — Image missing for horizontal\./.test(e.ingles))
})

test('ampliación de cada modo, regiones inválidas y errores juntos',async t=>{
  const {foto,revisar}=proyecto(t), proteger={x:.45,y:.45,ancho:.1,alto:.1}
  foto('justa',960,960,liso('#204060'))
  foto('chica',959,959,liso('#204060'))
  await revisar({imagen:'justa',modo:'llena',proteger})
  await revisar({imagen:'chica',proteger})
  await assert.rejects(revisar({imagen:'chica',modo:'llena',titulo:'W'.repeat(160)}),({errores})=>{
    assert.deepEqual(errores.map(e=>e.codigo.split('_')[0]),['IMAGEN','REGION','TEXTO','IMAGEN','REGION','TEXTO'])
    assert.match(errores[0].ingles,/959 × 959.*960 × 960/)
    assert.match(errores[1].mensaje,/REGION_FALTA chica en horizontal/)
    return true
  })
  for (const mal of [{x:-.01},{y:-.01},{ancho:0},{alto:0},{ancho:-.1},{x:.91},{y:.91}])
    for (const modo of ['entera','llena'])
      await assert.rejects(revisar({imagen:'justa',modo,proteger:{...proteger,...mal}}),({errores})=>{
        assert.deepEqual(errores.map(e=>[e.codigo,e.formato]),
          [['REGION_INVALIDA','horizontal'],['REGION_INVALIDA','vertical']])
        assert.match(errores[0].ingles,/inside the image and have a size/)
        return true
      })
})

test('la región se mide sobre la foto ya derecha',async t=>{
  const {guardar,revisar}=proyecto(t), region=[600,400,240,200]
  // Orientación 6: lo guardado se gira 90° a la derecha para verlo derecho.
  const c=createCanvas(3000,1000), ctx=c.getContext('2d')
  ctx.setTransform(0,-1,1,0,0,1000)
  marcar(region)(ctx,1000,3000)
  const jpeg=c.encodeSync('jpeg',98)
  const exif=Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000','hex')
  guardar('foto',Buffer.concat([jpeg.subarray(0,2),exif,jpeg.subarray(2)]))
  for (const l of await revisar({imagen:'foto',modo:'llena',proteger:fraccion(region,1000,3000)})) {
    const {x0,y0,x1,y1}=ZONAS[l.formato]
    comprobar(await cuadro(l),region,esperado([1000,3000],region,MEDIDAS[l.formato],[(x0+x1)/2,(y0+y1)/2]))
  }
})
