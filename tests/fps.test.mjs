import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setPriority } from 'node:os'
import { leer, validar } from '../src/leer.mjs'
import { compilar } from '../src/compilar.mjs'
import { trabajo } from '../src/trabajo.mjs'
import { componer } from '../src/componer.mjs'
import { proceso } from '../src/proceso.mjs'
import { inspeccionar, pistas, publicar, sincronia } from '../src/verificar.mjs'
import { patron } from '../src/audio.mjs'
import { preparar } from '../src/tarjeta.mjs'
import { comparar, vecinos, TAM, DISTINTO } from '../src/firma.mjs'
import { frases, desvioMaximo } from '../src/voz.mjs'
import { FPS, porCuadro } from '../src/reloj.mjs'
import { salidaDe, solo, copia, otraImagen } from './comun.mjs'

setPriority(10)

function carpeta(t,nombre) {
  mkdirSync('build',{recursive:true})
  const dir=mkdtempSync('build/'+nombre+'-')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}

// Dos escenas de un segundo. La voz de la segunda arranca en el segundo 1,
// donde van la ráfaga y la marca de sincronía.
function clip(fps,extra) {
  const datos=leer()
  const toma=(...tramos)=>tramos.map(([inicio,fin])=>({palabra:'uno',inicio,fin}))
  datos.fps=fps
  datos.total=1
  datos.palabras={antes:toma([4800,28800]),despues:toma([0,24000],[28800,43200])}
  const escena=(id,cambios)=>({id,anim:'tarjeta',parametros:{rotulo:id.toUpperCase(),texto:'Clip corto'},
    voz:[{toma:id,frase:datos.palabras[id].map(p=>p.palabra).join(' ')}],ventana:48000,...cambios})
  datos.escenas=[escena('antes'),escena('despues',{veredicto:{valor:'CIERTO',en:'fin-0.3'}})]
  return {...datos,...extra}
}

const renderizar=async(raiz,formato,datos,fps)=>
  (await trabajo(raiz,solo(formato,datos),componer,{marcas:[fps]}))[0]

const atrasar=(origen,destino,muestras)=>proceso('copia',['-y','-i',origen,'-c:v','copy',
  '-af','adelay='+muestras+'S:all=1,atrim=end_sample=96000','-c:a','aac','-b:a','192k',destino])

// En vertical alcanza un caso: el reloj no depende del formato.
const CASOS=[...FPS.map(fps=>['horizontal',fps]),['vertical',60]]

for (const [formato,fps] of CASOS) test(formato+' a '+fps+' fps: clip de 2 s',async t=>{
  const raiz=carpeta(t,'fps')
  const informe=await renderizar(raiz,formato,clip(fps),fps)
  console.log(fps,informe)
  assert.equal(informe.cuadros,2*fps)
  assert.equal(informe.desvios.length,1)
  const dir=copia(raiz+'/'+formato)
  const master=dir+'/salida.mp4', part=dir+'/salida.part.mp4'

  await t.test('con un cuadro de menos se rechaza',async()=>{
    await otraImagen(master,part,"select='lt(n,"+(2*fps-1)+")'")
    await assert.rejects(publicar(dir),/QA (inicio o fin video|cuadros)/)
  })
  await t.test('con otros fps que los declarados se rechaza',async()=>{
    await otraImagen(master,part,'fps='+FPS[(FPS.indexOf(fps)+1)%FPS.length])
    await assert.rejects(publicar(dir),/QA formato de video/)
  })
  await t.test('el audio pasado del desvío se rechaza',async()=>{
    await atrasar(master,part,desvioMaximo(fps)+320)
    await assert.rejects(publicar(dir),/QA SINCRONIA/)
  })
})

// Doce escenas sin ventana que no terminan en un cuadro entero a ningunos fps: si
// cada una se completara por separado, las diferencias se sumarían.
function guion(fps,pausa=4321) {
  const datos=leer()
  datos.fps=fps
  datos.total=12
  datos.palabras={voz:[{palabra:'uno',inicio:1234,fin:20011},{palabra:'dos',inicio:26777,fin:51013}]}
  datos.escenas=Array.from({length:12},(_,i)=>({id:'e'+i,anim:'tarjeta',
    parametros:{rotulo:'R',texto:'Tiempos'},voz:[{toma:'voz',frase:'uno dos',pausa:i ? 4321 : pausa}],
    veredicto:{valor:'CIERTO',en:i%2 ? '@dos+0.05' : 'fin-0.2'}}))
  return datos
}

const linea=d=>compilar(d,{salida:salidaDe('horizontal',d)})
const segundos=l=>[l.cuadros,...l.escenas.flatMap(e=>[e.inicio,e.fin,
  ...e.subtitulos.flatMap(s=>[s.inicio,s.fin])]),...l.eventos.map(e=>e.cuadro)].map(f=>f/l.fps)
