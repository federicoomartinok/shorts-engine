import test from 'node:test'
import assert from 'node:assert/strict'
import { leer, menciones } from '../src/numeros.mjs'
import { guiarNumero, guiarTitulo } from '../src/guia.mjs'
import { CHICOS, enPalabras, sortear } from './decir.mjs'

// Entre corchetes, lo que dice el número. Sin corchetes, no hay que encontrar nada.
function revisar(casos,idioma) {
  for (const [marcada,opciones,dudas=false] of casos) {
    const palabras=marcada.replace(/[[\]]/g,'').split(' ')
    const {tramos,dudas:hay}=menciones(palabras,opciones,idioma)
    const vista=palabras.map((p,i)=>(tramos.some(t=>t.desde===i)?'[':'')+p+(tramos.some(t=>t.hasta===i+1)?']':'')).join(' ')
    assert.deepEqual([vista,hay],[marcada,dudas],JSON.stringify(opciones))
  }
}

test('reconoce el número y su unidad en español, en cifras o en palabras',()=>revisar([
  ['llega a unos [novecientos treinta grados.]',{valor:930,sufijo:' °C'}],
  ['llega a [930 grados] y sigue',{valor:930,sufijo:' °C'}],
  ['llega a [930°C] y sigue',{valor:930,sufijo:' °C'}],
  ['son [1.200 km] ya',{valor:1200,sufijo:' km'}],
  ['casi el [cuarenta por ciento] de ellos',{valor:40,sufijo:' %'}],
  ['mide [ocho coma cinco metros]',{valor:8.5,decimales:1,sufijo:' m'}],
  ['[cero coma ochenta y cinco]',{valor:0.85,decimales:2}],
  ['[Menos ciento cincuenta] ahí',{valor:-150}],
  ['hace [mil millones de años]',{valor:1e9,sufijo:' años'}],
  // Los grados no están en la pantalla: se siguen subtitulando.
  ['a [tres millones] de grados hoy',{valor:3,sufijo:' millones'}],
  ['cuesta [cuarenta dólares]',{valor:40,prefijo:'$'}],
  ['pasó en [dos mil veinticuatro]',{valor:'2024'}],
  ['pasó en [2024,] dicen',{valor:'2024'}],
  ['son [veintidós veces] más',{valor:22,sufijo:'x'}],
  ['son [nueve mil] ya',{valor:'nueve mil'}],
  ['a las [once] salió',{valor:11}]
],'es'))

test('reconoce el número y su unidad en inglés, en cifras o en palabras',()=>revisar([
  ['only [nine hundred and thirty degrees Celsius] here',{valor:930,sufijo:' °C'}],
  ['only nine hundred thirty, here',{valor:930,sufijo:' °C'},true],
  ['only nine hundred thirty here',{valor:930,sufijo:' °C'},true],
  ['about [1,200 km] away',{valor:1200,sufijo:' km'}],
  ['[zero point eight five] of it',{valor:0.85,decimales:2}],
  ['in [twenty twenty-four] it',{valor:'2024'}],
  ['[minus forty degrees]',{valor:-40,sufijo:' °F'}],
  ['[a hundred and one] dogs',{valor:101}],
  ['[one billion years]',{valor:1e9,sufijo:' years'}],
  ['it costs [$40] now',{valor:40,prefijo:'$'}],
  // «Once» en inglés no es un once.
  ['this happened once here',{valor:11}]
],'en'))

test('without decimales, the voice says the ones valor has',()=>{
  const cm={valor:3.8,sufijo:' cm'}
  revisar([['it is [three point eight centimeters] wide',cm],['it is [3.8 centimeters] wide',cm]],'en')
  revisar([['mide [tres coma ocho centímetros] de ancho',cm],['mide [3,8 centímetros] de ancho',cm]],'es')
})

test('otra cantidad no es el número: queda, y se avisa que hay dudas',()=>{
  revisar([['son tres mil personas',{valor:3},true],['casi mil grados',{valor:930,sufijo:' °C'},true],
    ['media docena de huevos',{valor:6},true]],'es')
  revisar([['twenty-two of them',{valor:2},true]],'en')
})

test('con unidad en pantalla, la voz tiene que decirla',()=>{
  const km={valor:2,sufijo:' km'}, grados={valor:40,sufijo:' °C'}
  revisar([
    ['dos personas caminaron [dos kilómetros]',km,true],
    ['dos personas caminaron mucho',km,true],
    // Que la frase termine ahí no alcanza: ese «dos» puede ser de otra cosa.
    ['caminaron dos. Después pararon',km,true],
    ['éramos dos, y caminamos mucho',km,true],
    ['caminaron dos',km,true],
    // Con su unidad, un uno también es un número.
    ['mide [un metro] de alto',{valor:1,sufijo:' m'}],['pesa [un kilogramo]',{valor:1,sufijo:' kg'}],
    ['mide una vez [un metro]',{valor:1,sufijo:' m'},true],
    ['recorre un kilómetro por día',{valor:1,sufijo:' km'},true],
    ['el 40% de la nave llega a [40 grados]',grados,true],
    ['el 40% de la nave se calienta',grados,true],
    ['son cuarenta grados fahrenheit ya',grados,true],
    ['llega a 40° en el escudo',{valor:40,sufijo:' %'},true],
    ['llega a [40°] en el escudo',grados],
    ['cuesta cuarenta euros hoy',{valor:40,prefijo:'$'},true],
    ['cuesta $40 en total',{valor:40},true],
    ['son [tres millones de dólares]',{valor:3,prefijo:'$',sufijo:' millones'}],
    ['son tres millones de personas',{valor:3,prefijo:'$',sufijo:' millones'},true],
    ['son tres. Nada más',{valor:3,sufijo:' millones'},true],
    ['el [40%] de la nave',{valor:'40%'}],
    ['llega a 40 grados ahí',{valor:'40%'},true],
    // Un signo o un adorno no es una unidad.
    ['son unos [930] en total',{valor:930,prefijo:'≈ '}]
  ],'es')
  revisar([['it weighs [one ton] now',{valor:1,sufijo:' t'}],['one of them left',{valor:1},true]],'en')
})

