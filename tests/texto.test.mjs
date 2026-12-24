import test from 'node:test'
import assert from 'node:assert/strict'
import fc from 'fast-check'
import { setPriority } from 'node:os'
import { createCanvas } from '@napi-rs/canvas'
import { validar } from '../src/leer.mjs'
import { compilar } from '../src/compilar.mjs'
import { agrupar, clave } from '../src/subtitulos.mjs'
import { sintetizar } from '../src/audio.mjs'
import { dibujante } from '../src/lienzo.mjs'
import { tarjeta } from '../src/tarjeta.mjs'
import { COLORES } from '../src/formatos.mjs'
import { escribir } from '../src/texto.mjs'
import { hash } from '../scripts/reglas.mjs'
import { leer, EN_PRUEBA, salidaDe } from './comun.mjs'

setPriority(10)

const linea=(formato,d=leer(),opciones)=>compilar(d,{salida:salidaDe(formato,d),...opciones})

// El módulo de tarjetas con otro dibujo, o con su disposición retocada.
const conDibujo=dibujar=>({tarjeta:{...tarjeta,
  dibujar:(ctx,f,disposicion,resto)=>dibujar(ctx,f,disposicion,resto.escena,resto)}})
function conDisposicion(cambiar) {
  const componer=Object.fromEntries(Object.entries(tarjeta.componer).map(([formato,f])=>
    [formato,(...a)=>f(...a).map(cambiar)]))
  return {tarjeta:{...tarjeta,componer}}
}
const despues=extra=>conDibujo((ctx,f,disposicion,e,resto)=>{
  tarjeta.dibujar(ctx,f,disposicion,resto)
  extra(ctx,f,disposicion,e)
})
// Envuelve el dibujo del título con un estado propio del contexto.
const titulo=preparar=>conDibujo((ctx,f,disposicion,e)=>{
  for (const t of disposicion) {
    ctx.save()
    if (t.id==='texto') preparar(ctx)
    escribir(ctx,t,f,e)
    ctx.restore()
  }
})
const extra={id:'extra',desde:0,hasta:360,size:60,renglones:[{texto:'Extra',x:500,y:500}]}
const tituloDe=disposicion=>disposicion.find(t=>t.id==='texto')

async function falla(formato,modulos,error) {
  await linea(formato)
  await assert.rejects(()=>linea(formato,leer(),{modulos}),error)
}

for (const formato of EN_PRUEBA) test(formato+': texto que no está declarado o va por otro camino',async ()=>{
  await falla(formato,despues((ctx,f,d,e)=>escribir(ctx,extra,f,e)),/pregunta extra cuadro 0 TEXTO_SIN_DECLARAR/)
  // El mismo id con otra palabra.
  await falla(formato,conDibujo((ctx,f,d,e)=>{
    for (const t of d) escribir(ctx,t.id!=='texto' ? t :
      {...t,renglones:t.renglones.map(r=>({...r,texto:'Otra'}))},f,e)
  }),/texto cuadro 0 TEXTO_SIN_DECLARAR/)
  for (const pintar of [
    ctx=>ctx.fillText('suelto',500,500),
    ctx=>ctx.strokeText('suelto',500,500),
    // Un lienzo aparte, pegado después como imagen.
    ctx=>{
      const otro=createCanvas(200,100)
      otro.getContext('2d').fillText('suelto',10,50)
      ctx.drawImage(otro,500,500)
    },
    // La función del núcleo sobre otro lienzo.
    (ctx,f,d,e)=>escribir(createCanvas(10,10).getContext('2d'),tituloDe(d),f,e)
  ]) await falla(formato,despues(pintar),/TEXTO_POR_OTRO_CAMINO/)
  // Tampoco al componer.
  const componer={...tarjeta.componer,[formato]:(...a)=>{
    createCanvas(10,10).getContext('2d').fillText('previo',0,5)
    return tarjeta.componer[formato](...a)
  }}
  await falla(formato,{tarjeta:{...tarjeta,componer}},/"previo" TEXTO_POR_OTRO_CAMINO/)
  // Declarado y sin dibujar.
  await falla(formato,conDibujo((ctx,f,d,e)=>{
    for (const t of d) if (t.id!=='etiqueta') escribir(ctx,t,f,e)
  }),/pregunta etiqueta cuadro 0 TEXTO_NO_DIBUJADO/)
  await falla(formato,conDisposicion(t=>t.id==='etiqueta' ? {...t,id:'texto'} : t),/ID_DE_TEXTO/)
  // El chequeo devuelve el contexto como estaba.
  assert.ok(createCanvas(10,10).getContext('2d').fillText.toString().includes('native'))
})

