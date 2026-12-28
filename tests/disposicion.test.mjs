// Dónde y cuándo se ve cada texto sin configurar nada: el título se va antes del
// primer subtítulo, los subtítulos van a una sola altura y no repiten el número.
// Dibuja cuadros y no renderiza.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { mkdtempSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority,tmpdir } from 'node:os'
import { join } from 'node:path'
import { chequear } from '../src/index.mjs'
import { errorTexto } from '../src/errores.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { proceso } from '../src/proceso.mjs'
import { medidor, tinta } from '../src/rotulos.mjs'
import { recursos } from '../src/texto.mjs'
import { automaticos } from '../src/subtitulos.mjs'
import { FORMATOS } from '../src/formatos.mjs'
import { FPS } from '../src/reloj.mjs'
import { EN_PRUEBA } from './comun.mjs'

setPriority(10)

const dir=mkdtempSync(join(tmpdir(),'disposicion-'))
test.after(()=>rmSync(dir,{recursive:true,force:true}))
const imagenes={foto:join(dir,'foto.png'),alta:join(dir,'alta.png')}
for (const [ruta,w,h] of [[imagenes.foto,1920,1080],[imagenes.alta,1080,1920]]) {
  const lienzo=createCanvas(w,h), g=lienzo.getContext('2d')
  g.fillStyle='#777'
  g.fillRect(0,0,w,h)
  writeFileSync(ruta,lienzo.encodeSync('png'))
}
const clips={clip:join(dir,'clip.mp4')}
test.before(()=>proceso('clip',['-y','-v','error','-f','lavfi','-i','color=gray:size=1920x1080:rate=30','-t','8',
  '-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p',clips.clip]))

const ZONAS={vertical:{arriba:288,derecha:192,abajo:480,izquierda:120},horizontal:{arriba:54,derecha:96,abajo:54,izquierda:96}}
// Cada palabra dura 0,3 s y va pegada a la que sigue; después de una frase, 0,3 s más.
function decir(frase) {
  let t=4800
  return frase.split(' ').map(palabra=>{
    const p={palabra,inicio:t,fin:t+14400}
    t+=/[.?!]$/.test(palabra) ? 28800 : 14400
    return p
  })
}
async function revisar(escenas,{formato='vertical',fps=30,idioma='es',estilo,total=0,zona=ZONAS[formato],modulos=MODULOS}={}) {
  const palabras={}, avisos=[]
  const lista=escenas.map(({frase,tomas=frase ? [frase] : [],...e},i)=>{
    const voz=tomas.map((frase,k)=>{ const toma='t'+i+(k ? '-'+k : ''); palabras[toma]=decir(frase); return {toma,frase} })
    return {id:'e'+i,anim:'imagen',voz,...e,
      parametros:{...(e.parametros?.clip || e.anim==='tarjeta' ? {} : {imagen:'foto'}),...e.parametros}}
  })
  const [linea]=await chequear({version:1,fps,idioma,total,...(estilo && {estilo}),
    salidas:[{id:formato,formato,zonas:[{nombre:'z',...zona}]}],escenas:lista},
  {palabras,imagenes,clips,modulos,alAvisar:a=>{ avisos.push(a) }})
  const rec=recursos(linea.fuente)
  // Con el mismo recorrido que el motor: sin la región, que solo mueve al bloque.
  const textos=linea.escenas.map(e=>modulos[e.anim].componer[formato]({escena:e,parametros:e.parametros,fps,linea},linea.zona,rec))
  return {linea,avisos:avisos.filter(a=>a.codigo!=='VERSION_NO_PROBADA'),rec,textos,
    caja:(t,i=0)=>t.rect??tinta(t,linea.escenas[i],rec)}
}
const subtitulos=({linea},i=0)=>linea.escenas[i].subtitulos.map(s=>s.texto)
const de=(r,id,i=0)=>r.textos[i].find(t=>t.id===id)

