// Reparte los archivos de prueba entre las máquinas de CI y corre un grupo:
//   npm run grupo -- <parte> <total>
// Un archivo nuevo entra solo, con el peso común.
import { spawnSync } from 'node:child_process'
import { appendFileSync,existsSync,globSync,readFileSync,rmSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

// Render de lado a lado en los 4 núcleos de cada máquina. En una PC, npm test
// sigue de a una.
const A_LA_VEZ=4

// Miden plazos cortos: corren de a uno, con la máquina libre.
export const SOLAS=['tests/comando.test.mjs','tests/guardia.test.mjs','tests/interrumpir.test.mjs','tests/proceso.test.mjs']

// Segundos en Windows de los archivos lentos. Solo sirven para equilibrar.
const PESOS={
  'tests/salidas-indicador.test.mjs':68,
  'tests/master-horizontal.test.mjs':66,
  'tests/salidas-huellas.test.mjs':66,
  'tests/master-vertical.test.mjs':61,
  'tests/candidato-vertical-color.test.mjs':57,
  'tests/candidato-vertical-audio.test.mjs':56,
  'tests/candidato-vertical-tonos.test.mjs':55,
  'tests/salidas.test.mjs':55,
  'tests/fps.test.mjs':52,
  'tests/candidato-vertical-imagen.test.mjs':51,
  'tests/candidato-vertical-corridas.test.mjs':51,
  'tests/candidato-vertical-lineas.test.mjs':50,
  'tests/publicado-vertical.test.mjs':48,
  'tests/texto.test.mjs':48,
  'tests/candidato-horizontal-color.test.mjs':46,
  'tests/paquete.test.mjs':42,
  'tests/candidato-horizontal-tonos.test.mjs':41,
  'tests/candidato-horizontal-lineas.test.mjs':39,
  'tests/candidato-horizontal-audio.test.mjs':39,
  'tests/candidato-horizontal-imagen.test.mjs':38,
  'tests/candidato-horizontal-corridas.test.mjs':37,
  'tests/proceso.test.mjs':36,
  'tests/publicado-horizontal.test.mjs':31,
  'tests/grabacion.test.mjs':28,
  'tests/frases.test.mjs':27,
  'tests/comando.test.mjs':24,
  'tests/fotos-grandes.test.mjs':17,
  'tests/registro.test.mjs':12,
  'tests/volumen.test.mjs':12,
  'tests/material.test.mjs':10,
  'tests/linea.test.mjs':9
}
const COMUN=5
// La parte 1 corre además npm run demo.
const DEMO=50

export const descubrir=()=>globSync('**/*.test.{js,cjs,mjs}',{exclude:['node_modules/**','build/**']})
  .map(a=>a.replaceAll('\\','/')).sort()

export function repartir(archivos,total) {
  const costo=a=>(PESOS[a]??COMUN)*(SOLAS.includes(a) ? 2 : 1)
  const grupos=Array.from({length:total},(_,i)=>({archivos:[],costo:i ? 0 : DEMO}))
  // De mayor a menor, cada uno al grupo menos cargado.
  for(const a of archivos.toSorted((x,y)=>costo(y)-costo(x))) {
    const g=grupos.reduce((m,g)=>g.costo<m.costo ? g : m)
    g.archivos.push(a)
    g.costo+=costo(a)
  }
  return grupos.map(g=>g.archivos)
}

function correr(archivos,juntas) {
  const lista='lista.json'
  rmSync(lista,{force:true})
  const {status}=spawnSync(process.execPath,['--test','--test-concurrency='+juntas,
    '--test-reporter=spec','--test-reporter-destination=stdout',
    '--test-reporter=./scripts/lista.mjs','--test-reporter-destination='+lista,...archivos],{stdio:'inherit'})
  return {bien:status===0,pruebas:existsSync(lista) ? JSON.parse(readFileSync(lista,'utf8')||'[]') : []}
}

if(import.meta.main) {
  const [parte,total]=process.argv.slice(2).map(Number)
  if(!(Number.isInteger(parte) && Number.isInteger(total) && parte>=1 && parte<=total)) throw Error('Uso: grupos.mjs <parte> <total>')
  const archivos=repartir(descubrir(),total)[parte-1]
  console.log(archivos.join('\n'))
  const tandas=[[archivos.filter(a=>!SOLAS.includes(a)),A_LA_VEZ],[archivos.filter(a=>SOLAS.includes(a)),1]]
    .filter(([a])=>a.length)
  const inicio=performance.now()
  const resultados=tandas.map(t=>correr(...t))
  const pruebas=resultados.flatMap(r=>r.pruebas)
  const {GITHUB_OUTPUT,GITHUB_STEP_SUMMARY,RUNNER_OS}=process.env
  // Comprimida: una variable de entorno de Linux no puede pasar de 128 KiB.
  if(GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT,'g'+parte+'='+gzipSync(JSON.stringify({parte,total,pruebas})).toString('base64')+'\n')
  if(GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY,
    RUNNER_OS+' '+parte+'/'+total+' tardó '+Math.round((performance.now()-inicio)/1000)+' s\n')
  if(resultados.some(r=>!r.bien)) process.exitCode=1
  else if(pruebas.filter(p=>p.resultado==='pass').length<=archivos.length) throw Error('Grupo sin suficientes pruebas')
}