test('la unidad escrita vale con sus mayúsculas, y la ñ es otra letra',()=>{
  for (const [sufijo,igual,otra] of [[' mW','2 mW','2 MW'],[' MW','2 MW','2 mW'],[' mg','2 mg','2 Mg'],[' MB','2 MB','2 Mb'],[' Mb','2Mb','2MB'],[' m²','2 m²','2 M²'],
    [' m','2 m','2 M'],[' °','2°','2º'],[' años','dos años','dos anos'],[' anos','dos anos','dos años'],['%','2%','2‰'],
    [' MIU','2 MIU','2 mIU'],[' MWe','2 MWe','2 mWe'],[' mIU','2mIU','2MIU'],[' MDa','2 MDa','2 mDa'],[' Mrad','2 Mrad','2 mrad'],[' mrem','2 mrem','2 Mrem']])
    revisar([['son ['+igual+'] en total',{valor:2,sufijo}],['son '+otra+' en total',{valor:2,sufijo},true]],'es')
  // Estas no tienen otra lectura, y las tildes se perdonan.
  for (const [sufijo,dicha] of [[' km','2 KM'],[' KM','2 km'],[' kg','2 Kg'],[' cm','2 CM'],[' °C','2 °c'],[' ºC','2°C'],[' km/h','2 KM/H'],[' NAVES','dos naves'],[' naves','2 Naves'],[' kWh','2 KWH'],[' millónes','dos millones'],[' DÍAS','dos dias']])
    revisar([['son ['+dicha+'] en total',{valor:2,sufijo}]],'es')
})

test('solo el valor exacto, en todo el rango',()=>{
  for (const otro of ['1000000001','mil millones uno','1000000000.5','1.000.000.001','999.999.999,999','mil millones coma cinco'])
    revisar([['son '+otro+' en total',{valor:1e9},true]],'es')
  for (const [dicho,opciones] of [['mil millones',{valor:1e9}],['un billón',{valor:1e12}],['999.999.999.999,999',{valor:999999999999.999,decimales:3}],['5,3 millones',{valor:5300000}],
    ['0,3',{valor:0.1+0.2,decimales:1}],['1,1 millones',{valor:1.1,decimales:1,sufijo:' millones'}]]) revisar([['son ['+dicho+'] en total',opciones]],'es')
  // Lo que ya no se guarda exacto es una duda.
  for (const dicho of ['1000000000000,0001','un billón coma cero cero cero uno','1000000000000,000']) revisar([['son '+dicho+' en total',{valor:1e12},true]],'es')
  revisar([['son 007 en total',{valor:7},true],['cero siete en total',{valor:7},true],['0 mil en total',{valor:0},true],['cero mil en total',{valor:1000},true],['cien y siete en total',{valor:107},true],['treinta siete en total',{valor:37},true]],'es')
  revisar([['forty a day',{valor:41},true]],'en')
  // Un multiplicador menor después de uno mayor no multiplica.
  revisar([['son 2 millones mil',{valor:2e9},true],['son [2 mil millones]',{valor:2e9}],['son [dos millones mil]',{valor:2001000}]],'es')
  revisar([['2 million thousand',{valor:2e9},true],['two million thousand',{valor:2001000},true],['[two hundred thousand million]',{valor:2e11}],['[200 thousand million]',{valor:2e11}]],'en')
})

test('un valor repetido sin nada que lo aclare no se elige',()=>{
  revisar([['tres naves y luego tres sondas',{valor:3},true],['son tres. Y tres más',{valor:3},true]],'es')
})

