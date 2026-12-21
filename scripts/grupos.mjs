// Reparte los archivos de prueba entre las máquinas de CI y corre un grupo:
//   npm run grupo -- <parte> <total>
// Un archivo nuevo entra solo, con el peso común. Para rehacer los tiempos
// desde una corrida completa:
//   gh run view <corrida> --log | npm run grupo -- tiempos
import { appendFileSync,existsSync,globSync,readFileSync,writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { relative,resolve } from 'node:path'
import { finished } from 'node:stream/promises'
import { run } from 'node:test'
import { spec } from 'node:test/reporters'
import { gzipSync } from 'node:zlib'
import lista from './lista.mjs'

// Render de lado a lado en los 4 núcleos de cada máquina. En una PC, npm test
// sigue de a una.
const A_LA_VEZ=4
// Medido en CI: con 4 archivos a la vez, una máquina tarda la suma de sus
// archivos dividida por 3,65 (entre 3,6 y 3,9 en las 11 máquinas de una corrida),
// y nunca termina antes que su archivo más largo.
const AVANCE=3.65

// Miden plazos cortos: corren aparte, sin renders alrededor.
export const SOLAS=['tests/comando.test.mjs','tests/guardia.test.mjs','tests/interrumpir.test.mjs','tests/mezcla.test.mjs',
  'tests/proceso.test.mjs']

// Lo que pesa cada archivo en CI, [Linux, Windows]: segundos de CPU en Linux y
// de reloj en Windows. Solo sirven para equilibrar.
const RUTA=new URL('tiempos.json',import.meta.url)
export const TIEMPOS=JSON.parse(readFileSync(RUTA,'utf8'))
const SISTEMAS=['Linux','Windows']
const COLUMNA=process.platform==='win32' ? 1 : 0
export const COMUN=3
// La parte 1 corre además npm run demo.
const DEMO=17
// Hasta cuántos segundos se resignan para dejar juntos los archivos que
// comparten máster (tests/comun.mjs): juntos lo renderizan una sola vez.
const HOLGURA=10
const familia=a=>/^tests\/candidato-([a-z]+)-/.exec(a)?.[1]

export const descubrir=()=>globSync('**/*.test.{js,cjs,mjs}',{exclude:['node_modules/**','build/**']})
  .map(a=>a.replaceAll('\\','/')).sort()

// Cuánto tarda una máquina con estos archivos: los renders primero, los de
// plazos después, de a dos.
export function estimar(archivos,columna=COLUMNA,demo=false) {
  const t=a=>(TIEMPOS[a]??[COMUN,COMUN])[columna]
  // El piso es el archivo más largo. En Linux el peso es CPU, y un archivo solo
  // usa algo más de un núcleo: su reloj es menor.
  const piso=columna===0 ? 0.85 : 1
  const tanda=(lista,avance)=>lista.length ? Math.max(lista.reduce((s,a)=>s+t(a),0)/avance,...lista.map(a=>t(a)*(avance===2 ? 1 : piso))) : 0
  return tanda(archivos.filter(a=>!SOLAS.includes(a)),AVANCE)+tanda(archivos.filter(a=>SOLAS.includes(a)),2)+(demo ? DEMO : 0)
}

export function repartir(archivos,total,columna=COLUMNA) {
  const t=a=>(TIEMPOS[a]??[COMUN,COMUN])[columna]
  const grupos=Array.from({length:total},()=>[])
  const costo=i=>estimar(grupos[i],columna,i===0)
  // Los de plazos van juntos en la última.
  grupos.at(-1).push(...archivos.filter(a=>SOLAS.includes(a)))
  // De mayor a menor, cada uno a la máquina que termina antes con él. Entre las
  // que quedan a menos de HOLGURA de esa, la que ya tiene más de su familia.
  for(const a of archivos.filter(a=>!SOLAS.includes(a)).sort((x,y)=>t(y)-t(x) || x.localeCompare(y))) {
    const con=grupos.map((g,i)=>{
      g.push(a)
      const c=costo(i)
      g.pop()
      return c
    })
    const menor=Math.min(...con)
    const juntos=i=>familia(a) ? grupos[i].filter(b=>familia(b)===familia(a)).length : 0
    let mejor=con.indexOf(menor)
    for(let i=0;i<total;i++) if(con[i]<=menor+HOLGURA && juntos(i)>juntos(mejor)) mejor=i
    grupos[mejor].push(a)
  }
  // Mientras mejore, un archivo de la máquina más lenta pasa a otra.
  for(let vuelta=0;vuelta<100;vuelta++) {
    const costos=grupos.map((_,i)=>costo(i))
    const peor=costos.indexOf(Math.max(...costos))
    let cambio
    for(const a of grupos[peor].filter(a=>!SOLAS.includes(a))) for(let i=0;i<total;i++) {
      if(i===peor) continue
      const origen=grupos[peor]
      grupos[peor]=origen.filter(b=>b!==a)
      grupos[i].push(a)
      const maximo=Math.max(costo(peor),costo(i))
      grupos[i].pop()
      grupos[peor]=origen
      if(maximo<(cambio?.maximo??costos[peor])-0.5) cambio={a,i,maximo}
    }
    if(!cambio) break
    grupos[peor]=grupos[peor].filter(b=>b!==cambio.a)
    grupos[cambio.i].push(cambio.a)
  }
  // Los largos arrancan primero: ninguno queda solo al final.
  return grupos.map(g=>g.sort((x,y)=>t(y)-t(x) || x.localeCompare(y)))
}

// Las líneas "TIEMPO <sistema> <archivo> <segundos>" que deja cada máquina.
export function tiempos(registro,antes=TIEMPOS) {
  const nuevos=structuredClone(antes)
  // Una misma carga tarda hasta un 30 % distinto según la máquina que toque: cada
  // medida nueva se promedia con lo que había, para no perseguir ese ruido.
  for(const [,sistema,archivo,segundos] of registro.matchAll(/\bTIEMPO (Linux|Windows) (\S+) (\d+)\s*$/gm)) {
    const i=SISTEMAS.indexOf(sistema)
    nuevos[archivo]??=[]
    nuevos[archivo][i]=Math.max(1,Math.round(antes[archivo] ? (antes[archivo][i]+Number(segundos))/2 : +segundos))
    nuevos[archivo][1-i]??=COMUN
  }
  return nuevos
}

// La orden node --test ordena los archivos por nombre. run() respeta el orden:
// los lentos arrancan primero y no quedan solos al final.
export async function correr(archivos,juntas,salida=process.stdout) {
  const eventos=[], segundos=[]
  let bien=false
  const pruebas=run({files:archivos.map(a=>resolve(a)),concurrency:juntas})
  pruebas.on('data',e=>{
    eventos.push(e)
    // Sin archivo, es el resumen de toda la tanda.
    if(e.type==='test:summary' && !e.data.file) bien=e.data.success===true
    // Con archivo, lo que tardó ese archivo entero.
    if(e.type==='test:summary' && e.data.file) segundos.push([relative(process.cwd(),e.data.file).replaceAll('\\','/'),Math.round(e.data.duration_ms/1000)])
  })
  const texto=pruebas.pipe(new spec())
  texto.pipe(salida,{end:false})
  await finished(texto)
  let json=''
  for await(const parte of lista(eventos)) json+=parte
  const resultados=JSON.parse(json)
  // Sin pruebas, node también informa éxito.
  return {bien:bien && resultados.length>0,pruebas:resultados,segundos}
}

if(import.meta.main && process.argv[2]==='tiempos') {
  const nuevos=tiempos(readFileSync(0,'utf8'))
  const vivos=Object.keys(nuevos).filter(a=>existsSync(a)).sort()
  writeFileSync(RUTA,'{\n'+vivos.map(a=>'  '+JSON.stringify(a)+': ['+nuevos[a].join(', ')+']').join(',\n')+'\n}\n')
  console.log(vivos.length+' archivos con tiempo')
} else if(import.meta.main) {
  const [parte,total]=process.argv.slice(2).map(Number)
  if(!(Number.isInteger(parte) && Number.isInteger(total) && parte>=1 && parte<=total)) throw Error('Uso: grupos.mjs <parte> <total>')
  const archivos=repartir(descubrir(),total)[parte-1]
  console.log(archivos.join('\n'))
  const tandas=[[archivos.filter(a=>!SOLAS.includes(a)),A_LA_VEZ],[archivos.filter(a=>SOLAS.includes(a)),2]]
    .filter(([a])=>a.length)
  // En Linux cada archivo anota su CPU al salir (scripts/cpu.mjs).
  const cpu=resolve(process.env.RUNNER_TEMP??'build','cpu.jsonl')
  if(process.platform==='linux') {
    process.env.CPU_REGISTRO=cpu
    process.env.NODE_OPTIONS=((process.env.NODE_OPTIONS??'')+' --import='+new URL('cpu.mjs',import.meta.url)).trim()
  }
  const inicio=performance.now()
  const resultados=[]
  for(const t of tandas) resultados.push(await correr(...t))
  const pruebas=resultados.flatMap(r=>r.pruebas)
  const {GITHUB_OUTPUT,GITHUB_STEP_SUMMARY,RUNNER_OS}=process.env
  // Lo que pesó cada archivo en esta máquina, para rehacer scripts/tiempos.json.
  // En Linux son segundos de CPU (scripts/cpu.mjs), que no dependen de con qué
  // otros archivos le tocó correr. Los de plazos casi no usan CPU: de ellos vale
  // el reloj, igual que de todos en Windows, donde no hay cómo medir la CPU.
  const usados=new Map(existsSync(cpu) ? readFileSync(cpu,'utf8').trim().split('\n').map(l=>JSON.parse(l))
    .map(([ruta,s])=>[relative(process.cwd(),ruta??'').replaceAll('\\','/'),Math.round(s)]) : [])
  for(const [a,reloj] of resultados.flatMap(r=>r.segundos).sort())
    console.log('TIEMPO '+SISTEMAS[COLUMNA]+' '+a+' '+(SOLAS.includes(a) ? reloj : usados.get(a)??reloj))
  // Comprimida: una variable de entorno de Linux no puede pasar de 128 KiB.
  if(GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT,'g'+parte+'='+gzipSync(JSON.stringify({parte,total,pruebas})).toString('base64')+'\n')
  if(GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY,
    RUNNER_OS+' '+parte+'/'+total+' tardó '+Math.round((performance.now()-inicio)/1000)+' s en '+cpus()[0].model.trim()+'\n')
  if(resultados.some(r=>!r.bien)) process.exitCode=1
  else if(pruebas.filter(p=>p.resultado==='pass').length<=archivos.length) throw Error('Grupo sin suficientes pruebas')
}