for (const formato of EN_PRUEBA) for (const fondo of [{imagen:'foto'},{clip:'clip',modo:'llena'}])
  test(formato+': el título sobre '+Object.keys(fondo)[0]+' entra con la escena y se va cuando empieza la frase que sigue',async()=>{
    // Leer el clip es lo lento: en horizontal alcanza con un fps.
    for (const fps of fondo.clip && formato==='horizontal' ? [30] : FPS) {
      const r=await revisar([{frase:'Millones de grados hoy. Esta nave voló.',
        parametros:{...fondo,titulo:'Esta: millones de grados hoy'}}],{formato,fps})
      const [e]=r.linea.escenas, titulo=de(r,'titulo'), empieza=Math.round((4800+4*14400+14400)*fps/48000)
      assert.deepEqual([titulo.desde,titulo.hasta],[e.inicio,empieza],fps+' fps')
      // El primer subtítulo entra en el cuadro en que se va el título, con la frase entera.
      assert.deepEqual([e.subtitulos[0].inicio,e.subtitulos[0].texto.split(' ')[0]],[empieza,'Esta'])
      // El texto va centrado en el cuadro: con una zona más ancha de un lado (120 y 192) el
      // ancho útil es el del lado angosto dos veces, 696 px y no 768, y el título baja de 104.
      assert.equal(titulo.size,{vertical:102,horizontal:92}[formato])
      // Sobre un fondo que cubre el cuadro va arriba de la zona. Una foto apaisada entera no
      // lo cubre: el título va pegado a ella, a 60 px, y no sobre su borde.
      const [{caja:foto,relleno}]=r.linea.composicion.escenas[0].imagenes, {c,d}=r.caja(titulo)
      assert.equal(relleno,!fondo.clip && formato==='vertical')
      if (!relleno) assert.ok(Math.abs(c-r.linea.zona.y0)<=2,String(c))
      else assert.ok(c>=r.linea.zona.y0 && Math.abs(c-(foto.y+foto.alto+60))<=1 || Math.abs(foto.y-60-d)<=1,[c,d,foto.y,foto.alto].join(' '))
      assert.deepEqual(r.avisos,[])
    }
  })

test('si la frase no termina, el título dura hasta 2 s y nunca menos de 1 s',async()=>{
  const larga='El escudo protege a los instrumentos del calor porque refleja casi toda la luz del Sol'
  for (const fps of FPS) {
    // El título dice todo lo que suena: se va con la última palabra que empieza antes de los 2 s.
    const todo=await revisar([{frase:larga,parametros:{titulo:larga.split(' ').slice(0,8).join(' ')}}],{fps})
    assert.equal(de(todo,'titulo').hasta,Math.round((4800+6*14400)*fps/48000))
    assert.equal(subtitulos(todo).join(' '),larga.split(' ').slice(6).join(' '))
    assert.deepEqual(todo.avisos,[])
    // Una frase de una palabra no se lo lleva antes de tiempo.
    const breve=await revisar([{frase:'No. '+larga,parametros:{titulo:'No'}}],{fps})
    assert.ok(de(breve,'titulo').hasta>=fps && de(breve,'titulo').hasta<=2*fps)
    // Sin voz también se va a los 2 s; en una escena más corta, con ella.
    for (const [ventana,hasta] of [[192000,2*fps],[72000,1.5*fps]])
      assert.equal(de(await revisar([{ventana,parametros:{titulo:'No'}}],{fps}),'titulo').hasta,Math.round(hasta))
  }
})

test('un título que dice entera la frase que suena se queda hasta que termina, hasta el doble',async()=>{
  // Diez palabras de 0,3 s: la frase termina a los 3,1 s, pasados los 2 s del título.
  const frase='Esta nave tocó el Sol de cerca y no ardió. Después siguió su viaje.', suya=frase.split('. ')[0]
  const cuadro=i=>Math.round((4800+i*14400+(i>9 ? 14400 : 0))*30/48000)
  // Se va cuando la voz termina «ardió.», sin esperar a la frase que sigue.
  const termina=i=>Math.round((4800+(i+1)*14400)*30/48000)
  const entera=await revisar([{frase,parametros:{titulo:suya}}])
  assert.deepEqual([de(entera,'titulo').hasta,subtitulos(entera).join(' '),entera.avisos],[termina(9),'Después siguió su viaje.',[]])
  // Con una palabra menos en el título no la dice entera: se va a los 2 s, como siempre.
  const parte=await revisar([{frase,parametros:{titulo:suya.split(' ').slice(0,9).join(' ')}}])
  assert.deepEqual([de(parte,'titulo').hasta,subtitulos(parte)[0].split(' ')[0]],[cuadro(6),'cerca'])
  // Una frase que pasa del doble tampoco: el título no se queda más de 4 s.
  const eterna=suya.replace('.','')+' ni se rompió en todo el viaje.'
  assert.equal(de(await revisar([{frase:eterna,parametros:{titulo:eterna}}]),'titulo').hasta,cuadro(6))
  // Y con dura más corto, el doble es de eso.
  assert.equal(de(await revisar([{frase,parametros:{titulo:suya}}],{estilo:{titulo:{dura:1.5}}}),'titulo').hasta<=45,true)
})

test('lo que se dice con el título en pantalla y no está en él se avisa',async()=>{
  const frase='El pulpo tiene tres corazones azules. Dos llevan sangre.'
  const con=async(titulo,mas)=>(await revisar([{frase,parametros:{titulo},...mas}])).avisos.map(a=>[a.codigo,a.ingles.match(/“(.*)”/)?.[1]])
  assert.deepEqual(await con('¡EL PULPO TIENE 3 CORAZONES AZULES!'),[])
  // Un símbolo que la voz dice y el título no muestra también cuenta: se va justo antes.
  const simbolo=await revisar([{frase:'El pulpo tiene 3% corazones azules.',parametros:{titulo:'El pulpo tiene 3 corazones azules'}}])
  assert.deepEqual([de(simbolo,'titulo').hasta,subtitulos(simbolo).join(' '),simbolo.avisos],[30,'3% corazones azules.',[]])
  // Se va antes de la primera palabra que el título no trae, si alcanza a leerse.
  const larga=frase.replace('azules. Dos','azules que')
  const antes=await revisar([{frase:larga,parametros:{titulo:'El pulpo tiene tres'}}])
  assert.deepEqual([de(antes,'titulo').hasta,subtitulos(antes)[0].split(' ')[0],antes.avisos],[39,'corazones',[]])
  assert.deepEqual(await con('Tres corazones'),[['VOZ_SIN_SUBTITULO',frase.split(' Dos')[0]]])
})