test('otra cantidad pegada al número es una duda, y un signo corta el número',()=>{
  revisar([
    ['son cinco y medio en total',{valor:5},true],['son cinco kilómetros y medio',{valor:5,sufijo:' km'},true],
    ['son cinco coma algo',{valor:5},true],['dos tercios de la nave',{valor:2},true],['son 5 ½ en total',{valor:5},true],
    ['son 5½ en total',{valor:5},true],['son 10 000 personas',{valor:10},true],['cuarenta y pico de naves',{valor:40},true],
    ['entre 3 y 5 naves',{valor:5},true],['son 3-4 naves',{valor:3},true],
    ['son novecientos. Treinta llegaron',{valor:930},true],['son menos -5 en total',{valor:5},true],
    ['son cuarenta de km',{valor:40,sufijo:' km'},true]
  ],'es')
  for (const [idioma,colas] of Object.entries({
    es:['sextos','séptimos','octavas','terceras partes','cuartas partes','doceavos','treintavos','centésimas','millonésimas','docenas','decenas','centenares','millares','trillones','a siete','o seis','de siete','por ciento','por hora','al cubo','bajo cero','dividido por dos','multiplicado por dos','de cada diez naves','de los diez','un millón'],
    en:['sixths','eighths','twelfths','twentieths','millionths','dozens','dozen','trillions','to seven','or six','out of ten ships','in every ten','in ten','of the ten','a hundred','percent','an hour','below zero','divided by two','multiplied by two']
  })) for (const cola of colas) revisar([['son '+{es:'cinco',en:'five'}[idioma]+' '+cola+' en total',{valor:5},true]],idioma)
  revisar([['Nueve de cada diez naves',{valor:9},true],['Nueve de cada diez naves',{valor:10},true],['9 de cada 10 naves',{valor:9},true]],'es')
  revisar([['Nine out of ten ships',{valor:9},true],['Nine out of ten ships',{valor:10},true],['Nine in every ten ships',{valor:9},true],['Nine in ten ships',{valor:9},true]],'en')
  const m={valor:2,sufijo:' m'}, km={valor:100,sufijo:' km'}
  revisar([['dos metros por segundo',m,true],['dos metros por cada segundo',m,true],['dos metros cuadrados',m,true],['dos metros cúbicos',m,true],['dos metros al cuadrado',m,true],['2 m por segundo',m,true],
    ['dos metros y un centímetro',m,true],['[dos metros] por persona',m],['cinco clavos',{valor:6},true],['[cinco] clavos',{valor:5}],
    ['A cien kilómetros por hora recorrió [cien kilómetros]',km,true],['A cien kilómetros a la hora',km,true]],'es')
  revisar([['two meters per second',m,true],['two square meters',m,true],['two meters squared',m,true],['100 kilometers an hour',km,true]],'en')
  revisar([['about five and a half miles',{valor:5},true],['a 5 1/2 mile walk',{valor:5},true],
    ['forty odd ships',{valor:40},true]],'en')
})

test('una pausa o un cambio de toma corta el número',()=>{
  const con=(frase,opciones,pausa)=>menciones(frase.split(' '),opciones,'es',{corta:i=>i===pausa})
  assert.deepEqual(con('son dos mil naves',{valor:2000},-1).tramos,[{desde:1,hasta:3}])
  for (const [frase,opciones] of [['son dos mil naves',{valor:2000}],['son dos mil naves',{valor:2}],['son dos kilómetros',{valor:2,sufijo:' km'}]])
    assert.deepEqual([con(frase,opciones,1).tramos,con(frase,opciones,1).dudas],[[],true],frase)
})

test('un guion suelto o pegado adelante corta el número y puede ser un menos',()=>{
  const km={valor:2,sufijo:' m'}
  // Con la pausa antes del guion, después o en ningún lado.
  for (const pausa of [-1,0,1]) for (const [idioma,frase,opciones] of [['es','dos - mil naves',{valor:2000}],['es','dos – mil naves',{valor:2000}],
    ['en','two - thousand ships',{valor:2000}],['es','dos - metros',km],['es','dos -mil naves',{valor:2000}],['es','dos- mil naves',{valor:2}]]) {
    const {tramos,dudas}=menciones(frase.split(' '),opciones,idioma,{corta:i=>i===pausa})
    assert.deepEqual([tramos,dudas],[[],true],frase+' '+pausa)
  }
  for (const valor of [5,-5]) {
    revisar([['son -cinco naves',{valor},true],['son –cinco naves',{valor},true],['son - 5 naves',{valor},true],['son − cinco naves',{valor},true]],'es')
    revisar([['only -five ships',{valor},true],['only - 5 ships',{valor},true]],'en')
  }
  revisar([['son [-5] naves',{valor:-5}],['son -5 naves',{valor:5},true]],'es')
  revisar([['only [twenty-two] ships',{valor:22}]],'en')
})

test('una cifra se lee según el idioma, y sin él dos lecturas son una duda',()=>{
  revisar([['son [3.000] naves',{valor:3000}],['son 3.000 naves',{valor:3},true],['son 3,000 naves',{valor:3000},true]],'es')
  revisar([['about [3,000] ships',{valor:3000}],['about 3.000 ships',{valor:3000},true]],'en')
  // Si en ese idioma no se puede leer, hay una sola lectura posible.
  revisar([['son [3.5] en total',{valor:3.5,decimales:1}],['son [0.125] en total',{valor:0.125,decimales:3}],['son [1,234.5] en total',{valor:1234.5,decimales:1}]],'es')
  revisar([['las 3.000 personas lo vieron',{valor:3},true],['las [3.000] personas lo vieron',{valor:3000}]],'es')
  revisar([['las 3.000 personas lo vieron',{valor:3},true],['las 3.000 personas lo vieron',{valor:3000},true],
    ['las [3000] personas lo vieron',{valor:3000}],['this happened once here',{valor:11},true]])
})

