import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,statSync,readdirSync,writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { hash } from '../scripts/reglas.mjs'
import { leer } from '../src/leer.mjs'
import { compilar } from '../src/compilar.mjs'
import { trabajo, confirmar } from '../src/trabajo.mjs'
import { componer } from '../src/componer.mjs'
import { mezclar } from '../src/audio.mjs'
import { proceso } from '../src/proceso.mjs'
import { publicar } from '../src/verificar.mjs'
import { EN_PRUEBA, salidaDe, solo, demo, MARCAS_DEMO, copia, vigente } from './comun.mjs'

setPriority(10)

// Todo lo que no puede depender del formato.
const tiempos=l=>({cuadros:l.cuadros,eventos:l.eventos,marcas:l.marcas,
  escenas:l.escenas.map(({id,base,inicio,fin,muestras,subtitulos})=>({id,base,inicio,fin,muestras,subtitulos}))})

function carpeta(t,nombre) {
  mkdirSync('build',{recursive:true})
  const dir=mkdtempSync('build/'+nombre+'-')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}

const atrasar=(origen,destino,muestras,total)=>proceso('copia',['-y','-i',origen,'-c:v','copy',
  '-af','adelay='+muestras+'S:all=1,atrim=end_sample='+total,'-c:a','aac','-b:a','192k',destino])

test('las dos salidas de un mismo guion',async t=>{
  const dir=carpeta(t,'salidas')
  const informes=await demo(dir)
  assert.deepEqual(informes.map(i=>i.salida),['horizontal','vertical'])
  const lineas=EN_PRUEBA.map(f=>JSON.parse(readFileSync(vigente(dir+'/'+f)+'/linea.json')))

  // Medición puntual en CI contra el código de la base, en el mismo runner.
  if(process.env.GITHUB_ACTIONS) {
    const {execFileSync}=await import('node:child_process')
    const base=carpeta(t,'base')
    const archivo=execFileSync('git',['archive','49d630dcf779501a32d321ce8fa80da5db18f16c','src','scripts'])
    execFileSync('tar',['-xf','-','-C',base],{input:archivo})
    const anterior=await import('../'+base+'/src/compilar.mjs')
    const render=await import('../'+base+'/src/componer.mjs')
    const datos=(await import('../'+base+'/src/leer.mjs')).leer()
    for(const l of lineas) {
      const destino=carpeta(t,'original')
      const original=anterior.compilar(datos,{salida:salidaDe(l.formato,datos),marcas:[30,180,330]})
      await render.componer({...original,corrida:'referencia'},destino)
      const ref=JSON.parse(readFileSync(destino+'/linea.json'))
      for(const campo of ['hashAudio','hashFirmas'])
        console.log('Comparación',l.formato,campo,ref[campo],l[campo])
    }
  }

  await t.test('mismos tiempos, eventos y mezcla',async()=>{
    for(const l of lineas) {
      assert.deepEqual(l.marcas,[30,180,330])
      assert.deepEqual(l.eventos.map(e=>e.cuadro),[330])
      assert.deepEqual(l.escenas.map(e=>e.subtitulos.map(s=>[s.inicio,s.fin])),[
        [[30,45],[54,75],[84,99],[108,129],[138,156]],
        [[180,195],[201,219],[231,243],[249,267],[273,288],[294,315],[330,348]]
      ])
    }
    assert.deepEqual(tiempos(lineas[1]),tiempos(lineas[0]))
    assert.equal(lineas[1].hashAudio,lineas[0].hashAudio)
    assert.notDeepEqual(lineas[1].zona,lineas[0].zona)
    // Un evento o una palabra corridos en uno de los dos se ven.
    const movido=leer()
    movido.escenas[1].veredicto.en='@cierto+0.1'
    movido.palabras.forma[0].fin+=4800
    const otra=compilar(movido,{salida:salidaDe('vertical',movido),marcas:MARCAS_DEMO})
    assert.throws(()=>assert.deepEqual(tiempos(otra),tiempos(lineas[0])))
    const aparte=carpeta(t,'mezcla')
    assert.notEqual(hash(readFileSync(await mezclar(otra,aparte))),lineas[0].hashAudio)
  })

  const huella=f=>{
    const destino=dir+'/'+f, carpeta=vigente(destino)
    const aprobado=readFileSync(destino+'/aprobado.json')
    const archivos=['firmas.bin','linea.json','mezcla.wav','salida.mp4']
    assert.deepEqual(readdirSync(carpeta).sort(),archivos)
    const hashes=Object.fromEntries(archivos.map(n=>[n,hash(readFileSync(carpeta+'/'+n))]))
    assert.deepEqual(JSON.parse(aprobado).sha256,hashes)
    assert.equal(informes.find(i=>i.salida===f).mp4,carpeta+'/salida.mp4')
    return [hash(aprobado),hashes,statSync(carpeta+'/salida.mp4').mtimeMs]
  }
  let rechazada
  for (const [nombre,sabotear,error,candidato] of [
    ['el render de la segunda se cae',async(l,d)=>{ writeFileSync(d+'/senal.f32','resto'); throw Error('se cayó') },/se cayó/,false],
    ['el candidato de la segunda no pasa la verificación',async(l,d)=>{
      await componer(l,d)
      await atrasar(d+'/salida.part.mp4',d+'/corrido.mp4',3200,576000)
      renameSync(d+'/corrido.mp4',d+'/salida.part.mp4')
    },/QA /,true]
  ]) await t.test('si '+nombre+', la primera y el máster anterior quedan',async()=>{
    const antes=EN_PRUEBA.map(huella)
    await assert.rejects(demo(dir,leer(),(l,d)=>l.formato==='vertical' ? sabotear(l,d) : componer(l,d)),error)
    assert.deepEqual(EN_PRUEBA.map(huella),antes)
    const raiz=dir+'/vertical/corridas/'
    if(rechazada) assert.equal(existsSync(rechazada),false)
    const carpetas=readdirSync(raiz).map(id=>raiz+id)
    assert.equal(carpetas.length,2)
    rechazada=carpetas.find(c=>c!==vigente(dir+'/vertical'))
    assert.equal(existsSync(rechazada+'/senal.f32'),false)
    assert.equal(existsSync(rechazada+'/salida.part.mp4'),candidato)
    assert.equal(existsSync(dir+'/horizontal/salida.part.mp4'),false)
    assert.equal(existsSync('build/render.lock'),false)
  })

  await t.test('un error de composición en la segunda impide tocar la primera',async()=>{
    const antes=EN_PRUEBA.map(huella), datos=leer()
    datos.escenas[0].texto='W'.repeat(9)
    await assert.rejects(demo(dir,datos),/vertical pregunta texto/)
    assert.deepEqual(EN_PRUEBA.map(huella),antes)
  })
})