for (const formato of EN_PRUEBA) test(formato+': si el título y los subtítulos se ven a la vez, no se pisan',async()=>{
  const frase='Hoy la nave gira tres veces alrededor del planeta más lejano de todos', dos='Una nave que nadie esperaba ver tan cerca de este planeta'
  for (const titulo of ['Otra cosa',dos]) for (const lugar of ['arriba','centro','abajo']) for (const tamano of ['chico','grande']) {
    const r=await revisar([{frase,parametros:{titulo,lugar}}],{formato,estilo:{tamano}}), t=de(r,'titulo'), nombre=[titulo,lugar,tamano].join()
    const juntos=r.textos[0].filter(s=>s!==t && s.desde<t.hasta && s.hasta>t.desde)
    assert.ok(juntos.length>0 && subtitulos(r).join(' ')===frase,nombre)
    assert.deepEqual(r.avisos.map(a=>a.codigo),['VOZ_SIN_SUBTITULO'],nombre)
    for (const s of juntos) assert.ok(r.caja(t).d<=r.caja(s).c || r.caja(s).d<=r.caja(t).c,nombre)
  }
})

test('estilo.titulo.dura cambia cuánto queda y «escena» lo deja con los subtítulos, con un aviso',async()=>{
  const escena={frase:'Tres corazones laten a la vez dentro de un pulpo que nada muy despacio',parametros:{titulo:'Tres corazones laten a la vez dentro de un pulpo que'}}
  const con=dura=>revisar([escena],{estilo:{titulo:{dura}}})
  assert.equal(de(await con(3),'titulo').hasta,Math.round((4800+9*14400)*30/48000))
  const fija=await con('escena'), [e]=fija.linea.escenas
  assert.equal(de(fija,'titulo').hasta,e.fin)
  assert.equal(subtitulos(fija).join(' '),escena.frase)
  assert.deepEqual(fija.avisos.map(a=>a.codigo),['TITULO_CON_SUBTITULOS'])
  const cajas=fija.textos[0].filter(t=>t.id.startsWith('subtitulo-')).map(t=>fija.caja(t))
  assert.ok(cajas.every(c=>c.c>fija.caja(de(fija,'titulo')).d))
  for (const dura of [0.4,61,'siempre']) await assert.rejects(con(dura),{codigo:/./})
})

test('los bloques con tiempos escritos a mano se respetan enteros',async()=>{
  const frase='Tres corazones laten a la vez. Uno para.', palabras=frase.split(' ')
  const bloque=(a,b,inicio,fin)=>({texto:palabras.slice(a,b).join(' '),inicio,fin})
  const con=(bloques,extra)=>revisar([{frase,parametros:{titulo:'Otra cosa'},subtitulos:{bloques},...extra}])
  const tarde=await con([bloque(0,6,60000,96000),bloque(6,8,96000,124800)])
  assert.deepEqual(tarde.linea.escenas[0].subtitulos.map(s=>[s.inicio,s.fin]),[[38,60],[60,78]])
  assert.equal(de(tarde,'titulo').hasta,38)
  assert.deepEqual(tarde.avisos.map(a=>a.codigo),[])
  // Si el primero entra enseguida, el título no se sacrifica: conviven y se avisa.
  const pronto=await con([bloque(0,6,4800,96000),bloque(6,8,96000,124800)])
  assert.deepEqual([pronto.linea.escenas[0].subtitulos[0].inicio,de(pronto,'titulo').hasta],[3,60])
  assert.deepEqual(pronto.avisos.map(a=>a.codigo),['TITULO_CON_SUBTITULOS'])
})