// Todas las formas de decir lo que hay en pantalla. Lo que se calla tiene que ser una de
// ellas entera: cualquier otra palabra se perdería.
const EN_PANTALLA=[
  [{valor:930,sufijo:' °C'},'novecientos treinta','novecientos treinta grados','930 grados','930°c','930','nine hundred thirty','nine hundred and thirty degrees','930 degrees','930 degrees celsius'],
  [{valor:2,sufijo:' km'},'dos','dos kilómetros','2 kilómetros','2 km','two','two kilometers','2'],
  [{valor:40,sufijo:' °C'},'cuarenta','cuarenta grados','40 grados','40','40°c','forty','forty degrees','40 degrees'],
  [{valor:3},'tres','3','three'],[{valor:5},'cinco','5','five'],[{valor:40,prefijo:'$'},'cuarenta dólares','40 dólares','$40','40','cuarenta','forty dollars','forty']
]
const FRASES={es:[
  // La de la muestra, y cuántas palabras calla cada una.
  [0,'solo llega a unos novecientos treinta grados',3],[0,'llega a 930°C ahí nomás',1],[0,'llega a novecientos treinta y se funde',0],
  [0,'llega a novecientos treinta. Y se funde',0],[0,'llega a casi mil grados',0],[0,'novecientos treinta tornillos a 930 grados',2],
  [1,'Dos personas caminaron dos kilómetros',2],[1,'Dos personas caminaron 2 km',2],[1,'dos kilómetros y medio de largo',0],[1,'dos veces caminaron',0],
  [2,'El 40% de la nave llega a 40 grados',2],[2,'El 40% de la nave se calienta',0],[2,'cuarenta minutos a cuarenta grados',2],[2,'menos cuarenta grados afuera',0],
  [3,'Las 3.000 personas lo vieron',0],[3,'Las tres personas lo vieron',1],[3,'tres de los tres',0],[3,'tres mil naves',0],[3,'las 3, dicen',1],
  [4,'Son cinco y medio en total',0],[4,'Son cinco en total',1],[4,'Son cinco, seis o siete',0],[4,'a las 5:30 salió',0],
  [5,'cuesta cuarenta dólares',2],[5,'cuesta $40 nomás',1],[5,'cuesta cuarenta euros',0],[5,'cuarenta naves de cuarenta dólares',2]
],en:[
  [0,'it only reaches about nine hundred and thirty degrees',5],[0,'nine hundred thirty bolts at 930 degrees',2],[0,'about nine hundred thirty here',0],
  [1,'Two people walked two kilometers',2],[1,'two and a half kilometers',0],[1,'two miles away',0],[1,'They walked two.',0],
  [2,'About 40% of it reaches 40 degrees',2],[2,'forty percent of it',0],[2,'minus forty degrees outside',0],
  [3,'The 3,000 people saw it',0],[3,'three of them left',1],[3,'three thousand ships',0],[4,'five and a half in total',0],[4,'five in total',1],
  [5,'it costs forty dollars',2],[5,'forty ships at $40 each',1],[5,'it costs forty euros',0]
]}
const TASA=48000
// Cada palabra dura 0,3 s. El número está en pantalla desde el cuadro en hasta el final
// de la escena, que ahora se pide con dura.
function guiar(frase,parametros,idioma,en=0,tomas=[]) {
  const palabras=frase.split(' ').map((palabra,i)=>({palabra,inicio:i*14400,fin:(i+1)*14400,toma:tomas[i]??'a'}))
  const {callar,avisos,errores}=guiarNumero({parametros:{...parametros,en,dura:'escena'},palabras,instante:n=>Math.round(n*30/TASA),inicio:0,fps:30,idioma})
  return {palabras:palabras.map(p=>p.palabra),callar:new Set(callar),avisos:avisos.map(([codigo,d])=>[codigo,d.dicho]),errores:errores.map(([codigo])=>codigo)}
}
const limpia=p=>p.toLowerCase().replace(/[.,;:!?]+$/,'')

test('toda palabra dicha está en un subtítulo, en la pantalla o en un aviso',()=>{
  for (const [idioma,frases] of Object.entries(FRASES)) for (const [cual,frase,cuantas] of frases) {
    const [parametros,...formas]=EN_PANTALLA[cual], {palabras,callar,avisos}=guiar(frase,parametros,idioma)
    assert.equal(callar.size,cuantas,frase)
    let tramo=[]
    palabras.concat('').forEach((p,i)=>{
      if (callar.has(i)) return tramo.push(limpia(p))
      if (tramo.length) assert.ok(formas.includes(tramo.join(' ')),frase+': se calló «'+tramo.join(' ')+'»')
      tramo=[]
    })
    // Si no se calló nada, el aviso muestra la frase entera.
    assert.deepEqual(avisos,cuantas ? [] : [['NUMERO_SIN_RECONOCER',frase]],frase)
  }
})

test('el tramo entero se dice con el número en pantalla, también con dice',()=>{
  const frase='Aguanta novecientos treinta grados sin romperse', grados={valor:930,sufijo:' °C'}
  // «Novecientos» empieza en el cuadro 9.
  assert.deepEqual([...guiar(frase,grados,'es',9).callar],[1,2,3])
  const tarde=guiar(frase,grados,'es',10)
  assert.deepEqual([tarde.callar.size,tarde.avisos.map(a=>a[0])],[0,['NUMERO_SIN_RECONOCER']])
  const con={...grados,dice:'novecientos treinta grados'}
  assert.equal(guiar(frase,con,'es',9).callar.size,3)
  assert.deepEqual([guiar(frase,con,'es',10).callar.size,guiar(frase,con,'es',10).errores],[0,['DICE_NO_ENCONTRADO']])
  // Dicho antes de que aparezca, va en los subtítulos y no hay nada que avisar.
  assert.deepEqual(guiar(frase,grados,'es',40).avisos,[])
  // dice nombra lo que se ve: un «40%» no es un 40.
  assert.deepEqual(guiar('el 40% de ellos',{valor:40,dice:'40'},'es').errores,['DICE_NO_ENCONTRADO'])
})

