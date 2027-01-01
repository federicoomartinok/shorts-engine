// The English names of the script and the word timings: each one gives the same hash and the
// same timeline as the Spanish one, whether it comes alone, mixed or with all the others.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority,tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCanvas } from '@napi-rs/canvas'
import { chequear } from '../src/index.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { toInternal } from '../src/names.mjs'
import { leer } from '../src/leer.mjs'
import { voz,wav } from './voces.mjs'
import { minimo } from './minimo.mjs'

setPriority(10)
const dir=mkdtempSync(join(tmpdir(),'names-'))
test.after(()=>rmSync(dir,{recursive:true,force:true}))
const canvas=createCanvas(2400,2400), ctx=canvas.getContext('2d')
ctx.fillStyle='#345'
ctx.fillRect(0,0,2400,2400)
const images={photo:join(dir,'photo.png')}
writeFileSync(images.photo,canvas.encodeSync('png'))
const musicFile=join(dir,'tone.wav')
wav(musicFile,Float32Array.from({length:3*48000},(_,i)=>.2*Math.sin(i/20)))
const font=join(dir,'own.ttf')
copyFileSync('assets/archivo/ArchivoSemiCondensed-Black.ttf',font)

// Scripts with the Spanish names. Together they use every field and every fixed word.
const WORDS={a:[{palabra:'one',inicio:4800,fin:19200},{palabra:'two',inicio:19200,fin:38400}]}
const HEAD={version:1,fps:24,idioma:'en',total:0,salidas:[{id:'wide',formato:'horizontal',zonas:[
  {nombre:'n',arriba:60,derecha:100,abajo:50,izquierda:90}]}]}
const scene=(anim,parametros,more)=>({...HEAD,escenas:[{id:'s',anim,parametros,ventana:48000,voz:[],...more}]})
const photo={imagen:'photo'}
const fill={...photo,modo:'llena'}
const spoken={voz:[{toma:'a',frase:'one two'}]}
const moves=tipo=>scene('imagen',{...fill,centro:{x:.4,y:.6},movimiento:{tipo,velocidad:3}})
const position=lugar=>({...scene('imagen',{...photo,titulo:'Hi',lugar},spoken),estilo:{lugar}})
const SCRIPTS={
  card:{...scene('tarjeta',{rotulo:'L',texto:'Big text',destacado:'Big'},
    {...spoken,recortarVoz:true,subtitulos:{palabras:1,renglones:2,pausa:9600,enfasis:['one']},veredicto:{valor:'CIERTO',en:'fin-0.5'}}),
  total:1,estilo:{letra:font,tamano:'chico',lugar:70,titulo:{dura:2},entrada:'golpe',resaltar:false,
    colores:{texto:'#FFFFFF',contorno:'#101010',resaltado:'#4CC9FF',fondo:'#202020'}}},
  blocks:{...scene('tarjeta',{texto:'T'},{ventana:undefined,voz:[{toma:'a',frase:'one two',pausa:9600}],
    subtitulos:{bloques:[{texto:'one two',inicio:4800,fin:38400}]},veredicto:{valor:'FALSO',en:.5}}),
  total:1,estilo:{tamano:'grande',entrada:'suave',titulo:{dura:'escena'}}},
  music:{...scene('tarjeta',{texto:'T'},spoken),audio:{musica:{volumen:-15,subida:4,desde:.5,entrada:.2}}},
  image:scene('imagen',{...photo,modo:'entera',recorte:{x:.1,y:.1,ancho:.8,alto:.8},inicio:1,velocidad:2,final:'congelar',
    transicion:'golpe',titulo:'The title',destacado:'title',fuente:'Me',lugar:'centro',horizontal:{modo:'llena',centro:{x:.4}}}),
  protect:scene('imagen',{...photo,vertical:{modo:'entera'},horizontal:{modo:'llena',proteger:{x:.4,y:.4,ancho:.2,alto:.2}}}),
  shots:scene('imagen',{planos:[photo,{...photo,en:'fin-0.5',horizontal:{modo:'llena',centro:{y:.5}}}]}),
  fact:scene('dato',{...photo,etiqueta:'Speed',valor:20,detalle:'per hour',prefijo:'+',sufijo:'%',decimales:1,contar:true,
    dice:'two',en:0,lugar:'abajo',dura:'escena',fuente:'Me'},spoken),
  closing:scene('cierre',{...photo,pregunta:'Which one?',opciones:['A','B'],indicacion:'Comment',en:0,lugar:'arriba',fuente:'Me',destacado:'Which'}),
  // Each position, and each way to move.
  ...Object.fromEntries(['arriba','centro','abajo'].map(l=>['position '+l,position(l)])),
  ...Object.fromEntries(['acercar','alejar','izquierda','derecha','arriba','abajo'].map(t=>['motion '+t,moves(t)]))
}