const tomas=e=>e.voz
function mismos(a,b) {
  const x=segundos(a), y=segundos(b), tope=1/Math.min(a.fps,b.fps)+1e-9
  assert.equal(x.length,y.length)
  x.forEach((s,i)=>assert.ok(Math.abs(s-y[i])<=tope,
    'a '+a.fps+' y '+b.fps+' fps el tiempo '+i+' difiere '+(s-y[i]).toFixed(3)+' s'))
}

test('el mismo guion da los mismos tiempos en segundos a los cinco fps',async ()=>{
  const lineas=[]
  for (const fps of FPS) lineas.push(await linea(guion(fps)))
  for (const a of lineas) {
    assert.ok(Number.isInteger(a.cuadros))
    for (const b of lineas) {
      mismos(a,b)
      assert.deepEqual(a.escenas.map(tomas),b.escenas.map(tomas))
    }
    // Una pausa 0,1 s más larga en la primera escena se ve.
    await assert.rejects(async ()=>mismos(a,await linea(guion(30,4321+4800))),/difiere/)
  }
})

test('el rebote de entrada dura lo mismo a los cinco fps',()=>{
  const curva=(fps,base=fps)=>preparar({duracion:2*fps},base)
  const hitos=(fps,base)=>{
    const c=curva(fps,base)
    return [c.indexOf(Math.max(...c))/fps,c.findLastIndex(v=>v>1)/fps]
  }
  const referencia=hitos(60)
  const igual=h=>h.every((s,i)=>Math.abs(s-referencia[i])<=1/24)
  for (const fps of FPS) assert.ok(igual(hitos(fps)),fps+' fps: '+hitos(fps))
  // Contado en 30 cuadros fijos, a 60 fps dura la mitad.
  assert.ok(!igual(hitos(60,30)))
})

test('el desvío de audio es de un cuadro y nunca más de 1600 muestras',()=>{
  assert.deepEqual(FPS.map(desvioMaximo),[1600,1600,1600,960,800])
  let semilla=5
  const mezcla=Float32Array.from({length:48000},()=>{
    semilla=(Math.imul(1664525,semilla)+1013904223)>>>0
    return semilla/4294967296-0.5
  })
  const corrida=d=>{
    const audio=new Float32Array(mezcla.length+d)
    audio.set(mezcla,d)
    return audio
  }
  function comprobarVoz(audio,mezcla,escenas,fps) {
    const prueba=frases(escenas,fps)
    prueba.medir(Float32Array.from({length:96000},(_,i)=>i%2 ? mezcla[i>>1] : audio[i>>1]))
    prueba.terminar()
  }
  const escenas=[{id:'sola',voz:[{toma:'a',muestra:4800,largo:19200,palabras:[{muestra:4800,largo:19200}]}]}]
  for (const fps of FPS) {
    comprobarVoz(corrida(desvioMaximo(fps)),mezcla,escenas,fps)
    assert.throws(()=>comprobarVoz(corrida(desvioMaximo(fps)+40),mezcla,escenas,fps),/corrido/)
    // La ráfaga y la marca de la demo, en el segundo 1 de un clip de 2 s.
    const luma=Buffer.alloc(2*fps)
    luma[fps]=210
    const rafaga=d=>{
      const audio=new Float32Array(96000)
      audio.set(patron(0,19200),48000+d)
      return audio
    }
    sincronia(rafaga(desvioMaximo(fps)),luma,[fps],2*fps,fps)
    assert.throws(()=>sincronia(rafaga(desvioMaximo(fps)+40),luma,[fps],2*fps,fps),/SINCRONIA/)
  }
})

test('los cuadros vecinos que se comparan cubren 0,1 s y nunca menos de tres',()=>{
  assert.deepEqual(FPS.map(vecinos),[3,3,3,5,6])
  const serie=niveles=>niveles.map(n=>{const b=Buffer.alloc(TAM,50); b[0]=n; return b})
  const claro=50+DISTINTO+1
  const compuestas=serie([50,50,50,50,50,50,claro])
  // El segundo cuadro muestra lo del séptimo: a 60 fps son 83 ms.
  const vistas=serie([50,claro,50,50,50,50,claro])
  function probar(fps) {
    let i=0
    const prueba=comparar({siguiente:()=>compuestas[i++]},7,240,fps)
    vistas.forEach(prueba.recibir)
    prueba.terminar()
  }
  assert.throws(()=>probar(60),/cuadro 1 se parece al 6/)
  probar(30)
})

