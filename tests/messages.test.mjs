// The names in errors and warnings are the ones the person wrote: the same mistake in both
// languages names the right field, and the old sentences do not change.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority,tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCanvas } from '@napi-rs/canvas'
import { chequear } from '../src/index.mjs'
import { catalogo,diagnostico,errorTexto,withNames } from '../src/errores.mjs'
import { leer } from '../src/leer.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { spanishNames,toInternal } from '../src/names.mjs'
import { voz,wav } from './voces.mjs'
import { minimo } from './minimo.mjs'

setPriority(10)
const dir=mkdtempSync(join(tmpdir(),'messages-'))
test.after(()=>rmSync(dir,{recursive:true,force:true}))
const canvas=createCanvas(2400,2400), ctx=canvas.getContext('2d')
ctx.fillStyle='#345'
ctx.fillRect(0,0,2400,2400)
const images={photo:join(dir,'photo.png'),other:join(dir,'other.png')}
for (const file of Object.values(images)) writeFileSync(file,canvas.encodeSync('png'))

// Each script is written once, and n chooses the name: the old one or the English one.
const OLD=old=>old, NEW=(old,english)=>english
const timings=n=>({a:[{[n('palabra','word')]:'one',[n('inicio','start')]:4800,[n('fin','end')]:19200},
  {[n('palabra','word')]:'two',[n('inicio','start')]:19200,[n('fin','end')]:38400}]})
const script=(n,scene,more)=>({version:1,fps:24,total:0,[n('idioma','language')]:'en',
  [n('salidas','outputs')]:[{id:'wide',[n('formato','format')]:'horizontal',[n('zonas','margins')]:[
    {[n('nombre','name')]:'n',[n('arriba','top')]:60,[n('derecha','right')]:100,[n('abajo','bottom')]:50,[n('izquierda','left')]:90}]}],
  [n('escenas','scenes')]:[scene],...more})
const scene=(n,anim,params,more)=>({id:'s',anim:n(...anim),[n('parametros','params')]:params,
  [n('ventana','duration')]:48000,[n('voz','voice')]:[],...more})
const CARD=['tarjeta','card'], IMAGE=['imagen','image'], FACT=['dato','fact'], CLOSING=['cierre','closing']
const spoken=n=>({[n('voz','voice')]:[{[n('toma','take')]:'a',[n('frase','phrase')]:'one two'}]})
const card=(n,more,rest)=>script(n,scene(n,CARD,{[n('texto','text')]:'T'},more),rest)
const image=(n,params,more,rest)=>script(n,scene(n,IMAGE,{[n('imagen','image')]:'photo',...params},more),rest)
const fact=(n,params,more)=>script(n,scene(n,FACT,{[n('imagen','image')]:'photo',[n('etiqueta','label')]:'L',
  [n('valor','value')]:20,...params},{...spoken(n),...more}))
const without=(object,key)=>Object.fromEntries(Object.entries(object).filter(([k])=>k!==key))

async function run(input,palabras,options) {
  const found=[]
  const given={palabras,imagenes:images,alAvisar:a=>{ if (a.codigo!=='VERSION_NO_PROBADA') found.push(a) },...options}
  try { await chequear(input,given) }
  catch(e) {
    assert.ok(e.errores,e.stack)
    found.push(...e.errores)
  }
  return found
}
const text=(found,codigo)=>{
  const d=found.find(x=>x.codigo===codigo)
  assert.ok(d,codigo+' not in '+JSON.stringify(found.map(x=>x.ingles)))
  return d.ingles
}

