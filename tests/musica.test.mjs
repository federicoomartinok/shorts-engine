import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { appendFileSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { dirname,join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chequear,renderizar } from '../src/index.mjs'
import { mezclar } from '../src/audio.mjs'
import { decodificar } from '../src/grabacion.mjs'
import { PAUSA_LARGA,conMusica,potencia,prepararMusica,repetir,subidas,topes,vueltas } from '../src/musica.mjs'
import { proceso } from '../src/proceso.mjs'
import { voz,wav } from './voces.mjs'
import { escenas as guion,palabras,temporal } from './paquete.mjs'

setPriority(10)
const T=48000
const db=x=>10*Math.log10(x)
const tono=(n,hz,vol)=>Float32Array.from({length:n},(_,i)=>vol*Math.sin(2*Math.PI*hz*i/T))
const conAjustes=(musica,datos=guion)=>({...datos,audio:{...datos.audio,musica}})
const abrir=(ruta,ajustes)=>prepararMusica({audio:{musica:ajustes}},ruta,{})

async function leer(ruta,total) {
  const x=new Float32Array(total+1024)
  let i=0
  await decodificar(ruta,{},b=>{ x.set(b.subarray(0,x.length-i),i); i+=b.length })
  return x.subarray(0,total)
}

test('la potencia usa la ponderación de LUFS y solo las palabras',()=>{
  // BS.1770: un seno de 997 Hz a fondo de escala da -3,01 LUFS, con -0,691 aparte.
  const palabra=[{muestra:T,largo:T}]
  const medir=hz=>db(potencia(tono(3*T,hz,1),palabra))
  assert.ok(Math.abs(medir(997)-0.691+3.01)<0.02,String(medir(997)))
  assert.ok(medir(40)<medir(997)-4)
  const x=tono(3*T,997,1)
  x.fill(0,0,T).fill(0,2*T)
  assert.ok(Math.abs(db(potencia(x,palabra))-medir(997))<0.02)
  assert.ok(db(potencia(x,[{muestra:0,largo:3*T}]))<medir(997)-4)
})

test('sube solo en pausas largas, sin saltos, y vuelve antes de la voz',()=>{
  const curva=(palabras,total)=>{ const s=subidas(palabras,total); return Float32Array.from({length:total},(_,i)=>s(i)) }
  const corta=curva([{muestra:0,largo:T},{muestra:T+PAUSA_LARGA-1,largo:T}],2*T+PAUSA_LARGA)
  assert.ok(corta.every(v=>v===0))
  const b=5*T, total=9*T
  const larga=curva([{muestra:2*T,largo:T/2},{muestra:2.6*T,largo:.4*T},{muestra:b,largo:T}],total)
  assert.equal(larga[0],1)
  assert.equal(larga[4*T],1)
  assert.equal(larga[total-1],1)
  // Con cada palabra, y desde una décima antes, está abajo.
  for(const [desde,hasta] of [[2*T-T/10,3*T],[b-T/10,b+T]]) assert.ok(larga.subarray(desde,hasta).every(v=>v===0))
  let salto=0
  for(let i=1;i<total;i++) salto=Math.max(salto,Math.abs(larga[i]-larga[i-1]))
  assert.ok(salto<1/(0.2*T),String(salto))
  assert.ok(curva([],T/2).every(v=>v===1))
})

// Una voz de 1 kHz con golpes, que loudnorm no puede subir de manera pareja.
const PALABRAS=[[1,2],[2.2,3.5],[6.5,8],[8.3,9.5]].map(([a,b])=>({muestra:Math.round(a*T),largo:Math.round((b-a)*T)}))
const LINEA={fps:30,cuadros:360,lufs:-17,escenas:[{voz:[{palabras:PALABRAS}]}]}
const PAUSAS=[{muestra:Math.round(4.4*T),largo:T}]
function hablada() {
  const x=new Float32Array(12*T)
  for(const {muestra,largo} of PALABRAS) {
    for(let i=0;i<largo;i++) x[muestra+i]=.12*Math.min(1,i/240,(largo-1-i)/240)*Math.sin(2*Math.PI*1000*i/T)
    for(let i=4000;i<largo;i+=12000) x[muestra+i]=.69
  }
  return x
}
const bytes=x=>Buffer.from(Float32Array.from(x).buffer)

test('nivel con voz y en las pausas, con la voz igual que sin música',async t=>{
  const dir=temporal(t), ruta=join(dir,'musica.wav'), total=12*T
  wav(ruta,tono(20*T,440,.2))
  const musica=await abrir(ruta)
  const medir=async(config,senal,voz)=>{
    const y=await leer(await mezclar(LINEA,dir,config,senal),total)
    let p=0,q=0
    for(const {muestra,largo} of PALABRAS) for(let i=muestra;i<muestra+largo;i++) { p+=voz[i]*y[i]; q+=voz[i]**2 }
    const g=p/q, resto=y.map((v,i)=>v-g*voz[i]), nivel=db(potencia(voz,PALABRAS)*g*g)
    return {g,debajo:db(potencia(resto,PALABRAS))-nivel,pausa:db(potencia(resto,PAUSAS))-nivel}
  }
  const sola=Float32Array.from(await leer(await mezclar(LINEA,dir,{},bytes(hablada())),total))

  // Antes del volumen final, la suma no toca la voz: lo que se agrega es solo la música.
  const suma=await conMusica(LINEA,Float32Array.from(sola),musica,{})
  const agregada=suma.map((v,i)=>v-sola[i])
  const otra=await conMusica(LINEA,sola.map(v=>-v),musica,{})
  assert.ok(otra.every((v,i)=>Math.abs(v+sola[i]-agregada[i])<1e-6))
  const nivel=db(potencia(sola,PALABRAS))
  assert.ok(Math.abs(db(potencia(agregada,PALABRAS))-nivel+13)<0.05)
  assert.ok(Math.abs(db(potencia(agregada,PAUSAS))-nivel+8)<0.05)

  const bien=m=>Math.abs(m.debajo+13)<1 && Math.abs(m.pausa+8)<1
  const con=await medir({musica},bytes(hablada()),sola)
  t.diagnostic('mezcla: '+JSON.stringify(con))
  assert.ok(bien(con))
  // Control negativo: normalizar la voz y la música juntas cambia la diferencia.
  const juntas=await medir({},bytes(await conMusica(LINEA,hablada(),musica,{})),sola)
  t.diagnostic('normalizadas juntas: '+JSON.stringify(juntas))
  assert.ok(!bien(juntas))
  // Los ajustes mandan.
  const ajustada=await conMusica(LINEA,Float32Array.from(sola),await abrir(ruta,{volumen:-20,subida:0}),{})
  const m=ajustada.map((v,i)=>v-sola[i])
  for(const tramo of [PALABRAS,PAUSAS]) assert.ok(Math.abs(db(potencia(m,tramo))-nivel+20)<0.05)
})

test('empieza en desde, se corta y termina en silencio',async t=>{
  const dir=temporal(t), ruta=join(dir,'musica.wav'), total=4*T
  const x=tono(30*T,300,.3).map((v,i)=>v*(.2+.8*i/(30*T)))
  wav(ruta,x)
  const fondo=await repetir(await abrir(ruta,{desde:2.5}),total,{})
  // Una canción larga solo ocupa lo que dura el video.
  assert.equal(fondo.length,total)
  assert.ok(fondo.every((v,i)=>Math.abs(v-x[2.5*T+i])<1e-4))
  const linea={escenas:[{voz:[]}]}
  const y=await conMusica(linea,new Float32Array(total),await abrir(ruta),{})
  assert.equal(y[0],0)
  assert.equal(y[total-1],0)
  const niveles=[15,10,5,1].map(d=>db(potencia(y,[{muestra:total-d*T/10,largo:T/10}])))
  t.diagnostic('final: '+niveles.map(n=>n.toFixed(1)).join(', ')+' dB')
  assert.ok(niveles.every((n,i)=>!i || n<niveles[i-1]))
  assert.ok(niveles[3]<niveles[0]-30)
  assert.ok(db(potencia(fondo,[{muestra:total-T/10,largo:T/10}]))>niveles[0]-3)
})

// Ruido suave: entre una muestra y la siguiente cambia poco.
function ruido(n) {
  const x=new Float32Array(n)
  let s=7,a=0,b=0
  for(let i=0;i<n;i++) {
    s=(Math.imul(1664525,s)+1013904223)>>>0
    a+=.03*(s/2147483648-1-a)
    b+=.03*(a-b)
    x[i]=2*b
  }
  return x
}
const mayorSalto=x=>x.reduce((m,v,i)=>i?Math.max(m,Math.abs(v-x[i-1])):0,0)

test('la repetición no salta ni cambia de volumen, tampoco con silencio al final del archivo',async t=>{
  const dir=temporal(t), ruta=join(dir,'musica.wav'), total=14*T
  const x=ruido(4*T+137)
  const conSilencio=new Float32Array(x.length+2*T)
  conSilencio.set(x)
  const limite=1.5*mayorSalto(x)
  const pegada=Float32Array.from({length:total},(_,i)=>x[i%x.length])
  const nivel=(y,i)=>db(potencia(y,[{muestra:i*T/2,largo:T/2}]))
  const parejo=y=>{ const n=Array.from({length:2*total/T-1},(_,i)=>nivel(y,i+1)); return Math.max(...n)-Math.min(...n) }
  for(const archivo of [x,conSilencio]) {
    wav(ruta,archivo)
    const y=await repetir(await abrir(ruta),total,{})
    t.diagnostic('salto '+mayorSalto(y).toFixed(4)+' de '+limite.toFixed(4)+', variación '+parejo(y).toFixed(1)+' dB')
    assert.ok(mayorSalto(y)<=limite)
    assert.ok(parejo(y)<5)
  }
  // Controles negativos: pegar los extremos salta; repetir el silencio deja un hueco.
  t.diagnostic('pegada: salto '+mayorSalto(pegada).toFixed(4))
  assert.ok(mayorSalto(pegada)>limite)
  assert.ok(parejo(Float32Array.from({length:total},(_,i)=>conSilencio[i%conSilencio.length]))>5)
})

test('las repeticiones se saltean el silencio del principio, la primera vez no',async t=>{
  const dir=temporal(t), ruta=join(dir,'musica.wav'), total=16*T
  const x=ruido(5*T)
  x.fill(0,0,2*T)
  wav(ruta,x)
  const minimo=(y,desde)=>Math.min(...Array.from({length:(total-desde)/(T/2)},(_,i)=>db(potencia(y,[{muestra:desde+i*T/2,largo:T/2}]))))
  const nivel=db(potencia(x,[{muestra:2*T,largo:3*T}]))
  for(const desde of [0,1,3]) {
    const y=await repetir(await abrir(ruta,{desde}),total,{})
    // Hasta el primer cruce es el archivo tal cual, con su silencio.
    assert.ok(y.subarray(0,(5-desde)*T-T).every((v,i)=>Math.abs(v-x[desde*T+i])<1e-4))
    const peor=minimo(y,Math.max(0,2-desde)*T)-nivel
    t.diagnostic('desde '+desde+': el medio segundo más bajo, '+peor.toFixed(1)+' dB')
    assert.ok(peor>-5)
  }
  // Control negativo: repetir el archivo entero deja el hueco.
  assert.ok(minimo(Float32Array.from({length:total},(_,i)=>x[i%x.length]),2*T)-nivel<-40)
  // Con menos de un segundo de sonido, la vuelta no se acorta más que eso.
  x.fill(0,0,4.7*T)
  wav(ruta,x)
  assert.equal((await abrir(ruta)).vuelta,4*T)
})

// Dos frases, con pausas largas al principio, en el medio y al final.
const DICHO=[{muestra:3*T,largo:2*T},{muestra:8*T,largo:2*T}]
const DURA=14*T
const VOZ=new Float32Array(DURA)
for(const {muestra,largo} of DICHO) VOZ.set(tono(largo,1000,.1),muestra)
const cancion=nivel=>tono(DURA,440,1).map((v,i)=>v*10**(nivel(i/T)/20))

// La mezcla con la ganancia única, sin tope, y con el tope.
async function mezclas(musica) {
  const con=await conMusica({escenas:[{voz:[{palabras:DICHO}]}]},Float32Array.from(VOZ),musica,{})
  const fondo=await repetir(musica,DURA,{}), sube=subidas(DICHO,DURA), {volumen,subida}=musica.ficha
  const debajo=potencia(fondo,DICHO), nivel=Math.sqrt(potencia(VOZ,DICHO)/debajo)*10**(volumen/20)
  const sin=Float32Array.from(VOZ)
  for(let i=0;i<DURA;i++) {
    const x=(DURA-1-i)/(1.5*T), final=x>=1 ? 1 : (1-Math.cos(Math.PI*x))/2
    sin[i]+=fondo[i]*nivel*10**(subida*sube(i)/20)*Math.min(1,i/240)*final
  }
  return {con,sin,tope:topes(fondo,debajo)}
}

test('ningún segundo de música pasa de lo pedido más 3 dB, en las pausas ni con voz',async t=>{
  const dir=temporal(t), ruta=join(dir,'musica.wav')
  // Cuánto se pasa el peor segundo, contra -8 dB en las pausas y -13 dB con voz.
  const exceso=mezcla=>{
    const musica=mezcla.map((v,i)=>v-VOZ[i]), voz=db(potencia(VOZ,DICHO))
    let peor=-Infinity
    for(let a=0;a+T<=DURA;a+=T/2) {
      const pedido=DICHO.some(p=>a>=p.muestra && a+T<=p.muestra+p.largo) ? -13 : -8
      peor=Math.max(peor,db(potencia(musica,[{muestra:a,largo:T}]))-voz-pedido)
    }
    return peor
  }
  const casos={}
  for(const suave of [-45,-30]) for(const [donde,a,b] of [['principio',0,2.5],['pausa',5.5,7.5],['final',10.5,14]])
    casos[donde+', suave a '+suave+' dB']=s=>s>=a && s<b ? -10 : suave
  casos['crece debajo de las palabras']=s=>-45+2.5*s
  casos['una frase tapa a la otra']=s=>s>=9 && s<10 ? -10 : -40
  for(const [nombre,nivel] of Object.entries(casos)) {
    wav(ruta,cancion(nivel))
    const {con,sin,tope}=await mezclas(await abrir(ruta))
    t.diagnostic(nombre+': se pasa '+exceso(sin).toFixed(1)+' dB sin tope y '+exceso(con).toFixed(1)+' con tope')
    assert.ok(exceso(sin)>4)
    assert.ok(exceso(con)<=3.05)
    // Baja una vez y vuelve una vez, de a poco: ni saltos ni bombeo.
    let giros=0, sentido=0, salto=0, antes=tope(0)
    for(let i=1;i<DURA;i++) {
      const ahora=tope(i), d=ahora-antes
      salto=Math.max(salto,Math.abs(d))
      if(Math.abs(d)>1e-9 && Math.sign(d)!==sentido) { sentido=Math.sign(d); giros++ }
      antes=ahora
    }
    assert.ok(giros<=2,nombre+': '+giros)
    assert.ok(salto*T<40,nombre+': '+salto*T+' dB/s')
  }
})

test('una canción pareja sale con los mismos bytes que sin tope',async t=>{
  const dir=temporal(t), ruta=join(dir,'musica.wav')
  const iguales=async x=>{
    wav(ruta,x)
    const {con,sin}=await mezclas(await abrir(ruta,{entrada:0}))
    return Buffer.from(con.buffer).equals(Buffer.from(sin.buffer))
  }
  const golpes=bpm=>Float32Array.from({length:DURA},(_,i)=>{
    const s=i%(60/bpm*T)/T
    return .6*Math.exp(-12*s)*Math.sin(2*Math.PI*60*s)+.02*Math.sin(2*Math.PI*330*i/T)
  })
  assert.ok(await iguales(tono(DURA,440,.2)))
  // Se repite en fase: cada cruce suma hasta 3 dB en un instante.
  assert.ok(await iguales(tono(4*T,440,.2)))
  for(const bpm of [50,60,90,120]) assert.ok(await iguales(golpes(bpm)),String(bpm))
  // A los dos lados del margen de 3 dB.
  const escalon=d=>cancion(s=>s>=5.5 && s<7.5 ? -20+d : -20)
  assert.ok(await iguales(escalon(2.9)))
  assert.ok(!await iguales(escalon(3.1)))
})

test('the music comes in smoothly and the voice at frame 0 does not change',async t=>{
  const dir=temporal(t), ruta=join(dir,'musica.wav'), total=6*T
  wav(ruta,tono(8*T,440,.2))
  const dichas=[{muestra:0,largo:T},{muestra:2*T,largo:2*T}]
  const hablado=new Float32Array(total)
  for(const {muestra,largo} of dichas) hablado.set(tono(largo,1000,.1),muestra)
  const linea={escenas:[{voz:[{palabras:dichas}]}]}
  const sola=async entrada=>{
    const musica=await abrir(ruta,entrada===undefined?{}:{entrada})
    const y=await conMusica(linea,Float32Array.from(hablado),musica,{})
    // With the voice inverted, only the voice may change sign.
    const otra=await conMusica(linea,hablado.map(v=>-v),musica,{})
    const fondo=y.map((v,i)=>(v+otra[i])/2)
    assert.ok(y.every((v,i)=>Math.abs(v-fondo[i]-hablado[i])<1e-6))
    return fondo
  }
  const nivel=(y,a,b)=>db(potencia(y,[{muestra:Math.round(a*T),largo:Math.round((b-a)*T)}]))
  const golpe=await sola(0), suave=await sola(), lenta=await sola(1)
  const curva=y=>Array.from({length:10},(_,k)=>nivel(y,k*.05,(k+1)*.05)-nivel(golpe,.5,1))
  t.diagnostic('entrada 0: '+curva(golpe).map(v=>v.toFixed(1)).join(' '))
  t.diagnostic('default: '+curva(suave).map(v=>v.toFixed(1)).join(' '))
  // Negative control: at once, it is already loud in the first 50 ms.
  assert.ok(curva(golpe)[0]>-3)
  assert.ok(curva(suave)[0]<-20)
  assert.ok(curva(suave).every((v,i,c)=>!i || v>c[i-1]-.1))
  assert.ok(Math.abs(curva(suave)[6])<.1)
  assert.ok(nivel(lenta,.4,.5)<nivel(golpe,.4,.5)-3)
  // After coming in, every sample is the same.
  assert.ok(suave.subarray(.3*T).every((v,i)=>v===golpe[.3*T+i]))
  // The setting is part of the fingerprint of the run.
  assert.equal((await abrir(ruta)).ficha.entrada,.3)
  const huellas=[]
  for(const entrada of [.3,0]) huellas.push((await chequear(conAjustes({entrada}),{palabras,musica:ruta}))[0].huella)
  assert.notEqual(huellas[0],huellas[1])
})

test('repeats skip a fade-out at the end of the file and nothing else',async t=>{
  const dir=temporal(t), ruta=join(dir,'musica.wav'), total=26*T
  const medio=(y,i)=>db(potencia(y,[{muestra:i*T/2,largo:T/2}]))
  const bajon=y=>Math.min(...Array.from({length:2*y.length/T-1},(_,i)=>medio(y,i+1)))-medio(y,4)
  const forma=(dura,volumen)=>tono(dura*T,440,.3).map((v,i)=>v*volumen(i/T))
  const apaga=dura=>s=>Math.min(1,(12-s)/dura)
  for(const dura of [2,4]) {
    const x=forma(12,apaga(dura))
    wav(ruta,x)
    const musica=await abrir(ruta)
    const antes=bajon(await repetir({...musica,cola:0},total,{})), ahora=bajon(await repetir(musica,total,{}))
    t.diagnostic('fade-out of '+dura+' s: '+antes.toFixed(1)+' dB with it, '+ahora.toFixed(1)+' without')
    assert.ok(antes<-5)
    assert.ok(ahora>-3)
    // A video no longer than the file plays it whole, and so does the last repeat.
    for(const largo of [musica.fin-1000,musica.fin])
      assert.ok((await repetir(musica,largo,{})).every((v,i)=>Math.abs(v-x[i])<1e-4))
    const {periodo}=vueltas(musica,total), final=musica.fin+periodo
    const y=await repetir(musica,final,{})
    assert.ok(y.subarray(final-6*T).every((v,i)=>Math.abs(v-x[musica.fin-6*T+i])<1e-4))
  }
  // Their own way of sounding: these repeat as before.
  const nota=cada=>s=>Math.exp(-(s%cada))
  for(const [nombre,dura,volumen] of [
    ['steady',12,()=>1],['with pauses',12,s=>s%4<2.8 ? 1 : 0],['stops at once',11.5,s=>s%4<2.8 ? 1 : 0],
    ['quiet ending',12,s=>s<9 ? 1 : .3],['notes that die away',16,nota(4)],['only a fade-out',12,apaga(12)]
  ]) {
    wav(ruta,forma(dura,volumen))
    assert.equal((await abrir(ruta)).cola,0,nombre)
  }
})

test('warns when the music repeats too often',async t=>{
  const dir=temporal(t), ruta=join(dir,'musica.wav')
  const avisos=async(largo,ventana)=>{
    wav(ruta,tono(Math.round(largo*T),440,.2))
    const lista=[]
    const datos={...guion,escenas:[{id:'sola',anim:'tarjeta',parametros:{texto:'Hola'},voz:[],ventana}],total:0}
    await chequear(datos,{palabras:{},musica:ruta,alAvisar:a=>lista.push(a)})
    return lista
  }
  const [corta,...mas]=await avisos(1.2,6*T)
  assert.deepEqual(mas,[])
  assert.equal(corta.codigo,'MUSICA_REPITE_MUCHO')
  assert.match(corta.ingles,/1\.2 s of the file are used and the same 0\.6 s repeat.*\(repeats: 9\)\. Use at least 5 s/)
  assert.match(corta.mensaje,/1\.2 s.*0\.6 s, 9 veces.*al menos 5 s/)
  // Both sides of the limit: one repeat every 4 s.
  assert.equal((await avisos(4.9,6*T)).length,1)
  assert.deepEqual(await avisos(5,6*T),[])
  // It does not repeat.
  assert.deepEqual(await avisos(1.2,T),[])
})

test('errores de la música',async t=>{
  const dir=temporal(t), ruta=join(dir,'musica.wav')
  const rechaza=(musica,codigo,datos=guion)=>assert.rejects(chequear(datos,{palabras,musica}),{codigo})
  wav(ruta,tono(3*T,440,.2))
  await rechaza(undefined,'MUSICA_FALTA',conAjustes({volumen:-15}))
  await rechaza(5,'TIPO_INVALIDO')
  await rechaza(ruta,'LIMITE_INVALIDO',conAjustes({volumen:1}))
  await rechaza(ruta,'LIMITE_INVALIDO',conAjustes({desde:-1}))
  for(const entrada of [-0.1,10.1]) await rechaza(ruta,'LIMITE_INVALIDO',conAjustes({entrada}))
  await rechaza(ruta,'CAMPO_DESCONOCIDO',conAjustes({pausa:1}))
  await rechaza(ruta,'MUSICA_CORTA',conAjustes({desde:2.1}))
  await chequear(conAjustes({desde:2}),{palabras,musica:ruta})
  await rechaza(join(dir,'no-esta.wav'),'MUSICA_ILEGIBLE')
  const mala=join(dir,'mala.wav')
  writeFileSync(mala,'no es audio')
  await rechaza(mala,'MUSICA_ILEGIBLE')
  wav(mala,new Float32Array(2*T))
  await rechaza(mala,'MUSICA_MUDA')
  wav(mala,{length:3601*T},{hz:8000})
  await rechaza(mala,'MUSICA_LARGA')
  // Suena, pero no mientras se habla.
  const x=tono(12*T,440,.2)
  x.fill(0,0,10*T)
  wav(mala,x)
  await assert.rejects(conMusica(LINEA,hablada(),await abrir(mala),{}),{codigo:'MUSICA_MUDA'})
})

test('el comando toma musica.* de la carpeta y rechaza dos',async t=>{
  const dir=temporal(t)
  writeFileSync(join(dir,'escenas.json'),JSON.stringify(conAjustes({volumen:-15})))
  writeFileSync(join(dir,'palabras.json'),JSON.stringify(palabras))
  const correr=()=>spawnSync(process.execPath,[fileURLToPath(new URL('../src/comando.mjs',import.meta.url)),'check',dir],
    {encoding:'utf8',windowsHide:true})
  assert.match(correr().stderr,/^MUSICA_FALTA: Field audio\.musica — /m)
  wav(join(dir,'origen.wav'),tono(2*T,440,.2))
  for(const nombre of ['musica.mp3','musica.m4a']) {
    await proceso('copia',['-y','-i',join(dir,'origen.wav'),join(dir,nombre)])
    const r=correr()
    if(nombre==='musica.mp3') assert.equal(r.status,0,r.stderr)
    else assert.match(r.stderr,/^MUSICA_REPETIDA: .*musica\.m4a, musica\.mp3/m)
  }
  rmSync(join(dir,'musica.mp3'))
  assert.equal(correr().status,0)
})

test('video con voz grabada y música que se repite',async t=>{
  const dir=temporal(t), musica=join(dir,'musica.wav'), voces={cielo:join(dir,'cielo.wav')}
  const frase='El rayo llega antes que el trueno.'
  wav(voces.cielo,voz(frase,2).audio)
  // Graves fuertes y un acorde sostenido.
  const acorde=[55,220,277,330].map(hz=>tono(2.5*T,hz,.1))
  wav(musica,acorde[0].map((_,i)=>acorde.reduce((s,x)=>s+x[i],0)))
  const {ventana,...escena}=guion.escenas[0]
  const datos={...guion,escenas:[{...escena,voz:[{toma:'cielo',frase,pausa:2*T}]}]}
  const [sin]=await chequear(datos,{voces})
  const [con]=await chequear(datos,{voces,musica})
  const [otros]=await chequear(conAjustes({volumen:-14},datos),{voces,musica})
  assert.equal(sin.musica,undefined)
  assert.equal(new Set([sin,con,otros].map(l=>l.huella)).size,3)

  const trabajo=join(dir,'build')
  const {salidas:[s]}=await renderizar(datos,{voces,musica,trabajo})
  t.diagnostic(JSON.stringify(s.informe))
  const texto=readFileSync(join(dirname(s.mp4),'linea.json'),'utf8')
  assert.deepEqual(JSON.parse(texto).musica,con.musica)
  assert.ok(!texto.includes(JSON.stringify(dir).slice(1,-1)))

  await assert.rejects(renderizar(datos,{voces,musica,trabajo,
    alAvanzar({etapa}) { if(etapa==='salida') appendFileSync(musica,Buffer.alloc(2)) }
  }),{codigo:'MUSICA_MODIFICADA'})
  const [cambiada]=await chequear(datos,{voces,musica})
  assert.notEqual(cambiada.huella,con.huella)
})

test('sin ninguna frase suena la música sola, sin el tono de prueba',async t=>{
  const dir=temporal(t), ruta=join(dir,'musica.wav'), total=4*T
  wav(ruta,tono(5*T,440,.2))
  const linea={fps:30,cuadros:120,lufs:-17,marcas:[],escenas:[{voz:[]}]}
  const y=await leer(await mezclar(linea,dir,{musica:await abrir(ruta)}),total)
  const parte=(x,hz)=>{
    let a=0,b=0
    for(let i=T;i<2*T;i++) { a+=x[i]*Math.sin(2*Math.PI*hz*i/T); b+=x[i]*Math.cos(2*Math.PI*hz*i/T) }
    return Math.hypot(a,b)/(T/2)
  }
  assert.ok(parte(y,440)>.05)
  assert.ok(parte(y,150)<1e-3)
  assert.ok(parte(await leer(await mezclar(linea,dir),total),150)>.05)
})