test('dice dicho más de una vez no se elige: queda y se avisa',()=>{
  const frase='dos personas caminaron dos kilómetros', km={valor:2,sufijo:' km'}
  const corto=guiar(frase,{...km,dice:'dos'},'es')
  assert.deepEqual([corto.callar.size,corto.avisos,corto.errores],[0,[['DICE_REPETIDO','dos']],[]])
  // Con más palabras hay una sola vez, y manda la persona aunque el motor no lo entienda.
  assert.deepEqual([...guiar(frase,{...km,dice:'dos kilómetros'},'es').callar],[3,4])
  const propio=guiar('caminaron un par de kilómetros',{...km,dice:'un par de kilómetros'},'es')
  assert.deepEqual([[...propio.callar],propio.avisos],[[1,2,3,4],[]])
  // El primero se dice antes de que aparezca el número.
  assert.deepEqual([...guiar(frase,{...km,dice:'dos'},'es',5).callar],[3])
})

// Frases armadas al azar, siempre las mismas: el valor de la pantalla, dicho en cifras o en
// palabras, entre otras cantidades parecidas. Los números los escribe decir.mjs, por separado del motor.
const MUNDO={
  es:{relleno:'la nave llega hoy cerca del planeta mientras todos miran'.split(' '),pegadas:['y medio','sextos','a ocho','de diez','mil','docenas','y pico','o doce','de cada diez'],
    unidades:[[{}],[{sufijo:' km'},['kilómetros','km','KM'],['kilómetros por hora','km/h','kilómetros cuadrados','metros','km²']],[{sufijo:' mW'},['mW'],['MW','megavatios']],
      [{sufijo:' años'},['años'],['anos','meses','años y medio']],[{sufijo:' °C'},['grados','grados Celsius','°C'],['grados Fahrenheit','º','grados bajo cero']],[{prefijo:'$'},['dólares'],['euros','pesos']]]},
  en:{relleno:'the ship arrives today near its planet while everyone looks'.split(' '),pegadas:['and a half','sixths','to eight','of ten','thousand','dozen','odd','or twelve','out of ten','in every ten'],
    unidades:[[{}],[{sufijo:' km'},['kilometers','km','KM'],['kilometers per hour','km/h','kilometers squared','meters','km²']],[{sufijo:' MB'},['MB'],['Mb','megabits']],
      [{sufijo:' years'},['years'],['months','years and a half']],[{sufijo:' °F'},['degrees','degrees Fahrenheit','°F'],['degrees Celsius','º','degrees below zero']],[{prefijo:'$'},['dollars'],['euros','pesos']]]}
}

test('en 20.000 frases al azar nunca se calla algo que no diga justo el valor',()=>{
  const azar=sortear(71), uno=lista=>lista[azar(lista.length)]
  let calladas=0, exactas=0
  for (let vuelta=0;vuelta<20000;) {
    const idioma=uno(['es','en']), {relleno,pegadas,unidades}=MUNDO[idioma], [afijo,iguales=[],otras=[]]=uno(unidades), decimales=uno([0,0,0,1,2,3])
    // En milésimas, para sumar sin errores. Llega a 999.999.999.999,999.
    const paso=10**(3-decimales), entero=azar(10**uno([1,2,3,4,6,9]))*uno([1,1,1,10,1000]), mil=entero*1000+azar(10**decimales)*paso
    const decir=v=>{
      const n=Math.floor(v/1000), parte=String(v%1000).padStart(3,'0').replace(/0+$/,''), [miles,coma]=idioma==='es'?['.',',']:[',','.']
      if (azar(2)) return enPalabras(n,idioma)+(parte ? ' '+{es:'coma',en:'point'}[idioma]+' '+[...parte].map(d=>CHICOS[idioma][d]).join(' ') : '')
      return (azar(2) ? String(n) : String(n).replace(/\B(?=(\d{3})+$)/g,miles))+(parte ? coma+parte : '')
    }
    const parecidas=[mil+1000,mil+1,mil+500,mil*10,mil*1000,Math.floor(mil/10),mil+1e6,Math.abs(mil-1000)].filter(v=>v!==mil && v<1e15)
    // Cada trozo: lo que se dice, si es justo lo de la pantalla, si puede seguirlo o
    // precederlo un número sin cambiarlo.
    const trozos=[]
    for (let i=azar(4)+2;i--;) {
      const cual=azar(6), cola=lista=>lista.length ? ' '+uno(lista) : ''
      if (cual<2) trozos.push([decir(mil)+cola(iguales),true,false,iguales.length>0])
      else if (cual===2) trozos.push([decir(uno(parecidas))+cola(azar(3) ? iguales : otras)])
      else if (cual===3 && otras.length) trozos.push([decir(mil)+cola(azar(4) ? otras : [''])])
      else if (cual===4) trozos.push([decir(mil)+cola(azar(2) ? iguales : [])+' '+uno(pegadas)])
      // Sin nada en el medio, dos cantidades quedan pegadas.
      if (azar(5)) trozos.push([uno(relleno)+' '+uno(relleno),false,true,true])
    }
    const palabras=[], tomas=[], dice=[]
    let toma=0
    trozos.forEach(([texto,justo],i)=>{
      // Un guion suelto adentro o adelante, con la pausa en cualquier lado o sin ella.
      const guion=justo && !azar(8)
      if (guion) texto=texto.trim().split(/ +/).flatMap((p,k,todas)=>k===todas.length-1 ? [uno(['-','–']),p] : [p]).join(' ')
      const sola=justo && !guion && (trozos[i-1]?.[3]??true) && (iguales.length>0 || (trozos[i+1]?.[2]??true)), partes=texto.trim().split(/ +/), corte=azar(12) ? -1 : azar(partes.length-1)
      partes.forEach((p,k)=>{palabras.push(p);tomas.push(toma);dice.push(sola && (corte<0 || partes.length<2) ? i : undefined);if (k===corte) toma++})
    })
    if (!palabras.length) continue
    vuelta++
    const {callar,avisos}=guiar(palabras.join(' '),{valor:mil/1000,decimales,...afijo},idioma,0,tomas), contexto=()=>JSON.stringify([mil/1000,afijo,palabras.map((p,i)=>callar.has(i)?'['+p+']':p).join(' ')])
    for (const i of callar) assert.ok(dice[i]!==undefined,contexto())
    // De cada trozo se calla todo o nada, y si no se calla ninguno hay un aviso.
    for (const i of new Set(dice.filter(d=>d!==undefined))) {
      const suyas=palabras.flatMap((_,k)=>dice[k]===i ? [callar.has(k)] : [])
      assert.equal(new Set(suyas).size,1,contexto())
      exactas++
      calladas+=suyas[0]
    }
    if (dice.some(d=>d!==undefined) && !callar.size) assert.equal(avisos.length,1,contexto())
  }
  // No callar nunca nada también pasaría lo de arriba.
  assert.ok(calladas/exactas>0.7,calladas+' de '+exactas)
})