// The code, the script with the mistake, and the whole sentence with the names of each language.
const MISTAKES=[
  ['CAMPO_FALTA',n=>{ const s=card(n); delete s[n('escenas','scenes')][0][n('parametros','params')]; return s },
    n=>`Scene s, Field ${n('escenas/0/parametros','scenes/0/params')} — A required field is missing. Add it to the input.`],
  ['CAMPO_FALTA',n=>script(n,scene(n,CARD,{})),
    n=>`Scene s, Field ${n('escenas/0/parametros/texto','scenes/0/params/text')} — A required field is missing. Add it to the input.`],
  ['CAMPO_DESCONOCIDO',n=>image(n,{[n('movimiento','motion')]:{nope:1}}),
    n=>`Scene s, Field ${n('escenas/0/parametros/movimiento/nope','scenes/0/params/motion/nope')} — This field is not supported. Remove it or correct its spelling.`],
  ['CAMPO_DESCONOCIDO',n=>card(n,{placa:true}),
    n=>`Scene s, Field ${n('escenas','scenes')}/0/placa — Text has no box behind it anymore. Remove placa; change the look with ${n('estilo','style')}.`],
  ['TIPO_INVALIDO',n=>card(n,{[n('ventana','duration')]:'long'}),
    n=>`Scene s, Field ${n('escenas/0/ventana','scenes/0/duration')} — The value has the wrong type. Use integer.`],
  ['LIMITE_INVALIDO',n=>card(n,{},{audio:{[n('musica','music')]:{[n('volumen','volume')]:5}}}),
    n=>`Field audio/${n('musica/volumen','music/volume')} — The value is outside the allowed range. Use at most 0.`],
  ['VALOR_INVALIDO',n=>image(n,{[n('modo','mode')]:'x'}),
    n=>`Scene s, Field ${n('escenas/0/parametros/modo','scenes/0/params/mode')} — This value is not supported. Choose from ${n('entera, llena','fit, fill')}.`],
  ['VALOR_INVALIDO',n=>image(n,{[n('movimiento','motion')]:{[n('tipo','type')]:'x'}}),
    n=>`Scene s, Field ${n('escenas/0/parametros/movimiento/tipo','scenes/0/params/motion/type')} — This value is not supported. Choose from ${n('acercar, alejar, izquierda, derecha, arriba, abajo','zoom-in, zoom-out, left, right, up, down')}.`],
  ['VALOR_INVALIDO',n=>({...card(n),[n('escenas','scenes')]:[{...scene(n,CARD,{[n('texto','text')]:'T'}),anim:'x'}]}),
    n=>`Scene s, Field ${n('escenas','scenes')}/0/anim — This value is not supported. Choose from ${n('tarjeta, imagen, dato, cierre','card, image, fact, closing')}.`],
  ['VALOR_INVALIDO',n=>card(n,{[n('veredicto','verdict')]:{[n('valor','value')]:'x',[n('en','at')]:0}}),
    n=>`Scene s, Field ${n('escenas/0/veredicto/valor','scenes/0/verdict/value')} — This value is not supported. Choose from ${n('CIERTO, FALSO','TRUE, FALSE')}, ?.`],
  ['ESTRUCTURA_INVALIDA',n=>card(n,{...spoken(n),[n('subtitulos','captions')]:{}}),
    n=>`Scene s, Field ${n('escenas/0/subtitulos','scenes/0/captions')} — Choose one caption format. Set either ${n('palabras or bloques in subtitulos','maxWords or blocks in captions')}.`],
  ['PATRON_INVALIDO',n=>card(n,{},{[n('estilo','style')]:{[n('colores','colors')]:{[n('contorno','outline')]:'red'}}}),
    n=>`Field ${n('estilo/colores/contorno','style/colors/outline')} — Write the color as # and six digits, such as #4CC9FF.`],
  ['ANCLA_NO_ENCONTRADA',n=>card(n,{...spoken(n),[n('veredicto','verdict')]:{[n('valor','value')]:'?',[n('en','at')]:'@nope'}}),
    n=>`Scene s, Field ${n('veredicto.en','verdict.at')}, Frame 0 (0.000 s), Anchor @nope — The anchor has no matching word. Check the take, spelling and occurrence number.`],
  ['EVENTO_FUERA_DE_ESCENA',n=>card(n,{[n('veredicto','verdict')]:{[n('valor','value')]:'?',[n('en','at')]:n('fin-9','end-9')}}),
    n=>`Scene s, Field ${n('veredicto/en','verdict/at')}, Value ${n('fin-9','end-9')}, Frame -192 (-8.000 s) — The event falls outside the scene. Keep it within frames 0 (0.000 s) through 23 (0.958 s) and allow at least one frame.`],
  ['GLIFO_FALTA',n=>script(n,scene(n,CARD,{[n('texto','text')]:'😀'})),
    n=>`Scene s, Field ${n('parametros/texto','params/text')} — The font cannot display “😀”. Replace these characters.`],
  ['GLIFO_FALTA',n=>card(n,{...spoken(n),[n('subtitulos','captions')]:{[n('palabras','maxWords')]:1,[n('enfasis','highlight')]:['😀']}}),
    n=>`Scene s, Field ${n('enfasis','highlight')} — The font cannot display “😀”. Replace these characters.`],
  ['GLIFO_FALTA',n=>script(n,scene(n,CARD,{[n('texto','text')]:'😀'}),{[n('estilo','style')]:{[n('letra','font')]:'assets/archivo/ArchivoSemiCondensed-Black.ttf'}}),
    n=>`Scene s, Field ${n('parametros/texto','params/text')} — Your font cannot display “😀”. Replace these characters or choose another font in ${n('estilo.letra','style.font')}.`],
  ['LETRA_FALTA',n=>card(n,{},{[n('estilo','style')]:{[n('letra','font')]:'none.ttf'}}),
    n=>`Field ${n('estilo/letra','style/font')} — Cannot find the font none.ttf. Put it next to escenas.json or correct ${n('estilo.letra','style.font')}.`],
  ['COLOR_SIN_CONTRASTE',n=>card(n,{},{[n('estilo','style')]:{[n('colores','colors')]:{[n('texto','text')]:'#222222'}}}),
    n=>`Field ${n('estilo/colores/texto','style/colors/text')} — #222222 is hard to read against the outline #0E0F13: contrast 1.2, minimum 4.5. Use a lighter or darker color, or change ${n('contorno','outline')}.`],
  ['LUGAR_FUERA',n=>card(n,spoken(n),{[n('estilo','style')]:{[n('lugar','position')]:1}}),
    n=>new RegExp(`^Output wide, Field ${n('estilo.lugar','style.position')} — .* at 1% of the height. Set ${n('estilo.lugar','style.position')} from `)],
  ['VENTANA_FALTA',n=>{ const s=card(n); delete s[n('escenas','scenes')][0][n('ventana','duration')]; return s },
    n=>`Scene s — A silent scene needs a duration. Set ${n('ventana','duration')} in samples.`],
  ['VENTANA_CORTA',n=>card(n,{[n('ventana','duration')]:900}),
    n=>`Scene s — The scene is shorter than one frame. Increase ${n('ventana','duration')}.`],
  ['PAUSA_CON_VENTANA',n=>{ const s=card(n,spoken(n)); s[n('escenas','scenes')][0][n('voz','voice')][0][n('pausa','pause')]=9; return s },
    n=>`Scene s — The last pause conflicts with the fixed duration. Remove the final ${n('pausa','pause')} or omit ${n('ventana','duration')}.`],
  ['RECORTE_SIN_VENTANA',n=>{ const s=card(n,{...spoken(n),[n('recortarVoz','trimVoice')]:true}); delete s[n('escenas','scenes')][0][n('ventana','duration')]; return s },
    n=>`Scene s — Trimming needs a duration. Set ${n('ventana or remove recortarVoz','duration or remove trimVoice')}.`],
  ['SUBTITULOS_SIN_VOZ',n=>card(n,{[n('subtitulos','captions')]:{[n('palabras','maxWords')]:1}}),
    n=>`Scene s — Captions need speech. Add a voice take or remove ${n('subtitulos','captions')}.`],
  ['FRASE_EQUIVOCADA',n=>card(n,{[n('voz','voice')]:[{[n('toma','take')]:'a',[n('frase','phrase')]:'one three'}]}),
    n=>`Scene s, Take a, Word 2 — Expected “two” but found “three”. Match ${n('frase','phrase')} to the words in palabras.`],
  ['REGION_FALTA',n=>image(n,{[n('modo','mode')]:n('llena','fill')}),
    n=>`Output wide, Scene s, Image photo — ${n('modo "llena"','mode "fill"')} crops the image. In horizontal, set ${n('proteger','protect')} to the part that must stay visible.`],
  ['REGION_INVALIDA',n=>image(n,{[n('modo','mode')]:n('llena','fill'),[n('proteger','protect')]:{x:.9,y:0,[n('ancho','width')]:.9,[n('alto','height')]:.1}}),
    n=>`Output wide, Scene s, Image photo — The ${n('proteger','protect')} region for horizontal must be inside the image and have a size. Use fractions: x + ${n('ancho','width')} and y + ${n('alto','height')} up to 1, ${n('ancho and alto','width and height')} above 0.`],
  ['RECORTE_INVALIDO',n=>image(n,{[n('recorte','crop')]:{x:.9,y:0,[n('ancho','width')]:.9,[n('alto','height')]:.1}}),
    n=>`Output wide, Scene s, Image photo — ${n('recorte','crop')} must be inside the picture and have a size. Use fractions: x + ${n('ancho','width')} and y + ${n('alto','height')} up to 1, ${n('ancho and alto','width and height')} above 0.`],
  ['MOVIMIENTO_SIN_LLENA',n=>image(n,{[n('movimiento','motion')]:{[n('tipo','type')]:n('acercar','zoom-in')}}),
    n=>`Output wide, Scene s, Image photo — ${n('movimiento needs modo "llena"','motion needs mode "fill"')} in horizontal. Set it, or move ${n('movimiento','motion')} to the format that uses "${n('llena','fill')}".`],
  ['PLANOS_DESORDENADOS',n=>script(n,scene(n,IMAGE,{[n('planos','shots')]:[{[n('imagen','image')]:'photo'},{[n('imagen','image')]:'photo',[n('en','at')]:.5},{[n('imagen','image')]:'photo'}]})),
    n=>`Output wide, Scene s — Give ${n('en','at')} to every shot after the first or to none, in increasing order and inside the scene. The first shot starts with the scene.`],
  ['DESTACADO_NO_ENCONTRADO',n=>image(n,{[n('titulo','title')]:'Hello',[n('destacado','highlight')]:'bye'}),
    n=>`Output wide, Scene s, Field ${n('parametros.destacado','params.highlight')} — “bye” is not in ${n('titulo','title')}. Copy the words as they appear there.`],
  ['DECIMALES_DE_MAS',n=>fact(n,{[n('valor','value')]:1.23456}),
    n=>`Scene s, Field ${n('parametros.valor','params.value')}, Value 1.23456 — This number has more than 3 decimal places. Round ${n('valor','value')}, or set ${n('decimales','decimals')} (0 to 3) to choose how many to show.`],
  ['DICE_NO_ENCONTRADO',n=>fact(n,{[n('dice','spoken')]:'nine'}),
    n=>`Scene s, Field ${n('parametros.dice','params.spoken')} — “nine” is not said while the number is on screen. Copy the words exactly as they appear in ${n('frase','phrase')}, or move ${n('en','at')} earlier.`],
  ['CUENTA_SIN_LUGAR',n=>fact(n,{[n('valor','value')]:2,[n('contar','countUp')]:true,[n('dice','spoken')]:'two',[n('en','at')]:.3}),
    n=>`Output wide, Scene s, Field ${n('parametros.en','params.at')}, Value 2 — The voice says 2 too soon after it appears, so it does not count up. Move ${n('en','at')} earlier or remove ${n('contar','countUp')}.`],
  ['VOZ_SIN_SUBTITULO',n=>image(n,{[n('titulo','title')]:'Hi'},spoken(n)),
    n=>`Output wide, Scene s — The voice says “one two” while the title is on screen, and the title does not have it word for word, so both the title and those captions are shown. Write those words in ${n('titulo','title')}, or shorten ${n('estilo.titulo.dura','style.title.duration')}.`],
  ['BLOQUE_NO_ENTRA',n=>script(n,scene(n,CARD,{[n('texto','text')]:'much too long for one card '.repeat(9)})),
    n=>new RegExp(`^Output wide, Scene s, Field ${n('parametros.texto','params.text')}, Text ID texto,`)]
]
for (const [i,[codigo,input,expected]] of MISTAKES.entries()) test(codigo+' '+i+': the same mistake in both languages',async()=>{
  const old=await run(input(OLD),timings(OLD)), english=await run(input(NEW),timings(NEW))
  for (const [found,n] of [[old,OLD],[english,NEW]]) {
    const wanted=expected(n)
    if (wanted instanceof RegExp) assert.match(text(found,codigo),wanted)
    else assert.ok(found.some(d=>d.ingles===wanted),wanted+'\n'+found.map(d=>d.ingles).join('\n'))
  }
  // Only the text follows the names: what a program reads stays the same.
  assert.deepEqual(english.map(d=>({...d,ingles:''})),old.map(d=>({...d,ingles:''})))
})