// El medio de la minúscula de un texto: entre la base y la altura de la x.
const medio=(t,rec)=>(t.renglones[0].y-rec.medir('x',t.size).actualBoundingBoxAscent+t.renglones.at(-1).y)/2
// Un video con todo lo que podría correr a un subtítulo.
const mezcla=estilo=>[
  {frase:'Un título que se queda',parametros:{titulo:'Un título que ocupa bastante lugar',lugar:'centro',fuente:'Foto: archivo'}},
  {frase:'Con el sello puesto',anim:'tarjeta',parametros:{texto:'Un cartel con sello'},veredicto:{valor:'CIERTO',en:1}},
  {frase:'El escudo aguanta mucho más',anim:'dato',parametros:{etiqueta:'Escudo',valor:930,sufijo:' °C',lugar:'centro'}},
  {frase:'Dos renglones escritos a mano que ocupan lugar',ventana:180000,
    subtitulos:{bloques:[{texto:'Dos renglones escritos a mano que ocupan lugar',inicio:4800,fin:134400}]}},
  {frase:'Qué te parece esto',anim:'cierre',parametros:{pregunta:'¿Irías?',opciones:['Sí','No'],lugar:'abajo'}}
].map(e=>({...e,...estilo}))
for (const formato of EN_PRUEBA) test(formato+': los subtítulos van a una sola altura en todo el video',async()=>{
  const {alto}=FORMATOS[formato]
  for (const [lugar,pedido] of [[undefined,{vertical:62,horizontal:78}[formato]],[55,55]]) {
    const r=await revisar(mezcla(),{formato,total:1,estilo:{titulo:{dura:'escena'},...(lugar && {lugar})}})
    const centros=r.textos.flatMap((lista,i)=>lista.filter(t=>t.id.startsWith('subtitulo-')).map(t=>[i,t.renglones.length,medio(t,r.rec)]))
    assert.ok(centros.length>5 && new Set(centros.map(c=>c[0])).size===5)
    if (formato==='vertical') assert.ok(centros.some(c=>c[1]===2))
    for (const [i,renglones,y] of centros) assert.ok(Math.abs(y-alto*pedido/100)<=1,[formato,lugar,i,renglones,y].join(' '))
  }
})

test('un lugar fuera de la zona falla con el rango, y el rango es justo',async()=>{
  const con=lugar=>revisar(mezcla(),{total:1,estilo:{titulo:{dura:'escena'},lugar}})
  const e=await con(95).then(()=>assert.fail('pasó'),e=>e)
  assert.equal(e.codigo,'LUGAR_FUERA',e.message)
  const [{minimo,maximo}]=e.errores
  assert.match(e.ingles,new RegExp('Set estilo\\.lugar from '+minimo+' to '+maximo+'\\.'))
  // En las puntas ya no falla por los subtítulos; un punto más allá, sí.
  const sola=[{frase:'Un pulpo tiene tres corazones y nada'}], corto=lugar=>revisar(sola,{estilo:{lugar}})
  const [rango]=(await corto(0).then(()=>assert.fail('pasó'),e=>e)).errores
  for (const lugar of [rango.minimo,rango.maximo]) await corto(lugar)
  for (const lugar of [rango.minimo-1,rango.maximo+1]) await assert.rejects(corto(lugar),{codigo:'LUGAR_FUERA'})
})

const COLGADAS=/(?:^|\s)(?:y|o|que|de|del|a|al|en|con|por|para|sin|el|la|los|las|un|una|su|se|no|and|or|that|the|an|of|to|in|on|at|by|for|with|as|its)$/i
test('ningún grupo termina en una palabra que cuelga ni se achica, y solo ocupa dos renglones para no dejar una palabra sola',async()=>{
  for (const [idioma,frase] of [
    ['es','Esta nave voló ahí dentro y no se derritió con el calor de la corona del Sol porque lleva un escudo de carbono'],
    ['es','Los otorrinolaringólogos internacionales investigan las particularidades del oído de los murciélagos extraordinarios'],
    ['en','The shield keeps the instruments of the probe at room temperature and that is why it did not melt in the corona'],
    ['en','Extraordinarily sophisticated instruments continuously photographed the surroundings of an uncharacteristically quiet star']
  ]) for (const mas of [{},{subtitulos:{palabras:4}}]) {
    const r=await revisar([{frase,...mas}],{idioma}), grupos=subtitulos(r)
    assert.equal(grupos.join(' '),frase)
    // Con palabras que no entran junto a su artículo, no hay otra.
    if (!mas.subtitulos && !/otorr|uncharac/.test(frase)) assert.deepEqual(grupos.filter(g=>COLGADAS.test(g)),[])
    const entra=medidor(r.linea,r.linea.zona,r.rec)
    const lista=r.textos[0].filter(t=>t.id.startsWith('subtitulo-')).map(t=>({t,texto:t.renglones.map(r=>r.texto).join(' ')}))
    assert.deepEqual(lista.map(({texto})=>texto),grupos)
    // Los grupos sin rescate y en qué palabra termina cada uno.
    const sin=automaticos(decir(frase).map(p=>[p]),{entra:(texto,n=1)=>entra(texto,n),rescate:false}).map(b=>b.texto.split(' ').length)
    const finales=sin.map((_,k)=>sin.slice(0,k+1).reduce((a,b)=>a+b))
    let dichas=0
    for (const [i,{t,texto}] of lista.entries()) {
      const partes=texto.split(' '), desde=dichas
      dichas+=partes.length
      // Los grupos sin rescate que este une.
      const unidos=sin.filter((_,k)=>finales[k]>desde && finales[k]<=dichas)
      if (partes.length===1) {
        // Sola queda únicamente la que no entra con ninguna vecina. Con la cantidad escrita no hay rescate.
        if (!mas.subtitulos) for (const junto of [i && grupos[i-1]+' '+texto,grupos[i+1] && texto+' '+grupos[i+1]].filter(Boolean))
          assert.ok(junto.split(' ').length>4 || !entra(junto,2),junto)
        continue
      }
      assert.equal(t.size,88,texto)
      // Dos renglones, solo si une con su vecina una palabra que sin rescate quedaba sola.
      const rescate=!mas.subtitulos && !entra(texto,1) && unidos.length>1 && unidos.filter(n=>n>1).length<2
      assert.equal(t.renglones.length,rescate ? 2 : 1,texto)
    }
  }
})

