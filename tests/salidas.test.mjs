import test from 'node:test'
import assert from 'node:assert/strict'
import fs,{ appendFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,statSync,readdirSync,writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import procesos from 'node:child_process'
import { setPriority } from 'node:os'
import { hash } from '../scripts/reglas.mjs'
import { leer } from '../src/leer.mjs'
import { compilar } from '../src/compilar.mjs'
import { trabajo } from '../src/trabajo.mjs'
import { componer } from '../src/componer.mjs'
import { mezclar } from '../src/audio.mjs'
import { proceso } from '../src/proceso.mjs'
import { publicar } from '../src/verificar.mjs'
import { EN_PRUEBA, salidaDe, solo, dosTomas, demo, MARCAS_DEMO, copia, vigente } from './comun.mjs'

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

// Las salidas cortas usan cajas de tamaño de 32 bits.
function caja(datos,tipo) {
  for(let i=0;i+8<=datos.length;) {
    const n=datos.readUInt32BE(i)
    assert.ok(n>=8 && i+n<=datos.length)
    if(datos.toString('ascii',i+4,i+8)===tipo) return datos.subarray(i+8,i+n)
    i+=n
  }
  assert.fail('Falta '+tipo)
}

test('las dos salidas de un mismo guion',async t=>{
  const dir=carpeta(t,'salidas')
  // FFmpeg 9.1 puede elegir 48000 por defecto. Observar también la orden real.
  const ordenes=[]
  let consultas=0
  const spawn=procesos.spawn
  const espia=t.mock.method(procesos,'spawn',(bin,args,opciones)=>{
    if(args.at(-1).endsWith('/salida.part.mp4') && args.includes('rawvideo'))
      ordenes.push([...args])
    if(args.includes('encoder=aac')) consultas++
    return spawn(bin,args,opciones)
  })
  syncBuiltinESMExports()
  let informes
  try { informes=await demo(dir) }
  finally {
    espia.mock.restore()
    syncBuiltinESMExports()
  }
  await t.test('una sola consulta al codificador para las dos salidas',()=>assert.equal(consultas,1))
  await t.test('el codificador recibe la escala explícita en ambas salidas',()=>{
    assert.equal(ordenes.length,2)
    function comprobar(args) {
      const i=args.lastIndexOf('-movie_timescale')
      assert.ok(i>=0,'Falta -movie_timescale')
      assert.equal(args[i+1],'48000')
    }
    for(const args of ordenes) {
      comprobar(args)
      const i=args.lastIndexOf('-movie_timescale')
      assert.throws(()=>comprobar(args.toSpliced(i,2)),/Falta -movie_timescale/)
    }
  })
  await t.test('escala de película en los MP4 publicados',()=>{
    for(const {mp4} of informes) {
      const mvhd=caja(caja(readFileSync(mp4),'moov'),'mvhd')
      assert.ok([0,1].includes(mvhd[0]))
      const offset=mvhd[0]===1 ? 20 : 12
      const comprobar=()=>assert.equal(mvhd.readUInt32BE(offset),48000)
      comprobar()
      mvhd.writeUInt32BE(1000,offset)
      assert.throws(comprobar,assert.AssertionError)
    }
  })
  assert.deepEqual(informes.map(i=>i.salida),['horizontal','vertical'])
  const lineas=EN_PRUEBA.map(f=>JSON.parse(readFileSync(vigente(dir+'/'+f)+'/linea.json')))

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
    const otra=await compilar(movido,{salida:salidaDe('vertical',movido),marcas:MARCAS_DEMO})
    assert.throws(()=>assert.deepEqual(tiempos(otra),tiempos(lineas[0])))
    const aparte=carpeta(t,'mezcla')
    assert.notEqual(hash(readFileSync(await mezclar(otra,aparte))),lineas[0].hashAudio)
  })

  const huella=f=>{
    const destino=dir+'/'+f, carpeta=vigente(destino)
    const aprobado=JSON.parse(readFileSync(dir+'/aprobado.json')).salidas.find(s=>s.id===f)
    const archivos=['firmas.bin','linea.json','mezcla.wav','salida.mp4']
    assert.deepEqual(readdirSync(carpeta).sort(),archivos)
    const hashes=Object.fromEntries(archivos.map(n=>[n,hash(readFileSync(carpeta+'/'+n))]))
    assert.deepEqual(aprobado.sha256,hashes)
    assert.equal(informes.find(i=>i.salida===f).mp4,carpeta+'/salida.mp4')
    return [hash(readFileSync(dir+'/aprobado.json')),hashes,statSync(carpeta+'/salida.mp4').mtimeMs]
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
    datos.escenas[0].parametros.texto='W'.repeat(9)
    await assert.rejects(demo(dir,datos),/vertical pregunta texto/)
    assert.deepEqual(EN_PRUEBA.map(huella),antes)
  })

  // Un solo indicador para todas las salidas del destino.
  const indicador=dir+'/aprobado.json'
  // Los bytes del indicador y los de cada archivo de las corridas que nombra.
  const aprobadas=(destino=dir)=>{
    const bytes=readFileSync(destino+'/aprobado.json')
    return [hash(bytes),...JSON.parse(bytes).salidas.map(({id,corrida})=>{
      const c=destino+'/'+id+'/corridas/'+corrida
      return readdirSync(c).sort().map(n=>n+' '+hash(readFileSync(c+'/'+n)))
    })]
  }
  const falla=async()=>{ throw Error('se cayó') }

  await t.test('un solo indicador nombra cada salida con sus cuatro huellas',()=>{
    const {salidas}=JSON.parse(readFileSync(indicador))
    assert.deepEqual(salidas.map(s=>s.id),EN_PRUEBA)
    for(const {id,corrida,sha256} of salidas) {
      const c=dir+'/'+id+'/corridas/'+corrida
      assert.deepEqual(sha256,Object.fromEntries(['firmas.bin','linea.json','mezcla.wav','salida.mp4']
        .map(n=>[n,hash(readFileSync(c+'/'+n))])))
      assert.equal(existsSync(dir+'/'+id+'/aprobado.json'),false)
    }
  })

  await t.test('si falla la última salida, el indicador y las corridas quedan byte a byte',async()=>{
    const antes=aprobadas()
    await assert.rejects(demo(dir,leer(),(l,d)=>l.formato===EN_PRUEBA.at(-1) ? falla() : componer(l,d)),/se cayó/)
    assert.deepEqual(aprobadas(),antes)
  })

  await t.test('si falla el cambio del indicador, todo lo anterior queda byte a byte',async t=>{
    const antes=aprobadas()
    const real=fs.renameSync
    let intentos=0
    const espia=t.mock.method(fs,'renameSync',(origen,destino)=>{
      if(!String(destino).endsWith('aprobado.json')) return real(origen,destino)
      intentos++
      throw Object.assign(Error('disco lleno'),{code:'ENOSPC'})
    })
    syncBuiltinESMExports()
    try { await assert.rejects(demo(dir),{code:'ENOSPC'}) }
    finally {
      espia.mock.restore()
      syncBuiltinESMExports()
    }
    // Un solo cambio para todo el lote: no hay nada que restaurar.
    assert.equal(intentos,1)
    assert.deepEqual(aprobadas(),antes)
    assert.deepEqual(readdirSync(dir).sort(),['aprobado.json',...EN_PRUEBA].sort())
  })

  await t.test('un indicador ilegible no borra ninguna corrida',async()=>{
    const corridas=()=>EN_PRUEBA.flatMap(f=>readdirSync(dir+'/'+f+'/corridas').map(id=>dir+'/'+f+'/corridas/'+id))
    const fallar=async()=>{
      for(const f of EN_PRUEBA) await assert.rejects(demo(dir,solo(f),falla),/se cayó/)
    }
    const valido=readFileSync(indicador)
    try {
      for(const ilegible of ['{"salidas":[','{}','{"salidas":[{"id":"horizontal"}]}',null]) {
        if(ilegible===null) rmSync(indicador)
        else writeFileSync(indicador,ilegible)
        const antes=corridas()
        await fallar()
        for(const c of antes) assert.ok(existsSync(c),ilegible+' borró '+c)
      }
    } finally { writeFileSync(indicador,valido) }
    // Control: con el indicador legible, lo que no nombra sí se borra. Quedan la
    // aprobada y la rechazada de esta corrida.
    assert.ok(corridas().length>2*EN_PRUEBA.length)
    const antes=aprobadas()
    await fallar()
    assert.equal(corridas().length,2*EN_PRUEBA.length)
    assert.deepEqual(aprobadas(),antes)
  })

  await t.test('un indicador que no nombra una corrida real de la salida no borra ninguna suya',async()=>{
    const corridas=f=>readdirSync(dir+'/'+f+'/corridas').map(id=>dir+'/'+f+'/corridas/'+id)
    const valido=readFileSync(indicador), {salidas}=JSON.parse(valido)
    const nombrar=corrida=>()=>EN_PRUEBA.map(id=>({id,corrida}))
    const borradas=[]
    try {
      for(const [caso,malo] of [
        ['sin salidas',()=>[]],
        ['corrida vacía',nombrar('')],
        ['carpeta que no existe',nombrar('no-existe')],
        ['solo la otra salida',f=>salidas.filter(s=>s.id!==f)]
      ]) for(const f of EN_PRUEBA) {
        writeFileSync(indicador,JSON.stringify({salidas:malo(f)}))
        const antes=corridas(f)
        await assert.rejects(demo(dir,solo(f),falla),/se cayó/)
        for(const c of antes) if(!existsSync(c)) borradas.push(caso+': '+c)
      }
    } finally { writeFileSync(indicador,valido) }
    assert.deepEqual(borradas,[])
    // Control: con el indicador bueno, lo que no nombra sí se borra.
    for(const f of EN_PRUEBA) {
      await assert.rejects(demo(dir,solo(f),falla),/se cayó/)
      assert.equal(corridas(f).length,2)
    }
  })

  await t.test('si un archivo ya verificado cambia antes del indicador, no se publica',async()=>{
    // Arma su propio estado aprobado para no depender de las pruebas anteriores.
    const dir=carpeta(t,'huellas')
    await demo(dir)
    const antes=aprobadas(dir)
    let primera
    await assert.rejects(demo(dir,leer(),async(l,d)=>{
      if(l.formato===EN_PRUEBA[0]) primera=d
      else appendFileSync(primera+'/salida.mp4','x')
      await componer(l,d)
    }),/horizontal salida\.mp4/)
    assert.deepEqual(aprobadas(dir),antes)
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
  const escena=(id,toma,ventana,extra)=>({id,anim:'tarjeta',
    parametros:{rotulo:id.toUpperCase(),texto:'Sin marcas'},voz:[{toma,frase:datos.palabras[toma].map(p=>p.palabra).join(' ')}],ventana,...extra})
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

for (const formato of EN_PRUEBA) test(formato+': dos tomas y una escena muda',async t=>{
  const [informe]=await trabajo(carpeta(t,'tomas'),solo(formato,dosTomas()))
  assert.equal(informe.cuadros,70)
  assert.deepEqual(informe.desvios,[])
})