for (const formato of EN_PRUEBA) test(formato+': la caja dibujada es la declarada',async ()=>{
  await falla(formato,titulo(ctx=>ctx.translate(3,0)),/pregunta texto cuadro 0 CAJA_DISTINTA/)
  await falla(formato,titulo(ctx=>ctx.translate(0,4000)),/texto cuadro 0 TEXTO_DESBORDA/)
  // Misma escala en los dos ejes, pero achicado.
  await falla(formato,titulo(ctx=>ctx.scale(0.9,0.9)),/TEXTO_DESBORDA|CAJA_DISTINTA/)
  await falla(formato,conDibujo((ctx,f,d,e)=>{
    for (const t of d) escribir(ctx,t.id!=='texto' ? t : {...t,size:t.size-4},f,e)
  }),/texto cuadro 0 CAJA_DISTINTA/)
  // Mover el texto desde dibujar tampoco cambia lo que se midió.
  await falla(formato,conDibujo((ctx,f,d,e,resto)=>{
    if (f===e.inicio) for (const r of tituloDe(d).renglones) r.x+=5
    tarjeta.dibujar(ctx,f,d,resto)
  }),/texto cuadro 0 CAJA_DISTINTA/)
})

for (const formato of EN_PRUEBA) test(formato+': la escala es la misma en los dos ejes',async ()=>{
  for (const preparar of [
    ctx=>ctx.scale(1,0.98),
    ctx=>ctx.scale(1.02,1),
    ctx=>ctx.transform(1,0,0.1,1,0,0),
    ctx=>ctx.scale(-1,1)
  ]) await falla(formato,titulo(preparar),/pregunta texto cuadro 0 ESCALA_DESPAREJA/)
})

// Una capa opaca sobre la parte izquierda del título, en esa proporción.
const tapar=parte=>despues((ctx,f,d)=>{
  const t=tituloDe(d)
  const medir=createCanvas(1,1).getContext('2d')
  medir.font=t.size+'px '+t.familia
  const ancho=Math.max(...t.renglones.map(r=>medir.measureText(r.texto).width))
  const x=t.renglones[0].x-ancho/2, y=t.renglones[0].y-t.size*0.8
  ctx.fillStyle=COLORES.fondo
  ctx.fillRect(x,y,ancho*parte,t.renglones.at(-1).y-y+t.size/2)
})

for (const formato of EN_PRUEBA) test(formato+': un texto tapado no compila',async ()=>{
  await falla(formato,tapar(1),/pregunta texto cuadro 89 TEXTO_NO_SE_VE cambia el 0 %/)
  await falla(formato,tapar(0.5),/texto cuadro 89 TEXTO_NO_SE_VE cambia el [45]\d %/)
  // Apenas rozado sigue pasando.
  await linea(formato,leer(),{modulos:tapar(0.02)})
  await falla(formato,titulo(ctx=>ctx.globalAlpha=0.1),/TEXTO_NO_SE_VE/)
})

// Un punto del camino entre el color del contorno, que rodea la letra, y el de la tinta.
const entre=q=>'#'+[1,3,5].map(i=>{
  const [a,b]=[COLORES.contorno,COLORES.texto].map(c=>parseInt(c.slice(i,i+2),16))
  return Math.round(a+(b-a)*q).toString(16).padStart(2,'0')
}).join('')

