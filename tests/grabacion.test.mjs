import test from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir,setPriority } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chequear,renderizar } from '../src/index.mjs'
import { decodificar,medidor,escuchar,estimar,ritmo,RITMO,separarGrabacion,preparar,senal } from '../src/grabacion.mjs'
import { proceso } from '../src/proceso.mjs'
import { voz,wav } from './voces.mjs'

setPriority(10)
const FRASES={
  uno:'Primero, mezclamos la harina; luego agregamos agua.',
  dos:'El rayo llega antes que el trueno, porque la luz viaja mucho antes.',
  tres:'Los pulpos tienen tres corazones. Parece mentira, pero es cierto.'
}
const TOMAS=Object.keys(FRASES)
const VOCES=Object.fromEntries(TOMAS.map((t,i)=>[t,voz(FRASES[t],i+1)]))
const salida={id:'uno',formato:'horizontal',zonas:[{nombre:'general',arriba:54,derecha:96,abajo:54,izquierda:96}]}
const guion={version:1,fps:30,total:0,salidas:[salida],escenas:TOMAS.map(t=>(
  {id:t,anim:'tarjeta',parametros:{rotulo:'R',texto:t},voz:[{toma:t,frase:FRASES[t]}],subtitulos:{palabras:3}}))}

function oir(audio) {
  const m=medidor()
  m.recibir(audio)
  return escuchar(m.terminar())
}
// Error de cada comienzo de palabra, en segundos, de menor a mayor.
const errores=estimador=>TOMAS.flatMap(t=>{
  const estimadas=estimador(FRASES[t],oir(VOCES[t].audio))
  return VOCES[t].palabras.map((p,i)=>Math.abs(estimadas[i].inicio-p.inicio)/48000)
}).sort((a,b)=>a-b)
const dentro=e=>e[e.length>>1]<=0.08 && e.at(-1)<=0.3

test('los tiempos estimados quedan cerca de los conocidos',t=>{
  const con=errores(estimar)
  // Control negativo: sin las pausas ni el comienzo de la voz, el reparto se va.
  const sin=errores((f,o)=>estimar(f,{...o,inicio:0,fin:o.muestras,pausas:[]}))
  for(const [nombre,e] of [['estimado',con],['sin pausas',sin]])
    t.diagnostic(nombre+': mediana '+e[e.length>>1].toFixed(3)+' s, máximo '+e.at(-1).toFixed(3)+' s')
  assert.ok(dentro(con))
  assert.ok(!dentro(sin))
  for(const t of TOMAS) {
    const p=estimar(FRASES[t],oir(VOCES[t].audio))
    assert.ok(p.every((w,i)=>Number.isInteger(w.inicio) && Number.isInteger(w.fin) && w.fin>w.inicio && w.inicio>=(p[i-1]?.fin??0)))
  }
})

test('una grabación muda no tiene voz y el ritmo delata otra frase',()=>{
  assert.equal(oir(new Float32Array(48000)),null)
  const oido=oir(VOCES.uno.audio), r=ritmo(FRASES.uno,oido)
  assert.ok(r>=RITMO.minimo && r<=RITMO.maximo)
  assert.ok(ritmo('Sí',oido)<RITMO.minimo)
  assert.ok(ritmo(FRASES.uno.repeat(4),oido)>RITMO.maximo)
})