// script, place and English name. The place is written with the Spanish names. With = it is a
// fixed word; without it, the last name of the place.
const CASES=`
card idioma language
card estilo style
card salidas outputs
card escenas scenes
card salidas/0/formato format
card salidas/0/zonas margins
card salidas/0/zonas/0/nombre name
card salidas/0/zonas/0/arriba top
card salidas/0/zonas/0/derecha right
card salidas/0/zonas/0/abajo bottom
card salidas/0/zonas/0/izquierda left
card escenas/0/voz voice
card escenas/0/parametros params
card escenas/0/ventana duration
card escenas/0/recortarVoz trimVoice
card escenas/0/subtitulos captions
card escenas/0/veredicto verdict
card escenas/0/veredicto/valor value
card escenas/0/veredicto/valor =TRUE
card escenas/0/veredicto/en at
card escenas/0/veredicto/en =end-0.5
card escenas/0/voz/0/toma take
card escenas/0/voz/0/frase phrase
card escenas/0/subtitulos/palabras maxWords
card escenas/0/subtitulos/renglones maxLines
card escenas/0/subtitulos/pausa pause
card escenas/0/subtitulos/enfasis highlight
card estilo/letra font
card estilo/tamano size
card estilo/tamano =small
card estilo/lugar position
card estilo/titulo title
card estilo/titulo/dura duration
card estilo/entrada entrance
card estilo/entrada =punch
card estilo/resaltar highlight
card estilo/colores colors
card estilo/colores/texto text
card estilo/colores/contorno outline
card estilo/colores/resaltado highlight
card estilo/colores/fondo background
card escenas/0/anim =card
card escenas/0/parametros/rotulo label
card escenas/0/parametros/texto text
card escenas/0/parametros/destacado highlight
blocks escenas/0/voz/0/pausa pause
blocks escenas/0/subtitulos/bloques blocks
blocks escenas/0/subtitulos/bloques/0/texto text
blocks escenas/0/subtitulos/bloques/0/inicio start
blocks escenas/0/subtitulos/bloques/0/fin end
blocks escenas/0/veredicto/valor =FALSE
blocks estilo/tamano =large
blocks estilo/entrada =soft
blocks estilo/titulo/dura =scene
music audio/musica music
music audio/musica/volumen volume
music audio/musica/subida pauseBoost
music audio/musica/desde start
music audio/musica/entrada fadeIn
image escenas/0/anim =image
image escenas/0/parametros/imagen image
image escenas/0/parametros/modo mode
image escenas/0/parametros/modo =fit
image escenas/0/parametros/recorte crop
image escenas/0/parametros/recorte/ancho width
image escenas/0/parametros/recorte/alto height
image escenas/0/parametros/inicio start
image escenas/0/parametros/velocidad speed
image escenas/0/parametros/final atEnd
image escenas/0/parametros/final =freeze
image escenas/0/parametros/transicion transition
image escenas/0/parametros/transicion =punch
image escenas/0/parametros/titulo title
image escenas/0/parametros/destacado highlight
image escenas/0/parametros/fuente credit
image escenas/0/parametros/lugar position
image escenas/0/parametros/horizontal/modo =fill
image escenas/0/parametros/horizontal/centro focus
protect escenas/0/parametros/vertical/modo mode
protect escenas/0/parametros/vertical/modo =fit
protect escenas/0/parametros/horizontal/proteger protect
protect escenas/0/parametros/horizontal/proteger/ancho width
protect escenas/0/parametros/horizontal/proteger/alto height
shots escenas/0/parametros/planos shots
shots escenas/0/parametros/planos/1/imagen image
shots escenas/0/parametros/planos/1/en at
shots escenas/0/parametros/planos/1/en =end-0.5
shots escenas/0/parametros/planos/1/horizontal/modo mode
shots escenas/0/parametros/planos/1/horizontal/modo =fill
fact escenas/0/anim =fact
fact escenas/0/parametros/imagen image
fact escenas/0/parametros/etiqueta label
fact escenas/0/parametros/valor value
fact escenas/0/parametros/detalle detail
fact escenas/0/parametros/prefijo prefix
fact escenas/0/parametros/sufijo suffix
fact escenas/0/parametros/decimales decimals
fact escenas/0/parametros/contar countUp
fact escenas/0/parametros/dice spoken
fact escenas/0/parametros/en at
fact escenas/0/parametros/lugar position
fact escenas/0/parametros/lugar =bottom
fact escenas/0/parametros/dura duration
fact escenas/0/parametros/dura =scene
fact escenas/0/parametros/fuente credit
closing escenas/0/anim =closing
closing escenas/0/parametros/pregunta question
closing escenas/0/parametros/opciones options
closing escenas/0/parametros/indicacion hint
closing escenas/0/parametros/en at
closing escenas/0/parametros/lugar position
closing escenas/0/parametros/lugar =top
closing escenas/0/parametros/fuente credit
closing escenas/0/parametros/destacado highlight
position_arriba estilo/lugar =top
position_arriba escenas/0/parametros/lugar =top
position_centro estilo/lugar =center
position_centro escenas/0/parametros/lugar =center
position_abajo estilo/lugar =bottom
position_abajo escenas/0/parametros/lugar =bottom
motion_acercar escenas/0/parametros/centro focus
motion_acercar escenas/0/parametros/movimiento motion
motion_acercar escenas/0/parametros/movimiento/tipo type
motion_acercar escenas/0/parametros/movimiento/velocidad speed
motion_acercar escenas/0/parametros/movimiento/tipo =zoom-in
motion_alejar escenas/0/parametros/movimiento/tipo =zoom-out
motion_izquierda escenas/0/parametros/movimiento/tipo =left
motion_derecha escenas/0/parametros/movimiento/tipo =right
motion_arriba escenas/0/parametros/movimiento/tipo =up
motion_abajo escenas/0/parametros/movimiento/tipo =down
words a/0/palabra word
words a/0/inicio start
words a/0/fin end`.trim().split('\n').map(line=>{
  const [script,place,english]=line.split(' ')
  return {script:script.replace('_',' '),place:place.split('/'),english}
})