for (const formato of EN_PRUEBA) test(formato+': un texto casi del color de su contorno no compila',async ()=>{
  const color=(id,c)=>conDisposicion(t=>t.id===id ? {...t,color:c} : t)
  for (const q of [0,0.03,0.2])
    await falla(formato,color('texto',entre(q)),/pregunta texto cuadro 89 TEXTO_NO_SE_VE cambia el 0 %/)
  // Apagado pero legible sí pasa.
  await linea(formato,leer(),{modulos:color('texto',entre(0.35))})
  // El sello se mide contra su propio fondo, no contra el de la escena.
  await falla(formato,color('sello',COLORES.resaltado),/respuesta sello cuadro \d+ TEXTO_NO_SE_VE/)
})

// La demo con subtítulos agrupados en sus dos escenas.
function agrupada(primera={palabras:3},segunda=primera) {
  const d=leer()
  d.escenas[0].subtitulos=primera
  d.escenas[1].subtitulos=segunda
  return d
}
const textos=l=>l.escenas.map(e=>e.subtitulos.map(s=>s.texto))

test('los grupos y sus tiempos son idénticos en los dos formatos',async ()=>{
  const d=agrupada({palabras:3,enfasis:['cuadrado','LADOS']},{palabras:4,renglones:3,enfasis:['cierto']})
  const [a,b]=[await linea(EN_PRUEBA[0],d),await linea(EN_PRUEBA[1],d)]
  assert.deepEqual(b.escenas.map(e=>e.subtitulos),a.escenas.map(e=>e.subtitulos))
  assert.deepEqual(textos(a),[['Un cuadrado tiene','cuatro lados'],['Es cierto','los cuatro son iguales','cierto']])
  assert.deepEqual(a.escenas[0].subtitulos.map(s=>[s.inicio,s.fin]),[[30,108],[108,168]])
  // Cada grupo queda hasta el que sigue; el último, 0,4 s después de su voz.
  // La palabra clave se destaca mientras se dice.
  assert.deepEqual(a.escenas[0].subtitulos[0].enfasis,[{palabra:1,inicio:54,fin:75}])
  assert.deepEqual(a.escenas[1].subtitulos.map(s=>s.enfasis.map(v=>v.palabra)),[[1],[],[0]])
  // La voz, y con ella la mezcla, no cambia al agrupar.
  const suelta=await linea('horizontal')
  assert.equal(hash(sintetizar(a)),hash(sintetizar(suelta)))
  assert.deepEqual(a.eventos,suelta.eventos)
  // Un máximo distinto sí cambia los grupos.
  assert.notDeepEqual(textos(await linea('vertical',agrupada())),textos(b))
})

test('el grupo se corta en las pausas y nunca cruza de escena',async ()=>{
  // Los huecos de la primera toma son de 14400 muestras; los de la segunda, de 9600 a 24000.
  assert.deepEqual(textos(await linea('horizontal',agrupada({palabras:20,pausa:14400})))[0],
    ['Un','cuadrado','tiene','cuatro','lados'])
  const grupos=textos(await linea('horizontal',agrupada({palabras:4,pausa:14401})))
  assert.deepEqual(grupos[0],['Un cuadrado tiene','cuatro lados'])
  assert.ok(grupos.flat().every(t=>t.split(' ').length<=4))
  // Sin decir otra cosa, corta a los 0,4 s.
  assert.deepEqual(textos(await linea('horizontal',agrupada({palabras:20}))),
    [['Un cuadrado tiene cuatro lados'],['Es cierto','los cuatro son iguales','cierto']])
  const l=await linea('horizontal',agrupada({palabras:20,pausa:480000}))
  for (const e of l.escenas) assert.ok(e.subtitulos.every(s=>s.inicio>=e.inicio && s.fin<=e.fin))
  assert.deepEqual(textos(l).map(e=>e.length),[1,1])
})

