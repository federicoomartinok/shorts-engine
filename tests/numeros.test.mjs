import test from 'node:test'
import assert from 'node:assert/strict'
import { cifras, menciones } from '../src/numeros.mjs'
import { guiarNumero } from '../src/guia.mjs'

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
  ['only [nine hundred thirty,] here',{valor:930,sufijo:' °C'}],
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

test('otra cantidad no es el número: queda, y se avisa que hay dudas',()=>{
  revisar([['son tres mil personas',{valor:3},true],['casi mil grados',{valor:930,sufijo:' °C'},true],
    ['media docena de huevos',{valor:6},true]],'es')
  revisar([['twenty-two of them',{valor:2},true]],'en')
})

test('con unidad en pantalla, la voz la dice o la frase termina ahí',()=>{
  const km={valor:2,sufijo:' km'}, grados={valor:40,sufijo:' °C'}
  revisar([
    ['dos personas caminaron [dos kilómetros]',km,true],
    ['dos personas caminaron mucho',km,true],
    ['caminaron [dos.] Después pararon',km],
    ['caminaron [dos,] y pararon',km],
    ['caminaron [dos]',km],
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
  const palabras='caminaron dos y pararon'.split(' ')
  assert.deepEqual(menciones(palabras,km,'es').tramos,[])
  assert.deepEqual(menciones(palabras,km,'es',{corta:i=>i===1}).tramos,[{desde:1,hasta:2}])
})

test('un valor repetido sin nada que lo aclare no se elige',()=>{
  revisar([['tres naves y luego tres sondas',{valor:3},true],['son tres. Y tres más',{valor:3},true]],'es')
  assert.equal(menciones('tres naves y luego tres sondas'.split(' '),{valor:3},'es',{repetidas:true}).tramos.length,2)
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
  revisar([['about five and a half miles',{valor:5},true],['a 5 1/2 mile walk',{valor:5},true],
    ['forty odd ships',{valor:40},true]],'en')
})

test('una cifra se lee según el idioma, y sin él dos lecturas son una duda',()=>{
  assert.deepEqual([cifras('3.000','es').valores,cifras('3.000','en').valores,cifras('3,000','en').valores],[[3000],[3],[3000]])
  // Si en ese idioma no se puede leer, hay una sola lectura posible.
  assert.deepEqual([cifras('3.5','es').valores,cifras('0.125','es').valores,cifras('1,234.5','es').valores],[[3.5],[0.125],[1234.5]])
  assert.deepEqual(cifras('3.000').valores,[3000,3])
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
  [0,'llega a novecientos treinta. Y se funde',2],[0,'llega a casi mil grados',0],[0,'novecientos treinta tornillos a 930 grados',2],
  [1,'Dos personas caminaron dos kilómetros',2],[1,'Dos personas caminaron 2 km',2],[1,'dos kilómetros y medio de largo',0],[1,'dos veces caminaron',0],
  [2,'El 40% de la nave llega a 40 grados',2],[2,'El 40% de la nave se calienta',0],[2,'cuarenta minutos a cuarenta grados',2],[2,'menos cuarenta grados afuera',0],
  [3,'Las 3.000 personas lo vieron',0],[3,'Las tres personas lo vieron',1],[3,'tres de los tres',0],[3,'tres mil naves',0],[3,'las 3, dicen',1],
  [4,'Son cinco y medio en total',0],[4,'Son cinco en total',1],[4,'Son cinco, seis o siete',0],[4,'a las 5:30 salió',0],
  [5,'cuesta cuarenta dólares',2],[5,'cuesta $40 nomás',1],[5,'cuesta cuarenta euros',0],[5,'cuarenta naves de cuarenta dólares',2]
],en:[
  [0,'it only reaches about nine hundred and thirty degrees',5],[0,'nine hundred thirty bolts at 930 degrees',2],[0,'about nine hundred thirty here',0],
  [1,'Two people walked two kilometers',2],[1,'two and a half kilometers',0],[1,'two miles away',0],[1,'They walked two.',1],
  [2,'About 40% of it reaches 40 degrees',2],[2,'forty percent of it',0],[2,'minus forty degrees outside',0],
  [3,'The 3,000 people saw it',0],[3,'three of them left',1],[3,'three thousand ships',0],[4,'five and a half in total',0],[4,'five in total',1],
  [5,'it costs forty dollars',2],[5,'forty ships at $40 each',1],[5,'it costs forty euros',0]
]}
const TASA=48000
// Cada palabra dura 0,3 s. El número está en pantalla desde el cuadro en.
function guiar(frase,parametros,idioma,en=0) {
  const palabras=frase.split(' ').map((palabra,i)=>({palabra,inicio:i*14400,fin:(i+1)*14400,toma:'a'}))
  const {callar,avisos,errores}=guiarNumero({parametros:{...parametros,en},palabras,instante:n=>Math.round(n*30/TASA),inicio:0,fps:30,idioma})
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

test('sin cantidades no hay nada que buscar',()=>revisar([
  ['una nave con un escudo',{valor:930}],
  // Un texto que no es un número no calla la palabra igual que se dice.
  ['tiene su propia cámara',{valor:'PROPIA CÁMARA'}],
  ['nunca se derritió',{valor:'NUNCA'}]
],'es'))