test('the word timings: a missing field and a wrong one',async()=>{
  for (const [n,missing,wrong] of [[OLD,'palabras/a/0/fin','palabras/a/1/inicio'],[NEW,'palabras/a/0/end','palabras/a/1/start']]) {
    const words=timings(n)
    delete words.a[0][n('fin','end')]
    words.a[1][n('inicio','start')]='x'
    const found=await run(card(n,spoken(n)),words)
    assert.equal(text(found,'CAMPO_FALTA'),`Field ${missing} — A required field is missing. Add it to the input.`)
    assert.equal(text(found,'TIPO_INVALIDO'),`Field ${wrong} — The value has the wrong type. Use integer.`)
  }
})

test('a mixed script: what was written as it was written, what is missing in English',async()=>{
  // The scene uses the old names and the rest of the script does not.
  const mixed=rest=>({...without(script(NEW,null),'scenes'),escenas:[{...scene(OLD,IMAGE,{imagen:'photo'}),...rest}]})
  const params={imagen:'photo',modo:'llena'}
  assert.equal(text(await run(mixed({parametros:params}),timings(OLD)),'REGION_FALTA'),
    'Output wide, Scene s, Image photo — modo "llena" crops the image. In horizontal, set protect to the part that must stay visible.')
  assert.equal(text(await run(mixed({ventana:900}),timings(OLD)),'VENTANA_CORTA'),
    'Scene s — The scene is shorter than one frame. Increase ventana.')
  assert.equal(text(await run(mixed({ventana:undefined}),timings(OLD)),'VENTANA_FALTA'),
    'Scene s — A silent scene needs a duration. Set ventana in samples.')
  assert.equal(text(await run({...mixed(),escenas:[without(scene(OLD,IMAGE,params),'ventana')]},timings(OLD)),'VENTANA_FALTA'),
    'Scene s — A silent scene needs a duration. Set duration in samples.')
  assert.equal(text(await run(mixed({parametros:{imagen:'photo',modo:'x'}}),timings(OLD)),'VALOR_INVALIDO'),
    'Scene s, Field escenas/0/parametros/modo — This value is not supported. Choose from fit, fill.')
  // English values are not names: the fields of this script are all in Spanish.
  const values=image(OLD,{modo:'fill'})
  assert.equal(text(await run(values,timings(OLD)),'REGION_FALTA'),
    'Output wide, Scene s, Image photo — modo "fill" crops the image. In horizontal, set proteger to the part that must stay visible.')
  // They do decide for the values to choose from.
  assert.equal(text(await run(image(OLD,{modo:'x',transicion:'punch'}),timings(OLD)),'VALOR_INVALIDO'),
    'Scene s, Field escenas/0/parametros/modo — This value is not supported. Choose from fit, fill.')
  // A place where both names were given shows the old one.
  const both=card(NEW,{ventana:9})
  assert.match(text(await run(both,timings(NEW)),'NAME_CONFLICT'),/^Scene s, Field scenes\/0\/ventana — ventana and duration are two names/)
  // Nor do the word timings decide for the script.
  assert.equal(text(await run(card(OLD,{ventana:900}),timings(NEW)),'VENTANA_CORTA'),
    'Scene s — The scene is shorter than one frame. Increase ventana.')
  const silent=card(OLD)
  delete silent.escenas[0].ventana
  assert.equal(text(await run(silent,timings(NEW)),'VENTANA_FALTA'),'Scene s — A silent scene needs a duration. Set ventana in samples.')
})