test('cada palabra queda una sola vez y en orden',()=>{
  const lista=fc.array(fc.record({silencio:fc.integer({min:0,max:40000}),largo:fc.integer({min:1,max:40000})}),{minLength:1})
  fc.assert(fc.property(lista,fc.integer({min:1,max:8}),fc.integer({min:0,max:30000}),(crudas,palabras,pausa)=>{
    let fin=0
    const dichas=crudas.map((c,i)=>({palabra:'p'+i,inicio:fin+c.silencio,fin:fin+=c.silencio+c.largo}))
    const grupos=agrupar(dichas,{palabras,pausa})
    assert.deepEqual(grupos.flat(),dichas)
    for (const g of grupos) {
      assert.ok(g.length>0 && g.length<=palabras)
      assert.ok(g.every((p,i)=>!i || p.inicio-g[i-1].fin<pausa))
    }
  }),{seed:17})
})

// Los bloques escritos a mano de las dos escenas del ejemplo.
const escritos=()=>[
  {bloques:[{texto:'Un cuadrado',inicio:40000,fin:120000},{texto:'tiene cuatro lados',inicio:130000,fin:260000}],
    enfasis:['cuadrado']},
  {bloques:[{texto:'Es cierto',inicio:0,fin:70000},{texto:'los cuatro son iguales',inicio:80000,fin:230000},
    {texto:'cierto',inicio:240000,fin:268800}]}
]

for (const formato of EN_PRUEBA) test(formato+': bloques escritos con sus tiempos',async ()=>{
  const l=await linea(formato,agrupada(...escritos()))
  assert.deepEqual(l.escenas[0].subtitulos.map(s=>[s.texto,s.inicio,s.fin]),
    [['Un cuadrado',25,75],['tiene cuatro lados',81,163]])
  assert.deepEqual(l.escenas[0].subtitulos[0].enfasis,[{palabra:1,inicio:54,fin:75}])
  const {palabras,fuente,huella,...datos}=agrupada(...escritos())
  validar(datos,palabras)
  for (const [cambiar,error] of [
    [b=>b[1].texto='cuadrado tiene cuatro lados',/pregunta BLOQUES_NO_COINCIDEN palabra 3: se esperaba "tiene" y dice "cuadrado"/],
    [b=>b[1].texto='tiene lados',/palabra 4: se esperaba "cuatro" y dice "lados"/],
    [b=>b[1].texto='tiene cuatro',/palabra 5: se esperaba "lados" y dice ""/],
    [b=>b[1].texto+=' lados',/palabra 6: se esperaba "" y dice "lados"/],
    [b=>b[1].texto='cuatro tiene lados',/BLOQUES_NO_COINCIDEN/],
    [b=>b.pop(),/BLOQUES_NO_COINCIDEN/],
    [b=>b[1].inicio=110000,/bloque 2 tiempos desordenados/],
    [b=>b[1].fin=300000,/EVENTO_FUERA_DE_ESCENA/],
    [b=>{b[0].fin=80000; b[0].inicio=75000},/cuadrado ENFASIS_FUERA_DE_BLOQUE/]
  ]) {
    const d=agrupada(...escritos())
    cambiar(d.escenas[0].subtitulos.bloques)
    await assert.rejects(()=>linea(formato,d),error)
  }
})

test('sin tiempos por palabra valen los bloques, no el énfasis',async ()=>{
  const d=agrupada(...escritos())
  d.palabras.lado=[{palabra:d.escenas[0].voz[0].frase,inicio:48000,fin:249600}]
  delete d.escenas[0].subtitulos.enfasis
  assert.equal((await linea('vertical',d)).escenas[0].subtitulos.length,2)
  d.escenas[0].subtitulos.enfasis=['cuadrado']
  await assert.rejects(()=>linea('vertical',d),/pregunta cuadrado ENFASIS_SIN_TIEMPO/)
})

test('esquema de los subtítulos',async ()=>{
  for (const [config,error] of [
    [{},/anyOf/],
    [{palabras:0},/>= 1/],
    [{palabras:3,renglones:9},/<= 4/],
    [{palabras:3,extra:1},/additional/],
    [{palabras:3,bloques:[]},/anyOf/],
    [{bloques:[{texto:'Un'}]},/inicio/]
  ]) {
    const {palabras,fuente,huella,...datos}=agrupada(config)
    assert.throws(()=>validar(datos,palabras),error)
  }
  await assert.rejects(()=>linea('horizontal',agrupada({palabras:3,enfasis:['triángulo']})),
    /pregunta triángulo ENFASIS_NO_ENCONTRADO/)
})

