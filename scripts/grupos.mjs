// Reparte los archivos de prueba entre las máquinas de CI y corre un grupo:
//   npm run grupo -- <parte> <total>
// Un archivo nuevo entra solo, con el peso común.
import { appendFileSync,globSync } from 'node:fs'
import { cpus } from 'node:os'
import { resolve } from 'node:path'
import { finished } from 'node:stream/promises'
import { run } from 'node:test'
import { spec } from 'node:test/reporters'
import { gzipSync } from 'node:zlib'
import lista from './lista.mjs'

// Render de lado a lado en los 4 núcleos de cada máquina. En una PC, npm test
// sigue de a una.
const A_LA_VEZ=4

// Miden plazos cortos: corren aparte, sin renders alrededor.
export const SOLAS=['tests/comando.test.mjs','tests/guardia.test.mjs','tests/interrumpir.test.mjs','tests/proceso.test.mjs']

// Segundos de los archivos lentos con las máquinas cargadas, promedio de Linux y
// Windows. Solo sirven para equilibrar.
const PESOS={
  'tests/candidato-vertical-lineas.test.mjs':93,
  'tests/candidato-horizontal-imagen.test.mjs':87,
  'tests/paquete.test.mjs':85,
  'tests/candidato-horizontal-lineas.test.mjs':83,
  'tests/candidato-vertical-color.test.mjs':81,
  'tests/salidas-indicador.test.mjs':75,
  'tests/candidato-horizontal-tonos.test.mjs':73,
  'tests/grabacion.test.mjs':69,
  'tests/texto.test.mjs':69,
  'tests/candidato-vertical-tonos.test.mjs':67,
  'tests/candidato-vertical-imagen.test.mjs':66,
  'tests/publicado-horizontal.test.mjs':65,
  'tests/candidato-horizontal-color.test.mjs':65,
  'tests/fps-clips.test.mjs':64,
  'tests/salidas.test.mjs':63,
  'tests/candidato-vertical-audio.test.mjs':60,
  'tests/fps.test.mjs':60,
  'tests/publicado-vertical.test.mjs':56,
  'tests/candidato-horizontal-corridas.test.mjs':55,
  'tests/master-horizontal.test.mjs':54,
  'tests/master-vertical.test.mjs':54,
  'tests/candidato-horizontal-audio.test.mjs':54,
  'tests/candidato-vertical-copias.test.mjs':51,
  'tests/candidato-vertical-corridas.test.mjs':46,
  'tests/fotos-grandes.test.mjs':46,
  'tests/salidas-huellas.test.mjs':46,
  'tests/candidato-horizontal-copias.test.mjs':44,
  'tests/registro.test.mjs':28,
  'tests/encuadre.test.mjs':27,
  'tests/linea.test.mjs':26,
  'tests/salidas-clips.test.mjs':26,
  'tests/material.test.mjs':26,
  'tests/volumen.test.mjs':19,
  'tests/frases.test.mjs':18,
  'tests/recorte.test.mjs':13,
  'tests/memoria.test.mjs':13,
  'tests/cuadros.test.mjs':10,
  'tests/oro.test.mjs':7
}
const COMUN=3
// La parte 1 corre además npm run demo. Los de plazos van juntos en la última.
const DEMO=80
const PLAZOS=140

export const descubrir=()=>globSync('**/*.test.{js,cjs,mjs}',{exclude:['node_modules/**','build/**']})
  .map(a=>a.replaceAll('\\','/')).sort()

export function repartir(archivos,total) {
  const costo=a=>PESOS[a]??COMUN
  const grupos=Array.from({length:total},()=>({archivos:[],costo:0}))
  grupos[0].costo=DEMO
  const solas=archivos.filter(a=>SOLAS.includes(a))
  grupos.at(-1).archivos.push(...solas)
  if(solas.length) grupos.at(-1).costo+=PLAZOS
  // De mayor a menor, cada uno al grupo menos cargado.
  for(const a of archivos.filter(a=>!SOLAS.includes(a)).sort((x,y)=>costo(y)-costo(x))) {
    const g=grupos.reduce((m,g)=>g.costo<m.costo ? g : m)
    g.archivos.push(a)
    g.costo+=costo(a)
  }
  return grupos.map(g=>g.archivos)
}

// La orden node --test ordena los archivos por nombre. run() respeta el orden:
// los lentos arrancan primero y no quedan solos al final.
export async function correr(archivos,juntas,salida=process.stdout) {
  const eventos=[]
  let bien=false
  const pruebas=run({files:archivos.map(a=>resolve(a)),concurrency:juntas})
  pruebas.on('data',e=>{
    eventos.push(e)
    // Sin archivo, es el resumen de toda la tanda.
    if(e.type==='test:summary' && !e.data.file) bien=e.data.success===true
  })
  const texto=pruebas.pipe(new spec())
  texto.pipe(salida,{end:false})
  await finished(texto)
  let json=''
  for await(const parte of lista(eventos)) json+=parte
  const resultados=JSON.parse(json)
  // Sin pruebas, node también informa éxito.
  return {bien:bien && resultados.length>0,pruebas:resultados}
}

if(import.meta.main) {
  const [parte,total]=process.argv.slice(2).map(Number)
  if(!(Number.isInteger(parte) && Number.isInteger(total) && parte>=1 && parte<=total)) throw Error('Uso: grupos.mjs <parte> <total>')
  const archivos=repartir(descubrir(),total)[parte-1]
  console.log(archivos.join('\n'))
  const tandas=[[archivos.filter(a=>!SOLAS.includes(a)),A_LA_VEZ],[archivos.filter(a=>SOLAS.includes(a)),2]]
    .filter(([a])=>a.length)
  const inicio=performance.now()
  const resultados=[]
  for(const t of tandas) resultados.push(await correr(...t))
  const pruebas=resultados.flatMap(r=>r.pruebas)
  const {GITHUB_OUTPUT,GITHUB_STEP_SUMMARY,RUNNER_OS}=process.env
  // Comprimida: una variable de entorno de Linux no puede pasar de 128 KiB.
  if(GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT,'g'+parte+'='+gzipSync(JSON.stringify({parte,total,pruebas})).toString('base64')+'\n')
  if(GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY,
    RUNNER_OS+' '+parte+'/'+total+' tardó '+Math.round((performance.now()-inicio)/1000)+' s en '+cpus()[0].model.trim()+'\n')
  if(resultados.some(r=>!r.bien)) process.exitCode=1
  else if(pruebas.filter(p=>p.resultado==='pass').length<=archivos.length) throw Error('Grupo sin suficientes pruebas')
}