// A copy with one place changed, keeping the order of the fields.
function change(value,[key,...rest],english) {
  assert.ok(Object.hasOwn(value,key),key)
  if (Array.isArray(value)) return value.with(key,change(value[key],rest,english))
  return Object.fromEntries(Object.entries(value).map(([k,v])=>k!==key ? [k,v] :
    rest.length ? [k,change(v,rest,english)] : english.startsWith('=') ? [k,english.slice(1)] : [english,v]))
}
const options=script=>({palabras:WORDS,imagenes:images,...(script.audio?.musica || script.audio?.music ? {musica:musicFile} : {})})
async function run(script,more) {
  const warnings=[]
  const lines=await chequear(script,{...options(script),alAvisar:a=>{ if (a.codigo!=='VERSION_NO_PROBADA') warnings.push(a) },...more})
  // The text of the timeline also compares the order of its fields.
  return {text:JSON.stringify(lines),lines,layout:lines.map(l=>l.composicion),warnings}
}
const spanish=new Map()
const expected=name=>{
  if (!spanish.has(name)) spanish.set(name,run(SCRIPTS[name]))
  return spanish.get(name)
}
function same(result,wanted) {
  assert.equal(result.lines[0].huella,wanted.lines[0].huella)
  assert.equal(result.text,wanted.text)
  assert.deepEqual(result.layout,wanted.layout)
  assert.deepEqual(result.warnings,wanted.warnings)
}

for (const {script,place,english} of CASES) test([script,place.join('/'),english].join(' '),async()=>{
  const name=script==='words' ? 'card' : script
  same(script==='words' ? await run(SCRIPTS.card,{palabras:change(WORDS,place,english)}) :
    await run(change(SCRIPTS[name],place,english)),await expected(name))
})

// The whole script at once. Deeper places go first, and a word before its field: the places use the Spanish names.
const isWord=c=>c.english.startsWith('=')
const english=(value,cases)=>cases.toSorted((a,b)=>b.place.length-a.place.length || isWord(b)-isWord(a))
  .reduce((v,c)=>change(v,c.place,c.english),value)
const wordCases=CASES.filter(c=>c.script==='words').flatMap(c=>[c,{...c,place:['a','1',c.place[2]]}])
for (const name of Object.keys(SCRIPTS)) test(name+': all its names at once',async()=>{
  const all=english(SCRIPTS[name],CASES.filter(c=>c.script===name))
  same(await run(all,{palabras:english(WORDS,wordCases)}),await expected(name))
})