// Un bloque escrito de palabras largas, para que no alcancen los renglones. Los
// automáticos no sirven: se cortan en menos palabras hasta que entran.
function largas(renglones,length=20) {
  const lado=Array.from({length},(_,i)=>({palabra:'extraordinario',inicio:i*12000,fin:i*12000+9600}))
  const frase=lado.map(p=>p.palabra).join(' ')
  const d=agrupada({renglones,bloques:[{texto:frase,inicio:0,fin:length*12000}]},{palabras:2})
  d.palabras.lado=lado
  d.escenas[0].voz[0].frase=frase
  return d
}

for (const formato of EN_PRUEBA) test(formato+': un bloque que no entra',async ()=>{
  await linea(formato,largas(2,3))
  await assert.rejects(()=>linea(formato,largas(1)),
    /pregunta subtitulo-0 cuadro 0 BLOQUE_NO_ENTRA \d+ renglones, máximo 1/)
  await assert.rejects(()=>linea(formato,largas(2)),/subtitulo-0 cuadro 0 BLOQUE_NO_ENTRA \d+ renglones, máximo 2/)
  const palabra=agrupada({palabras:1})
  palabra.escenas[0].voz[0].frase=palabra.escenas[0].voz[0].frase.replace('cuadrado','W'.repeat(60))
  palabra.palabras.lado[1].palabra='W'.repeat(60)
  await assert.rejects(()=>linea(formato,palabra),/subtitulo-1 cuadro \d+ TEXTO_DESBORDA/)
})

for (const formato of EN_PRUEBA) test(formato+': la palabra destacada cambia de color y tiene que verse',async ()=>{
  const d=agrupada({palabras:3,enfasis:['cuadrado']},{palabras:3})
  // El rótulo lleva el mismo color: sin él, lo destacado es solo la palabra.
  delete d.escenas[0].parametros.rotulo
  const l=await linea(formato,d)
  const [marca]=l.escenas[0].subtitulos[0].enfasis
  const destacados=f=>{
    const rgba=dibujante(l).dibujar(f).data()
    const [r,g,b]=[1,3,5].map(i=>parseInt(COLORES.resaltado.slice(i,i+2),16))
    let n=0
    for (let i=0;i<rgba.length;i+=4) if (rgba[i]===r && rgba[i+1]===g && rgba[i+2]===b) n++
    return n
  }
  assert.equal(destacados(marca.inicio-1),0)
  assert.ok(destacados(marca.inicio)>100 && destacados(marca.fin-1)>100)
  assert.equal(destacados(marca.fin),0)
  const apagado=conDisposicion(t=>t.destacado ? {...t,destacado:entre(0.03)} : t)
  await assert.rejects(()=>linea(formato,d,{modulos:apagado}),/subtitulo-0 cuadro 68 TEXTO_NO_SE_VE/)
})

// La demo con la primera entrada de la toma cambiada y la frase ajustada.
function primeraEntrada(entrada,config) {
  const d=agrupada(config,{palabras:3})
  d.palabras.lado[0].palabra=entrada
  d.escenas[0].voz[0].frase=d.palabras.lado.map(p=>p.palabra).join(' ')
  return d
}
// Las palabras destacadas de la primera escena, tal como las parte la composición.
async function destacadas(formato,d) {
  const l=await linea(formato,d)
  return l.escenas[0].subtitulos.flatMap(s=>s.enfasis.map(v=>s.texto.split(' ')[v.palabra]))
}