test('a mixed script: the name comes from the scene, the picture, the format and the take of the mistake',async()=>{
  const two=(first,second)=>{
    const s=script(NEW,null)
    s.scenes=[{...scene(NEW,CARD,{text:'T'}),...first,id:'one'},{...scene(OLD,CARD,{texto:'T'}),...second,id:'two'}]
    return s
  }
  const found=await run(two({duration:900},{ventana:900}),timings(OLD))
  assert.deepEqual(found.map(d=>d.ingles),[
    'Scene one — The scene is shorter than one frame. Increase duration.',
    'Scene two — The scene is shorter than one frame. Increase ventana.'])
  const bad=(w,h)=>({x:.9,y:0,[w]:.9,[h]:.1})
  const shots=script(NEW,scene(NEW,IMAGE,{shots:[{image:'photo',crop:bad('width','height')},{imagen:'other',recorte:bad('ancho','alto')}]}))
  const pictures=(await run(shots,timings(NEW))).filter(d=>d.codigo==='RECORTE_INVALIDO').map(d=>d.ingles)
  assert.equal(pictures.length,2)
  assert.match(pictures[0],/Image photo — crop must .* x \+ width and y \+ height/)
  assert.match(pictures[1],/Image other — recorte must .* x \+ ancho and y \+ alto/)
  const formats=script(NEW,scene(NEW,IMAGE,{image:'photo',horizontal:{crop:bad('width','height')},vertical:{recorte:bad('ancho','alto')}}))
  assert.match(text(await run(formats,timings(NEW)),'RECORTE_INVALIDO'),/— crop must .* x \+ width/)
  const takes=two({voice:[{take:'a',phrase:'one three'}]},{voz:[{toma:'b',frase:'one three'}]})
  assert.deepEqual((await run(takes,{...timings(OLD),b:timings(OLD).a})).map(d=>d.ingles),[
    'Scene one, Take a, Word 2 — Expected “two” but found “three”. Match phrase to the words in palabras.',
    'Scene two, Take b, Word 2 — Expected “two” but found “three”. Match frase to the words in palabras.'])
  // Without a scene in the message, the take is enough.
  const names=toInternal(takes)[2]
  for (const [toma,name] of [['a','phrase'],['b','frase']])
    assert.match(withNames(names,()=>diagnostico('RITMO_DUDOSO',{toma,ritmo:'1',minimo:2,maximo:3})).ingles,new RegExp('The '+name+' has'))
  // The start of a shot is not the start of the number.
  const start=fact(NEW,{spoken:'nine',shots:[{image:'photo'},{image:'photo',en:.5}]})
  delete start.scenes[0].params.image
  assert.match(text(await run(start,timings(NEW)),'DICE_NO_ENCONTRADO'),/or move at earlier/)
})