// What the schemas of the engine accept, seen from outside, against the list above.
test('no field of the animations is missing from the cases',()=>{
  const SAME=['x','y','clip','vertical','horizontal']
  const covered=(anim,path)=>CASES.some(c=>!isWord(c) && SCRIPTS[c.script]?.escenas[0].anim===anim &&
    c.place.slice(0,3).join('/')==='escenas/0/parametros' && c.place.at(-1)===path)
  for (const [anim,{esquema}] of Object.entries(MODULOS)) for (const field of Object.keys(esquema.properties)) {
    const shared=Object.hasOwn(MODULOS.cierre.esquema.properties,field) && Object.hasOwn(MODULOS.imagen.esquema.properties,field)
    assert.ok(SAME.includes(field) || covered(anim,field) || shared && covered('imagen',field),anim+' '+field)
  }
})

// Every shared field of a background, in each place where it can be written.
test('the fields of a background work in every animation, format and shot',()=>{
  const old={imagen:'i',modo:'llena',proteger:{ancho:1,alto:1},recorte:{ancho:1,alto:1},centro:{x:0},inicio:1,velocidad:1,
    final:'congelar',movimiento:{tipo:'acercar',velocidad:2},transicion:'golpe'}
  const now={image:'i',mode:'fill',protect:{width:1,height:1},crop:{width:1,height:1},focus:{x:0},start:1,speed:1,
    atEnd:'freeze',motion:{type:'zoom-in',speed:2},transition:'punch'}
  const params=(one,shots)=>({...one,vertical:one,horizontal:one,[shots]:[{...one,vertical:one,horizontal:one}]})
  for (const [anim,card] of [['imagen','image'],['dato','fact'],['cierre','closing']])
    assert.deepEqual(toInternal({scenes:[{anim:card,params:params(now,'shots')}]})[0],
      {escenas:[{anim,parametros:params(old,'planos')}]})
})

test('a script with the Spanish names is not touched',()=>{
  for (const script of Object.values(SCRIPTS)) {
    const [result,timings]=toInternal(script,WORDS)
    assert.equal(result,script)
    assert.equal(timings,WORDS)
  }
  // Nor is anything that is not a script: validation is the one that judges it.
  for (const odd of [undefined,null,5,'end',[],{escenas:null},{escenas:[null,7,{anim:3}]},{salidas:{top:1}}])
    assert.equal(toInternal(odd,odd)[0],odd)
})

test('names and texts chosen by the user are never translated',async()=>{
  const words={end:[{word:'end',start:4800,end:38400}]}
  const script={...HEAD,outputs:HEAD.salidas,escenas:[{id:'top',anim:'fact',duration:48000,
    params:{image:'image',label:'scene',value:'fill',credit:'top'},voice:[{take:'end',phrase:'end'}]}]}
  delete script.salidas
  const [line]=await chequear(script,{palabras:words,imagenes:{image:images.photo}})
  const [e]=line.escenas
  assert.deepEqual([e.id,e.voz[0].toma,e.parametros.etiqueta,e.parametros.valor,e.parametros.fuente,e.parametros.imagen],
    ['top','end','scene','fill','top','image'])
  // A spoken word after @ is not the end of the scene.
  assert.equal(toInternal({scenes:[{verdict:{at:'@end'}}]})[0].escenas[0].veredicto.en,'@end')
  for (const [at,en] of [['end','fin'],['end-2','fin-2'],['ending','ending'],[3,3]])
    assert.equal(toInternal({scenes:[{verdict:{at}}]})[0].escenas[0].veredicto.en,en)
})

test('both names with the same value count once',async()=>{
  const twice=structuredClone(SCRIPTS.card)
  Object.assign(twice,{language:'en',style:{font,size:'small',position:70,title:{duration:2},entrance:'punch',highlight:false,
    colors:{background:'#202020',text:'#FFFFFF',outline:'#101010',highlight:'#4CC9FF'}}})
  Object.assign(twice.escenas[0],{duration:48000,verdict:{at:'end-0.5',value:'TRUE'}})
  twice.escenas[0].parametros.label='L'
  const words={a:WORDS.a.map(w=>({...w,word:w.palabra,start:w.inicio,end:w.fin}))}
  same(await run(twice,{palabras:words}),await expected('card'))
  // A name without a value is not given.
  const unset=structuredClone(SCRIPTS.card)
  Object.assign(unset.escenas[0],{duration:undefined})
  same(await run(unset),await expected('card'))
})