// Las palabras que quedaron solas y podían ir con una vecina en dos renglones.
function evitables(r,i=0) {
  const grupos=subtitulos(r,i), entra=medidor(r.linea,r.linea.zona,r.rec)
  return grupos.filter((g,k)=>!g.includes(' ') && [k && grupos[k-1]+' '+g,k<grupos.length-1 && g+' '+grupos[k+1]]
    .some(junto=>junto && junto.split(' ').length<=4 && entra(junto,2)))
}
const LARGA='Entró atravesando la atmósfera transparente'
for (const [choque,escena,libre,opciones] of [
  ['el crédito',{parametros:{fuente:'Foto: archivo'}},{},{estilo:{tamano:'grande',lugar:77},zona:{arriba:120,derecha:120,abajo:300,izquierda:120}}],
  ['el sello',{veredicto:{valor:'CIERTO',en:0.6}},{},{estilo:{tamano:'grande'},total:1,zona:{arriba:500,derecha:180,abajo:1000,izquierda:60}}],
  ['la zona protegida',{parametros:{imagen:'alta',modo:'llena',proteger:{x:0.4,y:0.48,ancho:0.2,alto:0.1}}},
    {parametros:{imagen:'alta'}},{estilo:{tamano:'grande'},zona:{arriba:120,derecha:120,abajo:300,izquierda:120}}]
]) test('si el segundo renglón choca con '+choque+', vuelve la palabra suelta y el guion pasa',async()=>{
  const con=await revisar([{frase:LARGA,...escena}],opciones)
  assert.ok(evitables(con).length,subtitulos(con).join('|'))
  assert.ok(con.textos[0].filter(t=>t.id.startsWith('subtitulo-')).every(t=>t.renglones.length===1))
  // Sin el obstáculo, la misma frase no deja ninguna sola.
  const sin=await revisar([{frase:LARGA,...libre}],{...opciones,total:0})
  assert.deepEqual(evitables(sin),[],subtitulos(sin).join('|'))
})

test('un choque solo quita los rescates de su escena, y los avisos salen una vez',async()=>{
  // Un módulo que rechaza en la segunda escena cualquier subtítulo de dos renglones.
  const {tarjeta}=MODULOS, doble=t=>t.id.startsWith('subtitulo-') && t.renglones.length>1
  const escenas=['a','b'].map(texto=>({frase:LARGA,anim:'tarjeta',parametros:{texto,rotulo:'x'}}))
  const con=ajuste=>revisar(escenas,{estilo:{tamano:'grande'},modulos:{...MODULOS,tarjeta:{...tarjeta,ajuste,
    guiar:o=>({...tarjeta.guiar?.(o),avisos:[['CUENTA_SIN_LUGAR',{}]]})}}})
  const r=await con((l,e,textos)=>e.id==='e1' && textos.some(doble) ?
    errorTexto(l,e,textos.find(doble).id,e.inicio,'TEXTO_SOBRE_BORDE',{imagen:'foto'}).errores : [])
  assert.deepEqual(evitables(r,0),[])
  assert.ok(evitables(r,1).length)
  assert.deepEqual(r.avisos.map(a=>a.codigo),['CUENTA_SIN_LUGAR','CUENTA_SIN_LUGAR'])
  // Si falla también sin rescates, el error sale igual.
  await assert.rejects(con((l,e,textos)=>errorTexto(l,e,textos[0].id,e.inicio,'TEXTO_SOBRE_BORDE',{imagen:'foto'}).errores),{codigo:'TEXTO_SOBRE_BORDE'})
})