test('two runs at once, and one after another, do not share names',async()=>{
  const broken=n=>{ const s=card(n); delete s[n('escenas','scenes')][0][n('ventana','duration')]; return s }
  const all=await Promise.all([OLD,NEW,OLD,NEW].map(n=>run(broken(n),timings(n))))
  assert.deepEqual(all.map(f=>/Set (\w+)/.exec(f[0].ingles)[1]),['ventana','duration','ventana','duration'])
  assert.match((await run(broken(OLD),timings(OLD)))[0].ingles,/Set ventana/)
})

test('an own animation keeps its names in messages',async()=>{
  const own={...minimo,nombre:'own',esquema:{...minimo.esquema,required:['texto'],properties:{...minimo.esquema.properties,
    texto:{type:'string'},modo:{enum:['llena','entera']}}}}
  const input=script(NEW,scene(NEW,['own','own'],{modo:'x'}))
  const found=await run(input,timings(NEW),{modulos:{...MODULOS,own}})
  assert.equal(text(found,'CAMPO_FALTA'),'Scene s, Field scenes/0/params/texto — A required field is missing. Add it to the input.')
  assert.equal(text(found,'VALOR_INVALIDO'),'Scene s, Field scenes/0/params/modo — This value is not supported. Choose from llena, entera.')
  // And its name hides the English one, which would mean it.
  const unknown={...script(NEW,scene(NEW,CARD,{})),scenes:[{...scene(NEW,CARD,{}),anim:'x'}]}
  assert.match(text(await run(unknown,timings(NEW),{modulos:{...MODULOS,card:{...own,nombre:'card'}}}),'VALOR_INVALIDO'),
    /Choose from tarjeta, image, fact, closing, card\.$/)
})