function temporal(t) {
  const dir=mkdtempSync(join(tmpdir(),'voces á '))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
// Las tres tomas en wav estéreo de 44,1 kHz, m4a de 48 kHz y mp3 de 44,1 kHz.
async function grabar(dir) {
  const rutas={uno:join(dir,'uno.wav'),dos:join(dir,'dos.m4a'),tres:join(dir,'tres.mp3')}
  wav(rutas.uno,VOCES.uno.audio,{hz:44100,canales:2})
  // El AAC predeterminado de FFmpeg 9.1 puede colgarse tras el silencio.
  for(const [toma,extra] of [['dos',['-aac_coder','fast']],['tres',['-ar','44100']]]) {
    wav(join(dir,'origen.wav'),VOCES[toma].audio)
    await proceso('copia',['-y','-i',join(dir,'origen.wav'),...extra,rutas[toma]])
  }
  rmSync(join(dir,'origen.wav'))
  return rutas
}
async function audioDe(ruta) {
  const {datos}=await proceso('copia',['-i',ruta,'-vn','-ac','1','-ar','48000','-f','f32le','-'])
  return new Float32Array(new Uint8Array(datos).buffer)
}
// La mejor correlación de la toma en su lugar, con hasta 10 ms de corrimiento.
function parecido(mezcla,original,muestra,largo,margen=480) {
  let mejor=-1, lugar=0
  for(let d=-margen;d<=margen;d+=4) {
    let suma=0,a=0,b=0
    for(let i=0;i<largo;i++) {
      const x=mezcla[muestra+d+i]||0, y=original[i]
      suma+=x*y; a+=x*x; b+=y*y
    }
    const r=suma/Math.sqrt(a*b||1)
    if(r>mejor) { mejor=r; lugar=d }
  }
  return {r:mejor,lugar}
}

test('el mp4 lleva cada grabación en su lugar',async t=>{
  const dir=temporal(t), voces=await grabar(dir)
  const [linea]=await chequear(guion,{voces})
  for(const e of linea.escenas) {
    const [{toma,muestra,palabras}]=e.voz
    palabras.forEach((p,i)=>assert.ok(Math.abs(p.muestra-muestra-VOCES[toma].palabras[i].inicio)<=0.3*48000,toma+' '+i))
  }
  const {salidas}=await renderizar(guion,{voces,trabajo:join(dir,'build')})
  const mp4=await audioDe(salidas[0].mp4)
  const [a,b,c]=linea.escenas.map(e=>e.voz[0])
  for(const {toma,muestra,largo} of [a,b,c]) {
    const {r}=parecido(mp4,VOCES[toma].audio,muestra,largo)
    t.diagnostic(toma+' r='+r.toFixed(3))
    if(!(r>0.9)) t.diagnostic(toma+' más lejos: '+JSON.stringify(parecido(mp4,VOCES[toma].audio,muestra,largo,4800)))
    assert.ok(r>0.9,toma+' '+r)
  }
  // Controles negativos: corrida 100 ms y cambiada por otra toma.
  assert.ok(parecido(mp4,VOCES.uno.audio,a.muestra+4800,a.largo).r<0.5)
  assert.ok(parecido(mp4,VOCES.dos.audio,a.muestra,a.largo).r<0.5)

  // Con palabras escritas mandan sus tiempos; las demás se estiman.
  const [escrita]=await chequear(guion,{voces,palabras:{uno:VOCES.uno.palabras}})
  assert.equal(escrita.escenas[0].voz[0].palabras[0].muestra,VOCES.uno.palabras[0].inicio)
  assert.notEqual(escrita.huella,linea.huella)

  // Un cambio en la grabación cambia la huella; entre chequeo y mezcla, se rechaza.
  appendFileSync(voces.uno,Buffer.alloc(2))
  const [otra]=await chequear(guion,{voces})
  assert.notEqual(otra.huella,linea.huella)
  await assert.rejects(renderizar(guion,{voces,trabajo:join(dir,'build'),
    alAvanzar({etapa}) { if(etapa==='salida') appendFileSync(voces.uno,Buffer.alloc(2)) }
  }),{codigo:'GRABACION_MODIFICADA'})

  const c2=new AbortController()
  await assert.rejects(chequear(guion,{voces,signal:c2.signal,
    alAvanzar({etapa}) { if(etapa==='decodificación') c2.abort() }}),{codigo:'CANCELADO'})
})

test('una toma reutilizada no cambia el número de una grabación repetida',t=>{
  const dir=temporal(t)
  const escenas=[['a','b'],['a','c']].map((tomas,i)=>({...guion.escenas[i],
    voz:tomas.map(toma=>({toma,frase:toma}))}))
  writeFileSync(join(dir,'escenas.json'),JSON.stringify({...guion,escenas}))
  mkdirSync(join(dir,'voz'))
  for(const nombre of ['c.wav','c.mp3']) writeFileSync(join(dir,'voz',nombre),'')
  const comando=fileURLToPath(new URL('../src/comando.mjs',import.meta.url))
  const r=spawnSync(process.execPath,[comando,'check',dir],{encoding:'utf8',windowsHide:true})
  assert.equal(r.status,1)
  assert.match(r.stderr,/GRABACION_REPETIDA: Take c, Phrase 3 — .*c\.mp3, c\.wav/)
})

test('errores y avisos de las grabaciones',async t=>{
  const dir=temporal(t), voces=await grabar(dir)
  await assert.rejects(chequear(guion,{voces:{dos:voces.dos}}),e=>{
    assert.deepEqual(e.errores[0].numeros,[1,3])
    assert.equal(e.codigo,'GRABACION_FALTA')
    assert.match(e.ingles,/“uno”, “tres”/)
    return true
  })
  const malas={uno:join(dir,'basura.wav'),dos:join(dir,'muda.wav'),tres:join(dir,'video.mp4')}
  writeFileSync(malas.uno,'no es audio')
  wav(malas.dos,new Float32Array(48000))
  await proceso('copia',['-y','-f','lavfi','-i','color=d=1','-c:v','libx264',malas.tres])
  await assert.rejects(chequear(guion,{voces:malas}),e=>{
    assert.deepEqual(e.errores.map(x=>x.numero),[1,2,3])
    assert.deepEqual(e.errores.map(x=>[x.codigo,x.toma]),
      [['GRABACION_ILEGIBLE','uno'],['GRABACION_MUDA','dos'],['GRABACION_ILEGIBLE','tres']])
    return true
  })
  // Más de una hora: 3601 s en 8 kHz.
  const larga=join(dir,'larga.wav')
  wav(larga,{length:3601*48000},{hz:8000})
  await assert.rejects(chequear(guion,{voces:{...voces,uno:larga}}),{codigo:'GRABACION_LARGA'})
  rmSync(larga)
  const avisos=[]
  const corto={...guion,escenas:[{...guion.escenas[0],voz:[{toma:'uno',frase:'Sí'}]}]}
  await chequear(corto,{voces:{uno:voces.uno,sobra:voces.dos},alAvisar:a=>avisos.push(a)})
  assert.deepEqual(avisos.map(a=>a.codigo),['GRABACION_SIN_USO','RITMO_DUDOSO'])
  assert.equal(avisos[1].numero,1)
  assert.match(avisos[1].ingles,/has \d+\.\d letters per second of speech, outside 4 to 28/)

  // El comando: arma voces desde voz/, no escribe y sin FFmpeg sale con 2.
  const proyecto=join(dir,'video'), carpeta=join(proyecto,'voz')
  mkdirSync(carpeta,{recursive:true})
  writeFileSync(join(proyecto,'escenas.json'),JSON.stringify(corto))
  wav(join(carpeta,'uno.wav'),VOCES.uno.audio)
  const comando=fileURLToPath(new URL('../src/comando.mjs',import.meta.url))
  const correr=env=>spawnSync(process.execPath,[comando,'check',proyecto],
    {encoding:'utf8',windowsHide:true,env:{...process.env,...env}})
  let r=correr()
  assert.equal(r.status,0,r.stderr)
  assert.match(r.stderr,/^reading recordings\nWarning RITMO_DUDOSO/)
  assert.deepEqual(readdirSync(proyecto).sort(),['escenas.json','voz'])
  assert.deepEqual(readdirSync(carpeta),['uno.wav'])
  r=correr({MOTOR_FFMPEG:'inexistente'})
  assert.equal(r.status,2)
  assert.match(r.stderr,/PROGRAMA_AUSENTE/)
  writeFileSync(join(carpeta,'uno.mp3'),readFileSync(voces.tres))
  r=correr()
  assert.equal(r.status,1)
  assert.match(r.stderr,/GRABACION_REPETIDA: Take uno, Phrase 1 — .*uno\.mp3, uno\.wav/)
})

const frases=guion.escenas.flatMap(e=>e.voz)
// Conservar los 200 ms iniciales y alinear los archivos al reloj de 10 ms
// del medidor. La pausa entre voces es de un segundo, redondeada hacia arriba.
function unir(partes,ruido=0) {
  let n=0
  const posiciones=partes.map(({palabras})=>{
    const inicio=n
    n+=Math.ceil(palabras.at(-1).fin/480)*480+38400
    return inicio
  })
  const audio=new Float32Array(n)
  partes.forEach(({audio:a},i)=>audio.set(a,posiciones[i]))
  if(ruido) for(let i=0;i<n;i++) audio[i]+=ruido*Math.sin(i)
  return audio
}
const todas=Object.values(VOCES)

test('solo se ignoran toques aislados en los extremos',()=>{
  const medir=(golpe,silencio)=>{
    const n=golpe+silencio
    const audio=new Float32Array(2*n+48000).fill(0.2,n,n+48000)
    audio.fill(0.3,0,golpe).fill(0.3,-golpe)
    const {inicio,fin}=oir(audio)
    return [inicio,audio.length-fin]
  }
  assert.deepEqual(medir(6*480,30*480),[36*480,36*480])
  assert.deepEqual(medir(7*480,30*480),[0,0])
  assert.deepEqual(medir(6*480,29*480),[0,0])
  const solo=oir(new Float32Array(48000).fill(0.2,240,1200))
  assert.deepEqual([solo.inicio,solo.fin],[0,1440])
  const audio=new Float32Array(144000).fill(0.2,0,48000).fill(0.2,72000,72960).fill(0.2,96000)
  assert.deepEqual(oir(audio).pausas,[[48000,72000],[72960,96000]])
  const final=oir(unir([VOCES.uno,voz('Sí')]))
  assert.ok(final.fin>VOCES.uno.audio.length)
  assert.ok(final.fin-final.pausas.at(-1)[1]>6*480)
  const larga=unir(todas)
  const conToques=new Float32Array(larga.length+144000)
  conToques.set(larga,72000)
  for(const i of [240,24000,conToques.length-48000,conToques.length-9600])
    conToques.fill(0.4,i,i+960)
  const limpia=separarGrabacion(frases,oir(larga)).cortes
  assert.deepEqual(separarGrabacion(frases,oir(conToques)).cortes,
    limpia.map(c=>({...c,desde:c.desde+72000})))
  assert.equal(separarGrabacion([],final).falla.codigo,'GRABACION_SIN_FRASES')
})

test('los toques no suenan en la mezcla ni invalidan tiempos escritos',async t=>{
  const dir=temporal(t), ruta=join(dir,'voz.wav')
  const proyecto={...guion,escenas:[guion.escenas[0]]}
  const {audio,palabras}=VOCES.uno
  const ultimo=palabras.at(-1).fin
  const margen=48000
  const x=new Float32Array(margen+ultimo+48000)
  x.set(audio.subarray(0,ultimo),margen)
  const escritos=palabras.map(p=>({...p,inicio:p.inicio+margen,fin:p.fin+margen}))
  const voces={uno:ruta}
  // Un toque de 20 ms medio segundo después de la última palabra.
  const golpe=margen+ultimo+24000
  x.fill(0.4,golpe,golpe+960)
  wav(ruta,x)
  await chequear(proyecto,{voces,palabras:{uno:escritos}})
  for(const i of [240,5040,9840,golpe+4800,golpe+9600]) x.fill(0.4,i,i+960)
  wav(ruta,x)
  await assert.rejects(chequear({...proyecto,escenas:[{...proyecto.escenas[0],voz:[],ventana:48000}]},
    {grabacion:ruta}),{codigo:'GRABACION_SIN_FRASES',ingles:/no phrases.*Remove.*voz/})
  // Aun si la última palabra escrita abarca el golpe, no debe mezclarse.
  escritos.at(-1).fin=x.length
  for(const unica of [true,false]) {
    const {grabadas,palabras:p}=await preparar(proyecto,unica?{}:{uno:escritos},
      unica?undefined:voces,unica?{grabacion:ruta}:{})
    const largo=p.uno.at(-1).fin
    const linea={fps:30,cuadros:Math.ceil(largo/1600),escenas:[{voz:[{toma:'uno',muestra:0,largo}]}]}
    const mezcla=new Float32Array((await senal(linea,grabadas,{})).buffer)
    assert.ok(mezcla.subarray(0,p.uno[0].inicio-480).every(v=>v===0))
    assert.ok(mezcla.some(v=>v>0.1))
    if(unica) assert.ok(largo<golpe-margen)
    else assert.ok(mezcla.subarray(golpe).every(v=>v===0))
  }
})

test('cortes con ruido, silencio exterior y palabras en el reloj de cada archivo',()=>{
  for(const ruido of [0,0.002]) {
    const audio=unir(todas,ruido)
    const {cortes}=separarGrabacion(frases,oir(audio))
    assert.equal(cortes.length,3)
    for(const [i,{desde,oido}] of cortes.entries()) {
      const {frase}=frases[i]
      assert.equal(oido.inicio,9600)
      assert.deepEqual(estimar(frase,oido),estimar(frase,oir(todas[i].audio)))
      if(i) assert.ok(desde>=cortes[i-1].desde+cortes[i-1].oido.muestras)
    }
  }
  const audio=new Float32Array(VOCES.uno.audio.length+96000)
  audio.set(VOCES.uno.audio,48000)
  const {cortes}=separarGrabacion([frases[0]],oir(audio))
  assert.equal(cortes.length,1)
  assert.equal(cortes[0].desde,48000)
  assert.equal(cortes[0].oido.inicio,9600)
  const breve={toma:'fin',frase:'Fin'}
  assert.equal(separarGrabacion([...frases,breve],oir(unir([...todas,voz('Fin')]))).cortes.length,4)
})

test('diagnóstico de unión, pausa interna, repetición y omisión',()=>{
  const [a,b,c]=todas
  const probar=partes=>separarGrabacion(frases,oir(unir(partes))).falla
  const juntas=probar([a,voz(FRASES.dos+' '+FRASES.tres)])
  assert.equal(juntas.codigo,'FRASES_JUNTAS')
  assert.deepEqual([juntas.numero,juntas.numeroSiguiente],[2,3])
  assert.match(juntas.ingles,/^Take dos, Phrases 2 and 3 — At /)
  assert.match(juntas.mensaje,/frases 2 y 3/)
  assert.equal(juntas.toma,'dos')
  assert.equal(juntas.siguiente,'tres')
  assert.match(juntas.ingles,/El rayo llega antes.*Los pulpos tienen tres.*voz\//)
  assert.ok(+juntas.segundo>3)
  const primera=voz('El rayo'), resto=voz('llega antes que el trueno, porque la luz viaja mucho antes.')
  for(const [partes,toma] of [[[a,primera,resto,c],'dos'],[[a,a,b,c],'uno']]) {
    const d=probar(partes)
    assert.equal(d.codigo,'FRASE_PARTIDA')
    assert.equal(d.toma,toma)
    assert.match(d.mensaje,/grabala de corrido/)
  }
  // Dos y tres tienen las mismas 53 letras. No se puede atribuir la repetición.
  assert.equal(probar([a,b,b,c]).codigo,'CORTES_DUDOSOS')
  assert.equal(probar([a,primera,resto]).codigo,'RITMOS_DISTINTOS')
  assert.match(juntas.ingles,/said both phrases with a one-second pause/)
  assert.deepEqual(probar([a]).lugares,[])
  assert.equal(probar([a]).codigo,'CORTES_DUDOSOS')
})

// Duraciones exactas en muestras para probar los límites sin redondeo.
function medir(textos,tiempos,silencios=[]) {
  let fin=0
  const pausas=[]
  tiempos.forEach((t,i)=>{
    if(i) pausas.push([fin,fin+=silencios[i-1]??48000])
    fin+=t
  })
  return separarGrabacion(textos.map((frase,i)=>({frase,toma:String(i)})),
    {inicio:0,fin,muestras:fin,pausas})
}
test('límites de pausa, separación, ritmo y ambigüedad',()=>{
  const larga='uno dos tres', par=[larga,larga]
  assert.ok(medir(par,[48000,48000],[38400]).cortes)
  assert.equal(medir(par,[48000,48000],[38399]).falla.codigo,'FRASES_JUNTAS')
  assert.ok(medir(par,[24000,24000,48000],[38400,48000]).cortes)
  assert.ok(medir(par,[24000,24000,48000],[38401,48000]).falla)
  for(const [frase,limite] of [[larga,25000],['cinco cinco',15000],['abcdefghij',15000]]) {
    const probar=n=>medir([frase,'cinco cinco'],[n,90000-n])
    assert.ok(probar(limite).cortes)
    assert.ok(probar(limite-1).falla)
  }
  // Una omisión y una frase partida al medio pueden sesgar la media.
  for(const n of [45000,45001])
    assert.equal(medir([...par,larga],[n,25000,25000]).falla.codigo,'RITMOS_DISTINTOS')
  const dudosa=medir([...par,larga],[48000,48000]).falla
  assert.equal(dudosa.codigo,'CORTES_DUDOSOS')
  assert.equal(dudosa.toma,undefined)
  assert.match(dudosa.ingles,/Expected 3 phrases and found 2/)
  assert.match(dudosa.ingles,/uncertain.*0.00 s.*uno dos tres.*2.00 s/)
  assert.deepEqual(dudosa.lugares.map(l=>l.toma),['0','1'])
  // Para dos duraciones, el cociente de errores cruza 4 en 48000 * 2^(1/3).
  assert.equal(medir([...par,larga],[60476,48000]).falla.codigo,'CORTES_DUDOSOS')
  assert.equal(medir([...par,larga],[60477,48000]).falla.codigo,'FRASES_JUNTAS')
  const repetidas=medir(Array(5).fill(larga),Array(6).fill(48000)).falla
  assert.deepEqual(repetidas.lugares.map(l=>l.segundo),['0.00','2.00','4.00'])
})

test('dispersión del ritmo y extremos para revisar',()=>{
  const larga='uno dos tres', par=[larga,larga]
  // Para dos frases, el desvío es la mitad del logaritmo del cociente.
  assert.ok(medir(par,[25000,37295]).cortes)
  const d=medir(par,[25000,37296]).falla
  assert.equal(d.codigo,'RITMOS_DISTINTOS')
  assert.deepEqual([d.rapida.toma,d.lenta.toma],['0','1'])
  assert.match(d.ingles,/1\.52 s.*uno dos tres.*0\.00 s.*Listen/)
  assert.match(d.mensaje,/Escuchá si cada una/)
  const tiempos=Array(40).fill(48000)
  tiempos[4]=32000
  tiempos[25]=64000
  assert.ok(medir(Array(40).fill(larga),tiempos).cortes)
  tiempos[4]=20000
  tiempos[25]=100000
  const varias=medir(Array(40).fill(larga),tiempos).falla
  assert.deepEqual([varias.rapida.toma,varias.lenta.toma],['4','25'])
})

test('una decodificación inicial y una por MP4, con cada frase en su lugar',async t=>{
  const dir=temporal(t), grabacion=join(dir,'voz.wav'), trabajo=join(dir,'build')
  const proyecto=structuredClone(guion)
  proyecto.salidas.push({id:'dos',formato:'vertical',
    zonas:[{nombre:'general',arriba:200,derecha:140,abajo:400,izquierda:60}]})
  const voces={}, partes=proyecto.escenas.map((e,i)=>{
    const v=e.voz[0]
    v.frase=['Un sol','Una nube azul','El viento'][i]
    v.pausa=4800
    e.subtitulos={palabras:1}
    const parte=voz(v.frase,i+10)
    voces[v.toma]=join(dir,v.toma+'.wav')
    wav(voces[v.toma],parte.audio)
    return parte
  })
  wav(grabacion,unir(partes))
  const separadas=await chequear(proyecto,{voces})
  const juntas=await chequear(proyecto,{grabacion})
  let veces=0
  const {salidas}=await renderizar(proyecto,{trabajo,grabacion,
    alAvanzar({etapa}) { if(etapa==='decodificación') veces++ }})
  assert.equal(veces,3)
  assert.equal(salidas.length,2)
  for(const [j,{mp4}] of salidas.entries()) {
    const mezcla=await audioDe(mp4)
    for(const [i,e] of juntas[j].escenas.entries()) {
      const [v]=e.voz
      assert.deepEqual(v,separadas[j].escenas[i].voz[0])
      assert.equal(v.palabras.length,partes[i].palabras.length)
      for(const [k,p] of v.palabras.entries()) {
        assert.ok(p.muestra>=v.muestra && p.muestra+p.largo<=v.muestra+v.largo)
        assert.ok(Math.abs(p.muestra-v.muestra-partes[i].palabras[k].inicio)<=0.3*48000)
      }
      const r=parecido(mezcla,partes[i].audio,v.muestra,v.largo).r
      t.diagnostic(j+' '+v.toma+' r='+r.toFixed(3))
      assert.ok(r>0.9)
      assert.ok(parecido(mezcla,partes[(i+1)%3].audio,v.muestra,v.largo).r<0.5)
    }
  }
  await assert.rejects(renderizar(proyecto,{trabajo,grabacion,
    alAvanzar({etapa}) { if(etapa==='salida') appendFileSync(grabacion,Buffer.alloc(2)) }
  }),{codigo:'GRABACION_MODIFICADA'})
  const otras=await chequear(proyecto,{grabacion})
  assert.notEqual(otras[0].huella,juntas[0].huella)
})

test('tiempos escritos y fuentes incompatibles',async t=>{
  const dir=temporal(t), grabacion=join(dir,'voz.wav'), voces={uno:grabacion}
  const proyecto={...guion,escenas:[guion.escenas[0]]}
  const {audio,palabras}=VOCES.uno
  wav(grabacion,audio)
  const fin=n=>({uno:[...palabras.slice(0,-1),{...palabras.at(-1),fin:n}]})
  const final=oir(audio).fin
  for(const n of [final-2400,audio.length]) await chequear(proyecto,{voces,palabras:fin(n)})
  for(const n of [final-2401,audio.length+1])
    await assert.rejects(chequear(proyecto,{voces,palabras:fin(n)}),e=>{
      assert.match(e.ingles,/Take uno.*palabras.json/)
      return e.codigo==='TIEMPOS_GRABACION'
    })
  await assert.rejects(chequear(proyecto,{grabacion,palabras:{uno:palabras}}),{codigo:'TIEMPOS_SIN_ORIGEN'})
  await assert.rejects(chequear(proyecto,{grabacion,voces}),{codigo:'FUENTES_DE_VOZ'})
  await assert.rejects(chequear(proyecto,{grabacion:42}),{codigo:'TIPO_INVALIDO'})
  writeFileSync(join(dir,'escenas.json'),JSON.stringify(proyecto))
  const comando=fileURLToPath(new URL('../src/comando.mjs',import.meta.url))
  const correr=()=>spawnSync(process.execPath,[comando,'check',dir],{encoding:'utf8',windowsHide:true})
  assert.equal(correr().status,0)
  for(const nombre of ['voz.mp3','voz.m4a','voz']) {
    const ruta=join(dir,nombre)
    if(nombre==='voz') mkdirSync(ruta)
    else writeFileSync(ruta,'')
    const r=correr()
    assert.equal(r.status,1)
    assert.match(r.stderr,/FUENTES_DE_VOZ/)
    assert.ok(r.stderr.includes(nombre==='voz'?'voz/':nombre) && r.stderr.includes('voz.wav'))
    rmSync(ruta,{recursive:true})
  }
})

// El MP3 lo escribe FFmpeg con su etiqueta Info. Bajo 32 kHz declara 529
// muestras de retardo de menos.
test('un mp3 de cada frecuencia queda en hora',async t=>{
  const dir=temporal(t), original=new Float32Array(96000)
  // Un barrido grave: entra entero hasta en la banda de 8 kHz.
  for(let i=24000;i<72000;i++) {
    const t=(i-24000)/48000
    original[i]=.3*Math.sin(2*Math.PI*(200*t+900*t*t))
  }
  wav(join(dir,'origen.wav'),original)
  for(const hz of [8000,11025,16000,22050,24000,44100,48000]) {
    const mp3=join(dir,hz+'.mp3'), partes=[]
    await proceso('copia',['-y','-i',join(dir,'origen.wav'),'-ar',String(hz),mp3])
    const muestras=await decodificar(mp3,{},x=>partes.push(x.slice()))
    const audio=new Float32Array(muestras)
    let i=0
    for(const p of partes) { audio.set(p,i); i+=p.length }
    const {r,lugar}=parecido(audio,original.subarray(24000,30000),24000,6000,4800)
    t.diagnostic(hz+' Hz: corrido '+lugar+' muestras, r='+r.toFixed(3)+', largo '+muestras)
    assert.ok(Math.abs(lugar)<=4,hz+' Hz corrido '+lugar)
    assert.ok(r>0.9,hz+' Hz r='+r)
  }
})