// Lo que se dice con el título en pantalla y va en los subtítulos porque él no lo tiene igual.
function sinVer(titulo,frase,idioma) {
  const palabras=frase.split(' ').map((palabra,i)=>({palabra,inicio:i*2400,fin:(i+1)*2400,toma:'a'}))
  const {callar,avisos}=guiarTitulo({parametros:{titulo},palabras,limite:96000,instante:n=>Math.round(n*30/TASA),idioma})
  // O se calla todo sin avisar, o no se calla nada y se avisa.
  assert.deepEqual([callar?.length,avisos?.length],avisos ? [undefined,1] : [palabras.length,undefined],frase)
  return avisos?.[0][1].dicho??''
}

test('con dos cantidades en el título, cada una vale con su palabra',()=>{
  for (const [idioma,titulo,frase,quedan] of [
    ['es','2 m 3 kg','2 kg 3 m','2 kg 3 m'],['es','2 m 3 kg','2 m 3 kg',''],['es','2 m 3 kg','3 kg y 2 m','3 kg y 2 m'],
    ['es','2 m 3 s','2 segundos y 3 metros','2 segundos y 3 metros'],['es','2 m 3 kg','dos metros. Tres segundos','dos metros. Tres segundos'],['es','2 m 3 kg','dos metros. Tres kilos',''],
    ['es','2 m y 3 s','dos metros y tres segundos',''],['es','9 DE CADA 10 NAVES','nueve de cada diez naves',''],['es','DE 3 A 5 NAVES','de tres a cinco naves',''],['en','2 m and 3 s','two seconds and three meters','two seconds and three meters'],['en','2 m and 3 s','two meters and three seconds',''],
    ['es','UN METRO Y DOS KILOS','dos metro y un kilos','dos metro y un kilos'],['es','3 m en 2024','2024 m en 3','2024 m en 3'],['es','LAS 3 NAVES EN 2024','en 2024 las 3 naves','en 2024 las 3 naves'],['es','LAS 3 NAVES EN 2024','las tres naves en dos mil veinticuatro',''],
    ['es','3 NAVES Y 3 SONDAS','tres naves y tres sondas',''],
    ['es','DE 3 A 5 NAVES','de 3 a 5 naves',''],['es','2 KM','2 km',''],['es','2 MIU','2 mIU','2 mIU'],['es','2 Mrad','2 mrad','2 mrad'],['es','2 MWe','2 mWe','2 mWe'],
    ['es','5 naves','- 5 naves','- 5 naves'],['es','cinco naves','-cinco naves','-cinco naves']
  ]) assert.equal(sinVer(titulo,frase,idioma),quedan,titulo+' / '+frase)
})