// Texts that need a clip, a recording, music or a whole drawing, made here from their data.
const built=(n,codigo,data)=>withNames(toInternal(script(n,scene(n,codigo.startsWith('DICE') ? FACT : IMAGE,{[n('imagen','image')]:'photo',[n('modo','mode')]:n('llena','fill'),
  [n('movimiento','motion')]:{[n('tipo','type')]:n('acercar','zoom-in')}})))[2],()=>diagnostico(codigo,{escena:'s',...data},'').ingles)
const LINE={salida:'wide',formato:'horizontal',fps:24}
const TEXTS=[
  ['REGION_FUERA',{imagen:'photo',formato:'horizontal',porcentaje:3,modo:'llena',movimiento:true},
    n=>`Use a smaller region, a lower ${n('velocidad','speed')}, another ${n('tipo','type')}, ${n('modo "entera"','mode "fit"')} without ${n('movimiento','motion')} or another image`],
  ['REGION_TAPADA',{id:'subtitulo-1'},n=>`change ${n('estilo.lugar','style.position')}, use a smaller region`],
  ['REGION_TAPADA',{id:'titulo',remedios:{lugares:['arriba','centro',null],letras:4,velocidad:1}},
    n=>`set ${n('lugar to arriba or centro','position to top or center')}; or remove ${n('lugar','position')}; or cut the title to its first 4 characters; or use a lower ${n('velocidad','speed')}, such as 1.`],
  ['SOLAPE',{id:'subtitulo-1',con:'titulo'},n=>`change ${n('estilo.lugar','style.position')} or`],
  ['SOLAPE',{id:'x',campo:'subtitulos.bloques',entran:3,letras:9,bajar:true},n=>`Field ${n('subtitulos.bloques','captions.blocks')}`],
  ['TEXTO_DESBORDA',{entran:3,letras:9,bajar:true},n=>`Lower ${n('subtitulos.palabras','captions.maxWords')}.`],
  ['TEXTO_SOBRE_BORDE',{imagen:'photo'},n=>`(${n('modo llena','mode fill')}), crop it with ${n('recorte','crop')} so it is taller, or move the text with ${n('lugar or estilo.lugar','position or style.position')}.`],
  ['IMAGEN_DETALLE',{movimiento:true,k:1,rms:1,max:1},n=>`Try another ${n('velocidad, another tipo of movimiento','speed, another type of motion')} or`],
  ['CLIP_CORTO',{clip:'c',segundos:3,ultimo:2},n=>`Set ${n('inicio','start')} to 2 or less.`],
  ['CLIP_CORTO',{clip:'c',segundos:3,duracion:2},n=>`lower ${n('velocidad','speed')}, shorten the shot or set ${n('final to "congelar"','atEnd to "freeze"')} to`],
  ['MOVIMIENTO_EN_CLIP',{clip:'c',formato:'horizontal'},n=>`— ${n('movimiento','motion')} only works`],
  ['COMPOSICION_FALTA',{modulo:'imagen',formato:'square'},n=>`Module ${n('imagen','image')} —`],
  ['MUSICA_FALTA',{campo:'audio.musica'},n=>`Field ${n('audio.musica','audio.music')} — These settings need a music file. Add musica.wav, musica.m4a or musica.mp3 next to escenas.json, pass musica to the API or remove ${n('audio.musica','audio.music')}.`],
  ['MUSICA_CORTA',{dura:1,desde:2},n=>`lower ${n('audio.musica.desde','audio.music.start')} or`],
  ['GRABACION_SIN_FRASES',{},n=>`add phrases to ${n('voz','voice')}.`],
  ['TIEMPOS_DESORDENADOS',{campo:'parametros/en',despues:'parametros/imagen',cuadro:1,hasta:2,fps:24},n=>`before ${n('parametros/imagen','params/image')} at`],
  ['TITULO_CON_SUBTITULOS',{},n=>`remove ${n('estilo.titulo','style.title')} to`],
  ['DICE_REPETIDO',{dicho:'{=ventana}',valor:1},n=>`“{=ventana}” is said more than once while the number 1 is on screen, so its caption stays. Copy more of the words that say it into ${n('dice','spoken')},`]
]
for (const [i,[codigo,data,expected]] of TEXTS.entries()) test(codigo+' '+i+': the text made from its data',()=>{
  for (const n of [OLD,NEW]) {
    const found=built(n,codigo,data)
    assert.ok(found.includes(expected(n)),expected(n)+'\n'+found)
  }
})
test('an error of the drawing uses the names too',()=>{
  const names=toInternal(image(NEW,{}))[2]
  const e=withNames(names,()=>errorTexto(LINE,{id:'s'},'titulo',3,'REGION_TAPADA'))
  assert.match(e.ingles,/covers the protect region/)
})