const dato=(frase,parametros,opciones)=>revisar([{frase,anim:'dato',parametros:{etiqueta:'Escudo',valor:930,sufijo:' °C',...parametros}}],opciones)
const numeros=r=>r.textos[0].filter(t=>t.id.startsWith('numero'))
// El número entra cuando la voz lo dice y se va cuando empieza lo que sigue.
test('el número entra con su valor final y el subtítulo no lo repite',async()=>{
  for (const [idioma,frase,quedan] of [
    ['es','Aguanta unos novecientos treinta grados y no se rompe','Aguanta unos y no se rompe'],
    ['es','Aguanta unos 930 grados y no se rompe','Aguanta unos y no se rompe'],
    ['en','It handles about nine hundred and thirty degrees and does not break','It handles about and does not break'],
    ['en','It handles about 930 degrees and does not break','It handles about and does not break']
  ]) for (const fps of FPS) {
    const r=await dato(frase,{},{idioma,fps}), [e]=r.linea.escenas
    const dicho=e.voz[0].palabras.map(p=>Math.round((p.muestra)*fps/48000))
    const empieza=dicho[frase.split(' ').findIndex(p=>/^(nov|930|nine)/.test(p))]
    const sigue=dicho[frase.split(' ').findLastIndex(p=>/^(y|and)$/.test(p))]
    assert.deepEqual(numeros(r).map(t=>[t.renglones[0].texto,t.desde,t.hasta]),[['930 °C',empieza,sigue]])
    assert.ok(numeros(r)[0].golpe.escalas[empieza]<1 && numeros(r)[0].golpe.escalas[empieza+Math.ceil(0.2*fps)]===1)
    // Se callan esas palabras y ninguna otra, y el grupo de antes no se queda mientras se dicen.
    assert.equal(subtitulos(r).join(' '),quedan)
    const previo=e.subtitulos.filter(s=>s.inicio<empieza).at(-1)
    assert.ok(previo.fin<=empieza)
    // Lo que sigue entra cuando el número se va: nunca se ven los dos.
    assert.equal(e.subtitulos.find(s=>s.inicio>=empieza).inicio,sigue)
    assert.deepEqual(r.avisos,[])
  }
})

test('en dice cuándo entra el número, dura lo deja toda la escena y el apuro se avisa',async()=>{
  const frase='Aguanta unos novecientos treinta grados y no se rompe', cuadro=i=>Math.round((4800+i*14400)*30/48000)
  const tiempos=async parametros=>{ const r=await dato(frase,parametros); return [...numeros(r).map(t=>[t.desde,t.hasta]),r.avisos.map(a=>a.codigo)] }
  const fin=(await dato(frase)).linea.escenas[0].fin
  // Con en entra antes de que se diga, y se va igual cuando empieza lo que sigue.
  assert.deepEqual(await tiempos({en:0.1}),[[3,cuadro(5)],[]])
  assert.deepEqual(await tiempos({dura:'escena'}),[[cuadro(2),fin],[]])
  assert.deepEqual(await tiempos({en:0.1,dura:'escena'}),[[3,fin],[]])
  // Un número que se dice en 0,3 s se ve 0,6 s: lo que sigue lo alcanza, y se avisa.
  const corto=await dato('Son dos kilómetros y nada más que eso',{valor:2,sufijo:undefined,dice:'dos'})
  assert.deepEqual([numeros(corto).map(t=>[t.desde,t.hasta]),corto.avisos.map(a=>a.codigo)],[[[cuadro(1),cuadro(3)]],['NUMERO_CON_SUBTITULOS']])
  assert.match(corto.avisos[0].ingles,/number 2 shares the screen/)
  await assert.rejects(dato(frase,{dura:'siempre'}),/dura must be/)
})

test('ante la duda el número queda en los subtítulos, con un aviso',async()=>{
  for (const [frase,parametros,quedan,avisos] of [
    ['Dos personas caminaron dos kilómetros',{valor:2,sufijo:' km'},'Dos personas caminaron',[]],
    ['El 40% de la nave llega a 40 grados',{valor:40},'El 40% de la nave llega a',[]],
    ['Las 3.000 personas lo vieron',{valor:3,sufijo:undefined}],
    ['Son cinco y medio en total',{valor:5,sufijo:undefined}],
    ['Nueve de cada diez naves',{valor:9,sufijo:undefined}],
    ['Éramos dos, y caminamos mucho',{valor:2,sufijo:' km'}],
    ['Dos personas caminaron dos kilómetros',{valor:2,sufijo:' km',dice:'dos'},undefined,['DICE_REPETIDO']],
    ['Aguanta novecientos treinta grados sin romperse',{en:0.5}],
    // Como en la muestra.
    ['Solo llega a unos novecientos treinta grados',{},'Solo llega a unos',[]]
  ]) {
    const r=await dato(frase,parametros)
    assert.equal(subtitulos(r).join(' '),quedan??frase)
    assert.deepEqual(r.avisos.map(a=>a.codigo),avisos??['NUMERO_SIN_RECONOCER'],frase)
  }
  // Con el título, lo mismo: 3.000 no es 3, y un 40% no es un 40.
  for (const [titulo,frase,dicho] of [['3 corazones','3.000 corazones laten',/“3\.000 corazones laten”/],['40 grados','40% grados',/“40% grados”/],
    ['El ano tiene luz','El año tiene luz',/“El año tiene luz”/],['Usa 2 mW','Usa 2 MW',/“Usa 2 MW”/],['Está a 2°','Está a 2º',/“Está a 2º”/],['Son 2 m','Son dos centímetros',/“Son dos centímetros”/],['Son 2 m 3 kg','Son 2 kg 3 m',/“Son 2 kg 3 m”/]]) {
    const r=await revisar([{frase,parametros:{titulo}}])
    assert.deepEqual(r.avisos.map(a=>a.codigo),['VOZ_SIN_SUBTITULO'])
    assert.match(r.avisos[0].ingles,dicho)
    assert.equal(subtitulos(r).join(' '),frase)
  }
  // Si ya se leyó, el título se va antes de lo que él no tiene.
  const velocidad=await revisar([{frase:'Son dos metros por segundo',parametros:{titulo:'Son 2 m'}}])
  assert.deepEqual([subtitulos(velocidad).join(' '),de(velocidad,'titulo').hasta,velocidad.avisos],['por segundo',30,[]])
  // Una unidad dicha en palabras, un título sin tildes y uno en mayúsculas sí se reconocen.
  for (const [titulo,frase] of [['20 min','Veinte minutos'],['EL AÑO DE LA NAVE MAS RAPIDA: 20 KM','El año de la nave más rápida: 20 km'],['DE 3 A 5 NAVES','De 3 a 5 naves'],['LLEGA A 20 KM','Llega a 20 km']])
    assert.deepEqual((await revisar([{frase,parametros:{titulo}}])).avisos,[],titulo)
})