for (const formato of EN_PRUEBA) test(formato+': con una entrada de varias palabras se destaca la pedida',async ()=>{
  const pedir=async (...enfasis)=>await destacadas(formato,primeraEntrada('Un gran',{palabras:3,enfasis}))
  assert.deepEqual(await pedir('cuadrado'),['cuadrado'])
  assert.deepEqual(await pedir('gran'),['gran'])
  // La entrada entera destaca todas sus palabras.
  assert.deepEqual(await pedir('un gran'),['Un','gran'])
  // Lo pintado es lo pedido: el trozo de otro color es esa palabra.
  const guion=primeraEntrada('Un gran',{palabras:3,enfasis:['cuadrado']})
  delete guion.escenas[0].parametros.rotulo
  const l=await linea(formato,guion)
  const pintados=[]
  const d=dibujante(l), pintar=d.ctx.fillText.bind(d.ctx)
  d.ctx.fillText=(s,x,y)=>{ if (d.ctx.fillStyle===COLORES.resaltado.toLowerCase()) pintados.push(s); pintar(s,x,y) }
  d.dibujar(l.escenas[0].subtitulos[0].enfasis[0].inicio)
  assert.deepEqual(pintados,['cuadrado'])
  // En bloques escritos, la entrada tiene que caber en el suyo para saber cuándo se dice.
  const escrito=enfasis=>primeraEntrada('Un gran',
    {bloques:[{texto:'Un gran cuadrado',inicio:40000,fin:120000},{texto:'tiene cuatro lados',inicio:130000,fin:260000}],enfasis})
  assert.deepEqual(await destacadas(formato,escrito(['cuadrado','un gran'])),['Un','gran','cuadrado'])
})

for (const formato of EN_PRUEBA) test(formato+': los espacios de más en una entrada no cambian nada',async ()=>{
  const limpia=await linea(formato,agrupada({palabras:3,enfasis:['un']},{palabras:3}))
  for (const entrada of ['Un ',' Un','\tUn\n']) {
    const d=primeraEntrada(entrada,{palabras:3,enfasis:['un']})
    assert.deepEqual((await linea(formato,d)).escenas[0].subtitulos,limpia.escenas[0].subtitulos)
    const {fuente,huella,palabras,...datos}=d
    validar(datos,palabras)
    // También sin tocar la frase, y sin configurar los subtítulos.
    datos.escenas[0].voz[0].frase=leer().escenas[0].voz[0].frase
    validar(datos,palabras)
    delete d.escenas[0].subtitulos
    assert.equal((await linea(formato,d)).escenas[0].subtitulos[0].texto,'Un cuadrado tiene')
  }
  // Un renglón sin tinta se rechaza con un error propio.
  const vacio=conDisposicion(t=>t.id==='etiqueta' ? {...t,renglones:[{...t.renglones[0],texto:''}]} : t)
  await falla(formato,vacio,/pregunta etiqueta cuadro \d+ TEXTO_NO_SE_VE/)
})

for (const formato of EN_PRUEBA) test(formato+': el título respeta el máximo de renglones del formato',async ()=>{
  const conTitulo=n=>{
    const d=leer()
    d.escenas[0].parametros.texto=Array(n).fill('Cuadrilátero').join(' ')
    return d
  }
  // En horizontal entran dos palabras por renglón, en vertical una.
  if (formato==='horizontal') {
    await linea(formato,conTitulo(6))
    return await assert.rejects(()=>linea(formato,conTitulo(7)),/pregunta texto cuadro 0 BLOQUE_NO_ENTRA 4 renglones, máximo 3/)
  }
  await linea(formato,conTitulo(4))
  await assert.rejects(()=>linea(formato,conTitulo(5)),/pregunta texto cuadro 0 BLOQUE_NO_ENTRA 5 renglones, máximo 4/)
})

test('costo del chequeo de la demo horizontal completa',async ()=>{
  const d=leer()
  const inicio=performance.now()
  await linea('horizontal',d)
  console.log('Chequeo horizontal (ms)',Math.round(performance.now()-inicio))
})

test('C++ y C# se destacan por separado',async ()=>{
  const d=agrupada({palabras:2,enfasis:['C++']},{palabras:2})
  d.palabras.lado=[{palabra:'C++',inicio:48000,fin:72000},{palabra:'C#',inicio:86400,fin:120000}]
  d.escenas[0].voz[0].frase='C++ C#'
  const [bloque]=(await linea('horizontal',d)).escenas[0].subtitulos
  assert.deepEqual(bloque.enfasis,[{palabra:0,inicio:30,fin:45}])
})

