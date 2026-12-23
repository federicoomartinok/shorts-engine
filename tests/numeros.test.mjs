import test from 'node:test'
import assert from 'node:assert/strict'
import { menciones } from '../src/numeros.mjs'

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
  ['only [nine hundred thirty] here',{valor:930,sufijo:' °C'}],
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

test('sin cantidades no hay nada que buscar',()=>revisar([
  ['una nave con un escudo',{valor:930}],
  // Un texto que no es un número no calla la palabra igual que se dice.
  ['tiene su propia cámara',{valor:'PROPIA CÁMARA'}],
  ['nunca se derritió',{valor:'NUNCA'}]
],'es'))