test('antes de que entre el dato, el número dicho sí se subtitula',async()=>{
  const r=await dato('Son 930 grados. Bastante calor para una nave tan chica',{en:2})
  assert.equal(subtitulos(r).join(' '),'Son 930 grados. Bastante calor para una nave tan chica')
})

test('si no se reconoce el número queda todo y un aviso pide dice; con dice, se calla eso solo',async()=>{
  const frase='Aguanta casi mil grados sin romperse nunca'
  const sin=await dato(frase)
  assert.equal(subtitulos(sin).join(' '),frase)
  assert.deepEqual(sin.avisos.map(a=>a.codigo),['NUMERO_SIN_RECONOCER'])
  assert.match(sin.avisos[0].ingles,/930.*“Aguanta casi mil grados sin romperse nunca”.*dice/)
  const con=await dato(frase,{dice:'casi mil grados'})
  assert.deepEqual([subtitulos(con).join(' '),con.avisos],['Aguanta sin romperse nunca',[]])
  await assert.rejects(dato(frase,{dice:'dos mil grados'}),{codigo:'DICE_NO_ENCONTRADO'})
  // Un valor que no es un número no calla nada ni avisa.
  const texto=await dato('Nunca se rompe este escudo',{valor:'NUNCA',sufijo:undefined})
  assert.deepEqual([subtitulos(texto).join(' '),texto.avisos],['Nunca se rompe este escudo',[]])
})

test('contar es opcional y llega al valor antes de que la voz lo diga',async()=>{
  for (const fps of FPS) {
    const r=await dato('Aguanta unos 930 grados sin romperse',{contar:true},{fps}), lista=numeros(r)
    const dicho=Math.round((4800+2*14400)*fps/48000)
    assert.ok(lista.length>5)
    // La cuenta arranca 0,5 s antes de que la voz diga el número, no con la escena.
    assert.deepEqual([lista[0].desde,lista.at(-1).renglones[0].texto],[Math.round((4800+2*14400-0.5*48000)*fps/48000),'930 °C'])
    assert.ok(lista.at(-1).desde<=dicho,fps+': '+lista.at(-1).desde+' '+dicho)
  }
  const pronto=await dato('930 grados aguanta sin romperse',{contar:true})
  assert.deepEqual([numeros(pronto).length,pronto.avisos.map(a=>a.codigo)],[1,['CUENTA_SIN_LUGAR']])
  await assert.rejects(dato('Hola',{valor:'texto',sufijo:undefined,contar:true}),/valor must be number/)
})

// El dato con una región protegida arriba, que se ve en los cuadros de cada plano.
test('el dato se separa de la región protegida, y solo de la que se ve a la vez que él',async()=>{
  const parametros={etiqueta:'Escudo',valor:930,sufijo:' °C',en:2}
  const region={a:200,b:800,c:300,d:480}
  for (const [anim,suyos] of [['dato',parametros],['imagen',{titulo:'Un escudo'}]]) {
    const r=await revisar([{ventana:192000,anim,parametros:suyos}]), {linea,rec}=r, [e]=linea.escenas
    const ubicar=recorridos=>{
      const visto=f=>recorridos.find(t=>t.con && f>=t.desde && f<t.hasta) && region
      const lista=MODULOS[anim].componer.vertical({escena:e,parametros:e.parametros,fps:30,linea,region:visto,recorridos},linea.zona,rec)
      return Math.min(...lista.map(t=>r.caja(t).c))
    }
    const sola=ubicar([{desde:0,hasta:120}])
    assert.ok(Math.abs(sola-288)<=2)
    // El título se fue a los 60 cuadros; el dato entra ahí.
    const antes=[{desde:0,hasta:60,con:true},{desde:60,hasta:120}], despues=[{desde:0,hasta:60},{desde:60,hasta:120,con:true}]
    const [juntos,separados]=anim==='dato' ? [despues,antes] : [antes,despues]
    assert.equal(ubicar(separados),sola,anim)
    // La etiqueta sube al entrar: la separación vale desde el primer cuadro.
    assert.ok(ubicar(juntos)-region.d>=96 && ubicar(juntos)-region.d<=100,anim+' '+ubicar(juntos))
  }
})