// Ocho segundos sin ráfagas ni marcas: una voz de 2 s en una ventana de 3 s y
// una de 6 s recortada a 5 s.
function clip() {
  const datos=leer()
  const toma=(palabra,n,paso)=>Array.from({length:n},(_,i)=>
    ({palabra,inicio:i*paso+4800,fin:i*paso+28800}))
  datos.palabras={corta:toma('uno',2,57600),larga:toma('dos',6,48000)}
  datos.total=0
  const escena=(id,toma,ventana,extra)=>({id,anim:'tarjeta',toma,rotulo:id.toUpperCase(),
    texto:'Sin marcas',frase:datos.palabras[toma].map(p=>p.palabra).join(' '),ventana,...extra})
  datos.escenas=[escena('antes','corta',144000),escena('despues','larga',240000,{recortarVoz:true})]
  return datos
}

for (const formato of EN_PRUEBA) test(formato+': un clip de 8 s sin marcas',async t=>{
  const raiz=carpeta(t,'clip')
  const [informe]=await trabajo(raiz,solo(formato,clip()))
  const dir=copia(raiz+'/'+formato)
  console.log(informe)
  assert.equal(informe.cuadros,240)
  assert.deepEqual(informe.desvios,[])
  assert.deepEqual(JSON.parse(readFileSync(dir+'/linea.json')).marcas,[])
  await atrasar(dir+'/salida.mp4',dir+'/salida.part.mp4',3200,384000)
  await assert.rejects(publicar(dir),/QA AUDIO .*corrido 3\d{3} muestras/)
})

test('un fallo al reemplazar el segundo indicador restaura el primero',t=>{
  const lote=EN_PRUEBA.map(f=>{
    const destino=carpeta(t,f), temporal=destino+'/nuevo.tmp'
    writeFileSync(destino+'/aprobado.json','anterior')
    writeFileSync(temporal,'nuevo')
    return {destino,temporal}
  })
  assert.throws(()=>confirmar([lote[0],{...lote[1],temporal:lote[1].temporal+'.ausente'}]),{code:'ENOENT'})
  for(const {destino} of lote) assert.equal(readFileSync(destino+'/aprobado.json','utf8'),'anterior')
  writeFileSync(lote[0].temporal,'nuevo')
  confirmar(lote)
  for(const {destino} of lote) assert.equal(readFileSync(destino+'/aprobado.json','utf8'),'nuevo')
})