test('una ventana menor que un cuadro se rechaza en cada fps',()=>{
  for (const fps of FPS) {
    const armar=ventana=>{
      const {palabras,fuente,huella,...datos}=clip(fps)
      datos.escenas[0]={...datos.escenas[0],ventana,recortarVoz:true}
      return ()=>validar(datos,palabras)
    }
    armar(porCuadro(fps))()
    assert.throws(armar(porCuadro(fps)-1),/ventana/)
  }
})

test('la verificación rechaza unos fps fuera de la lista',()=>{
  const revisar=fps=>()=>pistas({streams:[],frames:[]},{formato:'horizontal',cuadros:60,fps})
  assert.throws(revisar(29),/fps fuera de la lista/)
  // Con unos fps de la lista se pasa al control siguiente.
  assert.throws(revisar(30),/dos pistas/)
})

test('el objetivo de volumen es opcional y tiene rango',async ()=>{
  const armar=audio=>{
    const {palabras,fuente,huella,...datos}=clip(30,audio && {audio})
    return ()=>validar(datos,palabras)
  }
  for (const audio of [undefined,{},{lufs:-24},{lufs:-17},{lufs:-12}]) armar(audio)()
  for (const lufs of [-24.1,-11.9,'-14']) assert.throws(armar({lufs}),/audio\/lufs/)
  assert.throws(armar({pico:-1}),/additional/)
  assert.equal((await linea(clip(30))).lufs,-14)
  assert.equal((await linea(clip(30,{audio:{lufs:-17}}))).lufs,-17)
})

test('un proyecto a -17 pasa y el mismo video contra -14 falla',async t=>{
  const raiz=carpeta(t,'volumen')
  const informe=await renderizar(raiz,'horizontal',clip(30,{audio:{lufs:-17}}),30)
  console.log(informe)
  assert.ok(Math.abs(informe.lufs+17)<=1)
  const dir=copia(raiz+'/horizontal')
  writeFileSync(dir+'/salida.part.mp4',readFileSync(dir+'/salida.mp4'))
  const declarada=JSON.parse(readFileSync(dir+'/linea.json'))
  writeFileSync(dir+'/linea.json',JSON.stringify({...declarada,lufs:-14}))
  await assert.rejects(publicar(dir),/QA LUFS -1[678](\.\d)? con objetivo -14/)
})

test('el límite por frase incluye 800 a 60 fps y 1600 a 30 fps',()=>{
  const mezcla=patron(0,24000)
  function revisar(fps,d) {
    const pares=new Float32Array(96000)
    mezcla.forEach((v,i)=>{
      pares[2*i+1]=v
      pares[2*(i+d)]=v
    })
    const prueba=frases([{id:'voz',voz:[{toma:'a',muestra:0,largo:48000,palabras:[{muestra:0,largo:48000}]}]}],fps)
    prueba.medir(pares)
    prueba.terminar()
  }
  revisar(30,1600)
  revisar(60,800)
  assert.throws(()=>revisar(60,801),/frase voz toma a corrido 801 muestras/)
  assert.throws(()=>revisar(60,1600),/frase voz toma a corrido 1600 muestras/)
  assert.throws(()=>revisar(30,1601),/frase voz toma a corrido 1601 muestras/)
})

for(const [fps,inicio,medio,fin] of [[24,24,30,36],[60,60,75,90]]) {
  test('palabra de 900 muestras, énfasis y ancla a '+fps+' fps',async ()=>{
    const d=clip(fps)
    const e=d.escenas[1]
    e.voz[0].frase='un dos'
    e.recortarVoz=true
    e.veredicto.en='@dos'
    d.palabras.despues=[{palabra:'un',inicio:0,fin:900},{palabra:'dos',inicio:12000,fin:24000}]
    const vista=async ()=>(await linea(d)).escenas[1].subtitulos.map(s=>[s.texto,s.inicio,s.fin])
    assert.deepEqual(await vista(),fps===24 ? [['un dos',24,36]] : [['un',60,61],['dos',75,90]])
    e.subtitulos={palabras:2,enfasis:['dos']}
    assert.deepEqual(await vista(),[['un dos',inicio,fin]])
    const l=await linea(d)
    assert.deepEqual(l.escenas[1].subtitulos[0].enfasis,[{palabra:1,inicio:medio,fin}])
    assert.equal(l.eventos[0].cuadro,medio)
    e.veredicto.en='@dos+0.75'
    await assert.rejects(()=>linea(d),/EVENTO_FUERA_DE_ESCENA/)
    e.veredicto.en='@dos'
    d.palabras.despues[1].fin=12100
    await assert.rejects(()=>linea(d),/enfasis .*EVENTO_FUERA_DE_ESCENA/)
    delete e.subtitulos
    d.palabras.despues[0].fin=100
    d.palabras.despues[1].inicio=150
    d.palabras.despues[1].fin=300
    await assert.rejects(()=>linea(d),/PALABRA_SIN_CUADRO/)
  })
}