test('un número de más de 15 cifras solo vale en cifras, y después de un número la mayúscula cuenta',()=>{
  for (const [idioma,titulo,frase,quedan] of [
    ['es','10000000000000001','diez mil billones','diez mil billones'],['es','10000000000000001','10.000.000.000.000.001',''],['es','10000000000000001 km','10000000000000001 kilómetros',''],
    ['es','999 billones','novecientos noventa y nueve billones',''],['es','2 Pa','2 PA','2 PA'],['es','cinco Pa','cinco PA','cinco PA'],['es','2 Pa','2 Pa',''],
    ['es','20 MIN','veinte minutos',''],['es','DOS DE CADA 3','dos de cada tres',''],['es','UN PEZ','un pez','']
  ]) assert.equal(sinVer(titulo,frase,idioma),quedan,titulo+' / '+frase)
  // Escrito como texto o con otro sufijo, igual.
  assert.equal(guiar('son diez mil billones',{valor:'10000000000000001'},'es').callar.size,0)
  assert.equal(guiar('son 2 PA',{valor:2,sufijo:' Pa'},'es').callar.size,0)
})

test('un título que repite el mismo número se busca rápido',()=>{
  const antes=performance.now(), muchos=n=>Array(n).fill('1').join(' ')
  assert.equal(sinVer(muchos(20),muchos(20),'es'),'')
  assert.equal(sinVer(muchos(20),muchos(19)+' 2','es'),muchos(19)+' 2')
  assert.ok(performance.now()-antes<2000,'tardó '+(performance.now()-antes)+' ms')
})

test('una palabra se calla con el título solo si se dice al menos la mitad con él en pantalla',()=>{
  const decir=(dura,fin)=>{
    // La frase sigue después de «mundo»: un título que la dijera entera se quedaría hasta su final.
    const palabras=[['Hola',0.1,Math.min(0.9,dura-0.1)],['mundo',dura-0.01-(fin??0),dura+0.5],['entero',dura+0.5,dura+0.9]].map(([palabra,a,b])=>({palabra,inicio:Math.round(a*TASA),fin:Math.round(b*TASA),toma:'a'}))
    const {callar,tiempos,avisos}=guiarTitulo({parametros:{titulo:'HOLA MUNDO'},palabras,limite:480000,estilo:{titulo:{dura}},instante:n=>Math.round(n*30/TASA),idioma:'es'})
    return [callar,tiempos.titulo,avisos?.[0][0]]
  }
  // «mundo» empieza en el cuadro en que el título ya no está.
  assert.deepEqual([decir(1),decir(0.5)],[[[0],30,undefined],[[0],15,undefined]])
  // Con 14 de 29 cuadros no alcanza y conviven; con 15 de 30, sí.
  assert.deepEqual([decir(1,0.457),decir(1,0.49)],[[[0],30,'TITULO_CON_SUBTITULOS'],[[0,1],30,undefined]])
})

test('en 5.000 títulos al azar con dos cantidades nunca se calla una que no esté',()=>{
  const azar=sortear(72), uno=lista=>lista[azar(lista.length)]
  const medidas={es:[['m','metros'],['kg','kilos'],['s','segundos'],['km','kilómetros'],['mW'],['MW'],['mIU'],['MIU']],en:[['m','meters'],['kg','kilograms'],['s','seconds'],['km','kilometers'],['mW'],['MW'],['mIU'],['MIU']]}
  let vistas=0, buenas=0
  for (let vuelta=0;vuelta<5000;vuelta++) {
    const idioma=uno(['es','en']), nexo={es:'y',en:'and'}[idioma], a=azar(40)+2, b=azar(3) ? a+uno([1,10,100,1000]) : azar(9000)+50
    const lista=medidas[idioma], x=uno(lista), y=uno(lista.filter(m=>m!==x)), pares=[[a,x],[b,y]]
    const entre=uno([' ',' '+nexo+' ']), titulo=a+' '+x[0]+entre+b+' '+y[0]
    const dichas=Array.from({length:azar(2)+1},()=>[uno([a,a,b,b,a+b]),uno([x,x,y,y,uno(lista)])])
    const textos=dichas.map(([n,m])=>(azar(2) ? String(n) : enPalabras(n,idioma))+' '+uno(m))
    const une=uno([' ',' '+nexo+' ']), frase=textos.join(une), quedan=' '+sinVer(titulo,frase,idioma)+' '
    dichas.forEach(([n,m],i)=>{
      const callada=!quedan.includes(' '+textos[i]+' ')
      if (!pares.some(([v,u])=>v===n && u===m)) assert.ok(!callada,JSON.stringify([titulo,frase,quedan]))
    })
    // Se calla lo que está en el título, seguido y en el mismo orden.
    const lugar=([n,m])=>pares.findIndex(([v,u])=>v===n && u===m), [i,j]=dichas.map(lugar)
    if (i>=0 && (dichas.length===1 || i===0 && j===1 && une===entre)) { buenas++; vistas+=quedan==='  ' }
  }
  assert.ok(vistas/buenas>0.7,vistas+' de '+buenas)
})

test('sin cantidades no hay nada que buscar',()=>revisar([
  ['una nave con un escudo',{valor:930}],
  // Un texto que no es un número no calla la palabra igual que se dice.
  ['tiene su propia cámara',{valor:'PROPIA CÁMARA'}],
  ['nunca se derritió',{valor:'NUNCA'}]
],'es'))