// What a text may not say without a marker. The old names of files and options have no English one yet.
const FILES=['escenas.json','palabras.json','aprobado.json','voz','musica','musica.wav','musica.m4a','musica.mp3','imagenes','salida.mp4',
  'linea.json','firmas.bin','mezcla.wav','corridas','grabacion','voces','trabajo','candado','plazo','modulos','palabras']
const forbidden=new Set([...spanishNames(),...FILES])
// In English these are words of the sentence.
const WORDS={PAUSA_CON_VENTANA:['final']}
const unmarked=(text,allowed=[])=>text.replace(/\{[^{}]*\}/g,' ').match(/[\p{L}][\p{L}\d]*(?:\.[\p{L}\d]+)*/gu)
  ?.flatMap(w=>[...new Set([w,...w.split('.')])]).filter(w=>forbidden.has(w) && !allowed.includes(w))??[]
test('no text names a Spanish field, value or file without the marker',()=>{
  for (const [codigo,text] of Object.entries(catalogo)) assert.deepEqual(unmarked(text,WORDS[codigo]),[],codigo)
  // The texts that are put together: every string of the functions that make them, whatever its quotes.
  // A string that is only compared with something is not shown.
  const source=readFileSync('src/errores.mjs','utf8').replace(/^\s*\/\/.*$/gm,'')
  const shown=code=>[...code.matchAll(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g)]
    .filter(m=>!/(?:[!=]==|startsWith\(|includes\()\s*$/.test(code.slice(0,m.index))).map(m=>m[0].slice(1,-1).replace(/\{=[^{}]*$/,' '))
  // The word for a phrase in the Spanish text, and the default of the campo field.
  const DATA=['frase','escenas']
  for (const [from,to] of [['const etiquetas=','function dudas('],['const parte=','function probado('],['function guia(','export function aviso('],
    ['export function esquema(','export const deAjuste'],['export function enSalida(','export function falloHijo(']]) {
    assert.ok(source.includes(from) && source.indexOf(from)<source.indexOf(to),from)
    const strings=shown(source.slice(source.indexOf(from),source.indexOf(to)))
    assert.ok(strings.length>1,from)
    assert.deepEqual(strings.filter(s=>!DATA.includes(s)).flatMap(s=>unmarked(s)),[],from)
  }
  assert.deepEqual(shown(`a==='ventana' ? 'voz' : "set zonas"+\`\${x} pausa\`+t('{=parametros/'+k+'}')`).flatMap(s=>unmarked(s)),
    ['voz','zonas','pausa'])
  // The check sees what it has to see.
  assert.deepEqual(unmarked('Set ventana, {=ventana}, modo "llena", estilo.lugar or voz/ in escenas.json.'),
    ['ventana','modo','llena','estilo','lugar','voz','escenas.json','escenas'])
})
test('every marker has an English name',()=>{
  const names=toInternal({language:'en'})[2]
  let n=0
  // The catalog, and the markers written whole in the texts that are put together.
  const source=readFileSync('src/errores.mjs','utf8').replace(/^\s*\/\/.*$/gm,'')
  for (const [codigo,text] of [...Object.entries(catalogo),['src/errores.mjs',source]]) for (const [marker,place,value] of text.matchAll(/\{=([^{}=']+)(?:=([^{}']+))?\}/g)) {
    n++
    const last=value??place.split(/[/.]/).at(-1)
    assert.ok(spanishNames().has(last),codigo+' '+marker+': '+last+' is not a field or a value')
    const shown=value ? names.value(place,value,{}) : names.field(place,{})
    for (const word of shown.split('.')) assert.ok(word==='audio' || !forbidden.has(word),codigo+' '+marker+' '+shown)
  }
  assert.ok(n>50)
})

// Fields of a text that are not written where its error is created: guia makes them, or they come with
// other data that is added there.
const ADDED={IMAGEN_FALTA:['destino','alternativa'],IMAGEN_CHICA:['formato'],REGION_FALTA:['formato'],REGION_INVALIDA:['formato'],
  REGION_FUERA:['alternativa'],REGION_TAPADA:['alternativa'],MOVIMIENTO_SIN_LLENA:['formato'],MOVIMIENTO_EN_CLIP:['formato'],
  CLIP_FALTA:['alternativa'],CLIP_CHICO:['formato'],CLIP_CORTO:['problema'],FRASES_JUNTAS:['segundo','comienzo'],
  FRASE_PARTIDA:['segundo','comienzo'],CORTES_DUDOSOS:['pistas'],RITMO_DUDOSO:['minimo','maximo'],JSON_INVALIDO:['posicion'],
  IMAGEN_DETALLE:['arreglo'],IMAGEN_ORDEN:['parecido'],LETRA_FALTA:['archivo'],LETRA_ILEGIBLE:['archivo'],LETRA_PESADA:['archivo'],
  VOZ_NO_ENTRA:['vozSeg','escenaSeg'],NAME_CONFLICT:['nombre','otro'],TIPO_INVALIDO:['tipo'],VALOR_INVALIDO:['opciones'],
  LIMITE_INVALIDO:['limite'],EVENTO_FUERA_DE_ESCENA:['rango'],TIEMPOS_DESORDENADOS:['orden','segundoCuadro'],ORDEN_SIN_VERIFICAR:['dudas']}
test('every value of a text is in the data of its error',()=>{
  const sources=readdirSync('src').filter(f=>f.endsWith('.mjs') && f!=='errores.mjs').map(f=>readFileSync('src/'+f,'utf8'))
  // From the code to the end of its call or its object: the data is written there.
  const creations=codigo=>sources.flatMap(source=>[...source.matchAll(new RegExp("'"+codigo+"'",'g'))].map(({index})=>{
    let open=0, i=index
    for (;i<source.length;i++) {
      if ('([{'.includes(source[i])) open++
      else if (')]}'.includes(source[i]) && --open<0) break
    }
    return source.slice(index,i)
  }))
  let n=0
  for (const [codigo,text] of Object.entries(catalogo)) {
    const calls=creations(codigo)
    const missing=[...text.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).filter(k=>++n && !calls.some(c=>new RegExp('[{,]\\s*'+k+'\\s*[,:}]').test(c)))
    assert.deepEqual([...new Set(missing)],ADDED[codigo]??[],codigo)
  }
  assert.ok(n>100)
})

test('the command and a folder read from code show the names of the project',()=>{
  for (const [n,name] of [[OLD,'ventana'],[NEW,'duration']]) {
    const project=join(dir,name)
    mkdirSync(join(project,'voz'),{recursive:true})
    wav(join(project,'voz/a.wav'),voz('one two').audio)
    const input=image(n,{[n('titulo','title')]:'Hi'},spoken(n))
    const write=s=>writeFileSync(join(project,'escenas.json'),JSON.stringify(s))
    const check=()=>spawnSync(process.execPath,[fileURLToPath(new URL('../src/comando.mjs',import.meta.url)),'check',project],
      {encoding:'utf8',windowsHide:true,cwd:dir})
    mkdirSync(join(project,'imagenes'))
    writeFileSync(join(project,'imagenes/photo.png'),readFileSync(images.photo))
    write(input)
    let r=check()
    assert.equal(r.status,0,r.stderr)
    assert.match(r.stderr,new RegExp('^Warning VOZ_SIN_SUBTITULO: .* Write those words in '+n('titulo, or shorten estilo.titulo.dura','title, or shorten style.title.duration'),'m'))
    input[n('escenas','scenes')][0][n('ventana','duration')]=900
    write(input)
    r=check()
    assert.equal(r.status,1)
    assert.match(r.stderr,new RegExp('^VENTANA_CORTA: Scene s — The scene is shorter than one frame. Increase '+name+'\\.','m'))
    writeFileSync(join(project,'palabras.json'),JSON.stringify(timings(n)))
    assert.throws(()=>leer(project),e=>e.errores.some(d=>d.ingles.endsWith('Increase '+name+'.')))
    // The names end with the call.
    assert.match(diagnostico('VENTANA_CORTA',{escena:'s'}).ingles,/Increase ventana\./)
  }
})