test('el recorte llega hasta el último cuadro disponible en muestras',async ()=>{
  const recorte=async fps=>{
    const d=clip(fps)
    d.escenas.pop()
    d.total=0
    Object.assign(d.escenas[0],{ventana:48900,recortarVoz:true})
    d.escenas[0].voz[0].frase='uno dos'
    d.palabras.antes.push({palabra:'dos',inicio:48000,fin:50000})
    return (await linea(d)).escenas[0].subtitulos.at(-1)
  }
  // A 24 fps el video se acaba en 48000. A 60 llega a 48800.
  await assert.rejects(()=>recorte(24),/dos PALABRA_SIN_CUADRO/)
  assert.deepEqual(await recorte(60),{texto:'dos',inicio:60,fin:61,muestra:48000,largo:800})
})

// Los demás clips terminan en múltiplos de 4800 muestras: el último bloque de la
// verificación de audio entra entero. Acá queda incompleto.
for (const [fps,cuadros,resto] of [[24,25,2000],[60,61,800]]) {
  test(cuadros+' cuadros a '+fps+' fps: una falla solo en la cola de '+resto+' muestras se rechaza',async t=>{
    const raiz=carpeta(t,'cola'), datos=clip(fps), total=cuadros*porCuadro(fps), entero=total-resto
    datos.escenas.pop()
    datos.total=0
    datos.escenas[0].ventana=total
    assert.equal(total%4800,resto)
    const [informe]=await trabajo(raiz,solo('horizontal',datos),componer)
    assert.equal(informe.cuadros,cuadros)
    const dir=copia(raiz+'/horizontal')
    // Un tono que empieza donde empieza el bloque incompleto.
    await proceso('copia',['-y','-i',dir+'/salida.mp4','-c:v','copy','-af',
      "aeval='val(0)+if(gte(n,"+entero+"),0.1*sin(2*PI*3000*t),0)':c=same,atrim=end_sample="+total,
      '-c:a','aac','-b:a','192k','-movie_timescale','48000',dir+'/salida.part.mp4'])
    await assert.rejects(publicar(dir),/QA AUDIO banda/)

    // Se rompe a propósito una copia del verificador: sin medir el bloque
    // incompleto acepta el mismo candidato, así que el rechazo salió de la cola.
    const roto=raiz+'/roto'
    cpSync('src',roto,{recursive:true})
    const original=readFileSync(roto+'/verificar.mjs','utf8')
    const sinCola=original.replace('error.medir(pares)','if (pares.length===VENTANA*2) error.medir(pares)')
    assert.notEqual(sinCola,original)
    writeFileSync(roto+'/verificar.mjs',sinCola)
    const mutante=await import(pathToFileURL(resolve(roto+'/verificar.mjs')))
    await mutante.publicar(dir)
  })
}

for(const silencio of [14400,1024,4800,'ruido'])
test('AAC mono tras '+(silencio==='ruido'?'14400 ceros con ruido':silencio+' ceros'),async t=>{
  const dir=carpeta(t,'aac'), datos=clip(30,{total:0})
  datos.escenas.pop()
  const l=await linea(datos)
  const signal=AbortSignal.timeout(45000)
  let inyectado=false
  await componer({...l,corrida:'aac'},dir,{signal,plazo:10000,alAvanzar({etapa}){
    // Sustituir solo las muestras tras normalizar conserva el WAV real del motor.
    if(etapa!=='loudnorm') return
    const ruta=dir+'/mezcla.wav', wav=readFileSync(ruta)
    const inicio=wav.indexOf('data')+8
    assert.ok(inicio>=8)
    assert.equal(wav.readUInt32LE(inicio-4),48000*4)
    wav.fill(0,inicio)
    const n=silencio==='ruido'?14400:silencio
    let semilla=1
    for(let i=n;i<48000;i++){
      semilla=(Math.imul(1664525,semilla)+1013904223)>>>0
      const v=silencio==='ruido'?semilla/2**31-1:Math.sin(2*Math.PI*220*(i-n)/48000)
      wav.writeFloatLE(.75*v,inicio+i*4)
    }
    writeFileSync(ruta,wav)
    inyectado=true
  }})
  assert.ok(inyectado)
  const {streams}=await inspeccionar(dir+'/salida.part.mp4',{signal})
  const a=streams.find(s=>s.codec_type==='audio')
  assert.equal(a.codec_name,'aac')
  assert.equal(a.channels,1)
  assert.equal(+a.sample_rate,48000)
  assert.equal(a.time_base,'1/48000')
  assert.equal(a.duration_ts,48000)
})