test('el número dicho otra vez cuando ya se fue va en los subtítulos',()=>{
  // Cada palabra dura 0,3 s: 9 cuadros.
  const decir=(frase,parametros={})=>{
    const palabras=frase.split(' ').map((palabra,i)=>({palabra,inicio:i*14400,fin:(i+1)*14400,toma:'a'}))
    const {callar,tiempos,avisos}=guiarNumero({parametros:{valor:930,sufijo:' °C',...parametros},palabras,instante:n=>Math.round(n*30/TASA),inicio:0,fps:30,idioma:'es'})
    // Ninguna palabra callada se dice fuera del rato en que el número está en pantalla.
    for (const i of callar) assert.ok(i*9>=(tiempos?.entra??0) && (i+1)*9<=(tiempos?.sale??Infinity),frase+' / '+palabras[i].palabra)
    return [callar,tiempos?.sale,avisos.map(([codigo])=>codigo)]
  }
  // La segunda vez se dice entre los cuadros 90 y 108: el número se fue en el 27.
  assert.deepEqual(decir('Aguanta 930 grados todo el viaje y repito que son 930 grados sin romperse'),[[1,2],27,[]])
  // Aunque lo repita enseguida: el número se va antes de lo que sigue.
  assert.deepEqual(decir('Aguanta 930 grados, sí, 930 grados'),[[1,2],27,[]])
  // Con la escena entera para él, tampoco.
  assert.deepEqual(decir('Aguanta 930 grados todo el viaje y repito que son 930 grados sin romperse',{dura:'escena'}),[[1,2,10,11],undefined,[]])
})

test('el título que dice entera la última frase se va cuando la voz la termina, no al final de la escena',()=>{
  // Cuatro palabras de 0,7 s en una escena de 10 s: la frase termina a los 2,8 s.
  const guia=(dura,cada=0.7)=>{
    const palabras='Esta nave no ardió.'.split(' ').map((palabra,i)=>({palabra,inicio:Math.round(i*cada*TASA),fin:Math.round((i+1)*cada*TASA),toma:'a'}))
    const {callar,tiempos}=guiarTitulo({parametros:{titulo:'ESTA NAVE NO ARDIÓ'},palabras,limite:480000,estilo:{titulo:{dura}},instante:n=>Math.round(n*30/TASA),idioma:'es'})
    return [callar,tiempos.titulo]
  }
  assert.deepEqual(guia(2),[[0,1,2,3],84])
  // Si la frase pasa del doble de lo que dura el título, no lo espera: vale la regla de siempre.
  assert.deepEqual(guia(1),[[0],30])
  assert.deepEqual(guia(2,1.1),[[0],33])
  // Una pausa en medio de la frase no lo saca: sigue hasta el final, que también dice.
  const conPausa=(titulo,pausa=24000,frase='Esta nave tocó el Sol, y no se derritió. Después siguió')=>{
    let t=0
    const palabras=frase.split(' ').map(palabra=>{ const p={palabra,inicio:t,fin:t+14400,toma:'a'}; t+=palabra==='Sol,' ? 14400+pausa : 14400; return p })
    const {callar,tiempos}=guiarTitulo({parametros:{titulo},palabras,limite:480000,instante:n=>Math.round(n*30/TASA),idioma:'es'})
    return [callar,tiempos.titulo]
  }
  // «derritió.» termina a los 3,2 s; la frase que sigue empieza ahí mismo.
  assert.deepEqual(conPausa('ESTA NAVE TOCÓ EL SOL Y NO SE DERRITIÓ'),[[0,1,2,3,4,5,6,7,8],96])
  // Si el título llega solo hasta la pausa, se va cuando la voz vuelve, como siempre.
  assert.deepEqual(conPausa('ESTA NAVE TOCÓ EL SOL'),[[0,1,2,3,4],60])
  // Con una pausa larga la frase termina pasados los 4 s: no la espera, y se va a los 2 s.
  assert.deepEqual(conPausa('ESTA NAVE TOCÓ EL SOL Y NO SE DERRITIÓ',96000),[[0,1,2,3,4],60])
  // Justo en el límite: «derritió.» termina a los 4 s y el título llega hasta ahí, no más.
  assert.deepEqual(conPausa('ESTA NAVE TOCÓ EL SOL Y NO SE DERRITIÓ',62400),[[0,1,2,3,4,5,6,7,8],120])
  assert.deepEqual(conPausa('ESTA NAVE TOCÓ EL SOL Y NO SE DERRITIÓ',62401),[[0,1,2,3,4],60])
})

test('a number is read one way: whole, with its unit, in the language of the script',()=>{
  for (const [idioma,casos] of Object.entries({
    es:{'930':'novecientos treinta','2024,':'dos mil veinticuatro','2.024':'dos mil veinticuatro','3,8':'tres coma ocho','3.8':'tres coma ocho','0.125':'cero coma uno dos cinco','1.234,56':'mil doscientos treinta y cuatro coma cinco seis',
      '50%':'cincuenta por ciento','$5':'dolares cinco','30°C':'treinta grados','-5':'menos cinco','007':'cero cero siete','A320':'A trescientos veinte','10-20':'diez-veinte','²':'²',km:'km',constructor:'constructor'},
    en:{'2024':'twenty twenty-four','2005':'two thousand five','1,999':'one thousand nine hundred ninety-nine','3.8':'three point eight','50%':'fifty per cent'}
  })) for (const [escrito,leido] of Object.entries(casos)) assert.equal(leer(escrito,idioma),leido)
  // «km» or «m» is a unit only after a number.
  assert.deepEqual([leer('km','es',true),leer('m','es'),leer('más','es',true)],['kilometros','m','más'])
  // A dash on its own is not a minus.
  assert.equal(leer('-','es'),'-')
})
