// Precarga de cada archivo de prueba en las máquinas Linux de CI (la pone
// scripts/grupos.mjs con NODE_OPTIONS). Al salir anota los segundos de CPU que
// usaron el proceso y los hijos que esperó, FFmpeg incluido: es lo que pesa el
// archivo al repartir, y no cambia según con qué otros archivos le tocó correr.
import { appendFileSync,readFileSync } from 'node:fs'

const registro=process.env.CPU_REGISTRO
if(registro && process.platform==='linux') process.on('exit',()=>{
  try {
    // proc(5): después del nombre entre paréntesis, utime, stime, cutime y
    // cstime son los campos 14 a 17, en centésimas de segundo.
    const campos=readFileSync('/proc/self/stat','utf8').split(') ').at(-1).split(' ')
    const segundos=[11,12,13,14].reduce((s,i)=>s+Number(campos[i]),0)/100
    appendFileSync(registro,JSON.stringify([process.argv[1],segundos])+'\n')
  } catch {}
})