test('el dato esquiva la región de verdad y, si no hay lugar, falla y dice qué cambiar',async()=>{
  const con=proteger=>revisar([{frase:'Un escudo que aguanta mucho',anim:'dato',parametros:{imagen:'alta',proteger,etiqueta:'Escudo',valor:930}}])
  await con({x:0.3,y:0.16,ancho:0.4,alto:0.08})
  const tapa=await con({x:0.3,y:0.55,ancho:0.4,alto:0.12}).then(()=>assert.fail('pasó'),e=>e)
  assert.equal(tapa.codigo,'REGION_TAPADA')
  assert.match(tapa.ingles,/captions cover the proteger region.*estilo\.lugar/)
})

// Measured on the boxes the engine reports for what it draws, contour included.
for (const formato of EN_PRUEBA) test(formato+': 28 px or more between the number and its detail, and between the label and the card text',async()=>{
  for (const [anim,parametros,arriba,abajo] of [
    ['dato',{etiqueta:'Shield',valor:930,sufijo:' °C',detalle:'carbon foam'},'numero','detalle'],
    ['dato',{etiqueta:'Shield',valor:12742.5,sufijo:' km',contar:true,detalle:'carbon foam'},'numero','detalle'],
    ['dato',{etiqueta:'Camera',valor:'Its own',detalle:'December'},'valor','detalle'],
    ['tarjeta',{rotulo:'Question',texto:'Four sides?'},'etiqueta','texto']
  ]) {
    const {linea}=await revisar([{anim,parametros,ventana:96000}],{formato,idioma:'en'})
    const caja=id=>linea.composicion.escenas[0].textos.find(t=>t.id===id).caja
    const hueco=caja(abajo).y-caja(arriba).y-caja(arriba).alto
    assert.ok(hueco>=28,anim+' '+arriba+'-'+abajo+': '+hueco+' px')
  }
})

test('el subtítulo no repite la pregunta del cierre que ya está en pantalla',async()=>{
  const cierre=async(frase,parametros={},mas={},opciones={})=>subtitulos(await revisar([{frase,anim:'cierre',
    parametros:{pregunta:'¿Subirías a la cima?',opciones:['Sí','No'],...parametros},...mas}],opciones)).join('|')
  for (const formato of ['vertical','horizontal'])
    assert.equal(await cierre('¿Subirías a la cima? ¿Sí o no?',{},{},{formato}),'¿Sí o no?')
  // Una parte de la pregunta también está a la vista.
  assert.equal(await cierre('¿Subirías? ¿Sí o no?'),'¿Sí o no?')
  // Se dice antes de que aparezca, con otras palabras o con alguna de más: va todo.
  for (const [frase,parametros] of [['¿Subirías a la cima? ¿Sí o no?',{en:1}],['¿Irías a la cima? ¿Sí o no?'],['¿Vos subirías a la cima? ¿Sí o no?']])
    assert.equal((await cierre(frase,parametros)).replaceAll('|',' '),frase)
  // Los tiempos escritos a mano se respetan.
  assert.equal(await cierre('¿Subirías a la cima?',{},{subtitulos:{bloques:[{texto:'¿Subirías a la cima?',inicio:4800,fin:60000}]}}),'¿Subirías a la cima?')
})

for (const [caso,pregunta,tomas,quedan] of [
  ['una respuesta que repite una palabra de la pregunta','¿Por qué no volvimos?',['¿Por qué no volvimos? No. Hay razones.'],'No. Hay razones.'],
  ['una pregunta que sigue en la otra toma con otras palabras','¿Subirías a la cima?',['¿Subirías a la cima','del Everest mañana?']],
  ['una abreviatura seguida de otro nombre','¿Subirías a la cima con el Dr. Gil?',['¿Subirías a la cima con el Dr. Paz?']],
  ['una abreviatura dentro de la pregunta entera','¿Subirías a la cima con el Dr. Gil?',['¿Subirías a la cima con el Dr. Gil?'],''],
  ['una pregunta repartida en dos tomas','¿Subirías a la cima?',['¿Subirías a','la cima?'],'']
]) test('el subtítulo del cierre ante '+caso,async()=>{
  const r=await revisar([{tomas,anim:'cierre',parametros:{pregunta}}])
  assert.equal(subtitulos(r).join(' '),quedan??tomas.join(' '))
})