test('both names with different values: every conflict, with its place and both names',async()=>{
  const script=structuredClone(SCRIPTS.card)
  script.language='es'
  script.salidas[0].format='vertical'
  Object.assign(script.escenas[0],{duration:96000})
  script.escenas[0].parametros.text='Other'
  const words=structuredClone(WORDS)
  words.a[1].end=40000
  await assert.rejects(run(script,{palabras:words}),e=>{
    assert.equal(e.codigo,'NAME_CONFLICT')
    assert.deepEqual(e.errores.map(d=>[d.codigo,d.campo,d.nombre,d.otro,d.escena,d.salida]),[
      ['NAME_CONFLICT','salidas/0/formato','formato','format',undefined,'wide'],
      ['NAME_CONFLICT','escenas/0/parametros/texto','texto','text','s',undefined],
      ['NAME_CONFLICT','escenas/0/ventana','ventana','duration','s',undefined],
      ['NAME_CONFLICT','idioma','idioma','language',undefined,undefined],
      ['NAME_CONFLICT','palabras/a/1/fin','fin','end',undefined,undefined]
    ])
    assert.equal(e.errores[2].ingles,'Scene s, Field escenas/0/ventana — ventana and duration are two names for the same setting and have different values. Keep only one.')
    assert.equal(e.errores[3].mensaje,'idioma NAME_CONFLICT: idioma and language have different values')
    return true
  })
})

test('a custom module keeps its own names, even with the name of a built-in one',async()=>{
  const own=(nombre,more)=>({...minimo,nombre,esquema:{...minimo.esquema,required:[],properties:{...minimo.esquema.properties,
    text:{type:'string'},position:{type:'string'},...more}},ejemplo:{text:'x'},
  componer:{horizontal:({parametros:p,...rest},...args)=>minimo.componer.horizontal({...rest,parametros:{...p,texto:p.text}},...args)}})
  const params={text:'Bar',position:'top'}
  for (const [anim,modulos] of [['own',{...MODULOS,own:own('own')}],['card',{...MODULOS,card:own('card')}],['tarjeta',{tarjeta:own('tarjeta')}]]) {
    const script=scene(anim,params)
    const wanted=await run(script,{modulos})
    const {text,position}=wanted.lines[0].escenas[0].parametros
    assert.deepEqual({text,position},params)
    assert.equal(wanted.lines[0].escenas[0].anim,anim)
    // The scene around it still takes the English names.
    const {escenas:[{ventana,parametros,voz:voice,...rest}],...head}=script
    same(await run({...head,scenes:[{id:rest.id,anim,params:parametros,duration:ventana,voice}]},{modulos}),wanted)
  }
  // Without the built-in card there is nothing for the English name to mean.
  await assert.rejects(run(scene('card',params),{modulos:{tarjeta:own('tarjeta')}}),{codigo:'VALOR_INVALIDO'})
})

test('the command reads the English names, with a recording and a font of the project',()=>{
  const project=join(dir,'project')
  mkdirSync(join(project,'voz'),{recursive:true})
  copyFileSync(font,join(project,'own.ttf'))
  wav(join(project,'voz/a.wav'),voz('one two').audio)
  const script={version:1,fps:24,language:'en',total:0,style:{font:'own.ttf'},outputs:[{id:'wide',format:'horizontal',margins:[
    {name:'n',top:60,right:100,bottom:50,left:90}]}],scenes:[{id:'s',anim:'card',params:{text:'T'},voice:[{take:'a',phrase:'one two'}]}]}
  const write=s=>writeFileSync(join(project,'escenas.json'),JSON.stringify(s))
  const check=()=>spawnSync(process.execPath,[fileURLToPath(new URL('../src/comando.mjs',import.meta.url)),'check',project],
    {encoding:'utf8',windowsHide:true,cwd:dir})
  write(script)
  let r=check()
  assert.deepEqual([r.status,r.stdout],[0,'Check passed.\n'],r.stderr)
  // The number of the phrase comes from the order of the script.
  copyFileSync(join(project,'voz/a.wav'),join(project,'voz/a.mp3'))
  assert.match(check().stderr,/^GRABACION_REPETIDA: Take a, Phrase 1 /)
  write({...script,idioma:'es'})
  r=check()
  assert.equal(r.status,1)
  assert.match(r.stderr,/^NAME_CONFLICT: Field idioma — idioma and language are two names/)
})

test('a project folder read from code takes the English names',()=>{
  const folder=join(dir,'folder')
  mkdirSync(folder)
  writeFileSync(join(folder,'escenas.json'),JSON.stringify(english(SCRIPTS.card,CASES.filter(c=>c.script==='card'))))
  writeFileSync(join(folder,'palabras.json'),JSON.stringify(english(WORDS,wordCases)))
  const read=leer(folder)
  writeFileSync(join(folder,'escenas.json'),JSON.stringify(SCRIPTS.card))
  writeFileSync(join(folder,'palabras.json'),JSON.stringify(WORDS))
  assert.equal(JSON.stringify(read),JSON.stringify(leer(folder)))
  assert.equal(JSON.parse(readFileSync(join(folder,'palabras.json'))).a.length,2)
})