for (const [en,primera,ultima,f] of [
  ...['Cierto','cierto.','¿cierto?'].map(p=>['@cierto$','cierto',p,330]),
  ['@sí$','sí','SI\u0301',330],
  ["@'C++'#2+0.3",'C++','C++',339],
  ["@'C#'$",'C++','C#',330],
  ["@'-2'",'2','-2',330]
]) test('ancla '+en+' con '+ultima,async ()=>{
  const d=leer(), e=d.escenas[1], toma=d.palabras[e.voz[0].toma]
  toma[1].palabra=primera
  toma.at(-1).palabra=ultima
  e.voz[0].frase=toma.map(p=>p.palabra).join(' ')
  e.veredicto.en=en
  const {palabras,fuente,huella,...datos}=d
  validar(datos,palabras)
  assert.equal((await linea('horizontal',d)).eventos[0].cuadro,f)
})

for (const modo of ['tapa','transparencia',30,45,330]) test('visibilidad temporal '+modo,async ()=>{
  const d=leer()
  if (typeof modo==='string') {
    d.escenas[0].ventana=144000
    d.escenas[0].recortarVoz=true
  }
  const modulos=conDibujo((ctx,f,disposicion,e)=>{
    const ocultar=typeof modo==='string' ? f<90 && f!==44 : f===modo
    // La tapa va sobre el título y debajo de lo demás.
    for (const t of disposicion.toSorted((a,b)=>(b.id==='texto')-(a.id==='texto'))) {
      ctx.save()
      if (ocultar && t.id==='texto' && modo==='transparencia') ctx.globalAlpha=0
      escribir(ctx,t,f,e)
      ctx.restore()
      if (ocultar && t.id==='texto' && modo!=='transparencia') {
        ctx.fillStyle=COLORES.fondo
        ctx.fillRect(0,350,1920,380)
      }
    }
  })
  await linea('horizontal',d)
  await assert.rejects(()=>linea('horizontal',d,{modulos}),/texto cuadro \d+ TEXTO_NO_SE_VE/)
})

test('los signos distintivos sobreviven a las comillas y la puntuación',()=>{
  for (const p of ['c++','c#','20%','$2','a&','@a','-2'])
    assert.equal(clave('¿(«'+p.toUpperCase()+'»)…?'),p)
  assert.equal(clave('¡SI\u0301!'),'sí')
  const {palabras,fuente,huella,...datos}=leer()
  for (const en of ['@C++',"@'C#","@'2'#0","@'C++'+"]) {
    datos.escenas[1].veredicto.en=en
    assert.throws(()=>validar(datos,palabras),/comillas simples/)
  }
})

test('bordes de frase, puntos distintivos y puntuación sola',async ()=>{
  assert.equal(clave('« Cierto »'),'cierto')
  assert.equal(clave('...pero'),'pero')
  assert.notEqual(clave('.5'),clave('5'))
  assert.notEqual(clave('.NET'),clave('NET'))
  const d=leer()
  d.escenas[1].veredicto.en="@'...'"
  await assert.rejects(()=>linea('horizontal',d),/ANCLA_INVALIDA/)
  await assert.rejects(()=>linea('horizontal',agrupada({palabras:3,enfasis:['¿?']})),/ENFASIS_INVALIDO/)
})

test('una raya sola es puntuación y lo distintivo sigue distinto',async ()=>{
  for (const p of ['—','–','-','― —','*','¿—?']) assert.equal(clave(p),'')
  for (const [a,b] of [['.5','5'],['.NET','NET'],['C++','C#'],['-2','2']]) assert.notEqual(clave(a),clave(b))
  for (const p of ['#','%','&','@','+','$']) assert.equal(clave(p),p)
  const d=leer()
  d.escenas[1].veredicto.en="@'—'"
  await assert.rejects(()=>linea('horizontal',d),/ANCLA_INVALIDA/)
  await assert.rejects(()=>linea('horizontal',agrupada({palabras:3,enfasis:['—']})),/ENFASIS_INVALIDO/)
})
