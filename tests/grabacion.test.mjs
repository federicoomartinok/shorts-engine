import test from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir,setPriority } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chequear,renderizar } from '../src/index.mjs'
import { medidor,escuchar,estimar,ritmo,RITMO } from '../src/grabacion.mjs'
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

test('errores y avisos de las grabaciones',async t=>{
  const dir=temporal(t), voces=await grabar(dir)
  await assert.rejects(chequear(guion,{voces:{dos:voces.dos}}),e=>{
    assert.equal(e.codigo,'GRABACION_FALTA')
    assert.match(e.ingles,/“uno”, “tres”/)
    return true
  })
  const malas={uno:join(dir,'basura.wav'),dos:join(dir,'muda.wav'),tres:join(dir,'video.mp4')}
  writeFileSync(malas.uno,'no es audio')
  wav(malas.dos,new Float32Array(48000))
  await proceso('copia',['-y','-f','lavfi','-i','color=d=1','-c:v','libx264',malas.tres])
  await assert.rejects(chequear(guion,{voces:malas}),e=>{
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
  assert.match(r.stderr,/GRABACION_REPETIDA: Take uno — .*uno\.mp3, uno\.wav/)
})
