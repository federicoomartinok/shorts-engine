import { spawn } from 'node:child_process'
import { setPriority } from 'node:os'


// Las etapas de análisis y mezcla escriben a archivo o al muxer null.
// Reservamos stdout para progreso y dejamos intactos los informes de stderr.
export function etapaAudio(etapa,args,opciones) {
  return proceso(etapa,['-nostats','-progress','pipe:1',...args],{...opciones,progreso:true})
}

export function proceso(etapa,args,{
  ffmpeg='ffmpeg', bin=ffmpeg, cuadros, bloque, cola=0, recibir, plazo=30000, signal, alAvanzar, progreso=false
}={}) {
  return new Promise((resolve,reject)=>{
    if (!Number.isInteger(plazo) || plazo<1 || plazo>2147483647) throw Error('ENTORNO plazo')
    if(recibir && (!Number.isSafeInteger(bloque) || bloque<1)) throw Error('ENTORNO bloque')
    signal?.throwIfAborted()
    const hijo=spawn(bin,args,{windowsHide:true})
    let ultimo=-1, diagnostico='', fallo, timer, terminado=!cuadros
    let codificados=0, tiempo=''
    const salida=[]
    function cancelar(motivo) {
      fallo ??= motivo
      if (hijo.pid && hijo.exitCode===null && !hijo.killed) hijo.kill('SIGKILL')
    }
    const abortar=()=>cancelar('cancelado')
    function avance() {
      clearTimeout(timer)
      timer=setTimeout(()=>cancelar('sin progreso'),plazo)
    }
    hijo.on('error',e=>cancelar(e.message))
    hijo.stdin.on('error',e=>cancelar(e.message))
    let pendiente='', micros=-1
    // Los cortes de stdout no respetan los límites de los cuadros.
    const buffer=recibir && Buffer.alloc(bloque)
    let usados=0
    hijo.stdout.on('data',b=>{
      if (recibir) {
        if (fallo) return
        avance()
        try {
          for(let i=0;i<b.length;) {
            const n=b.copy(buffer,usados,i)
            usados+=n
            i+=n
            if(usados===bloque) {
              recibir(buffer)
              usados=0
            }
          }
        } catch(e) { cancelar(e) }
        return
      }
      if (!progreso) { salida.push(b); avance(); return }
      const lineas=(pendiente+b).split(/\r?\n/)
      pendiente=lineas.pop()
      for(const linea of lineas) {
        const valor=Number(/^out_time_us=(\d+)$/.exec(linea)?.[1])
        if (valor>micros) { micros=valor; avance() }
      }
    })
    hijo.stderr.on('data',b=>{
      diagnostico=(diagnostico+b).slice(-12000)
      const frame=Number(b.toString().match(/frame=\s*(\d+)/)?.[1])
      const pts=b.toString().match(/time=(\d+:\d+:\d+\.\d+)/)?.[1]
      if (frame>codificados) { codificados=frame; avance() }
      if (pts>tiempo) { tiempo=pts; avance() }
    })
    let aviso
    hijo.once('close',async (codigo,senial)=>{
      await aviso
      clearTimeout(timer)
      signal?.removeEventListener('abort',abortar)
      if (fallo instanceof Error) return reject(fallo)
      if (!fallo && usados && usados===cola) {
        try { recibir(buffer.subarray(0,usados)) } catch(e) { return reject(e) }
      } else if (usados!==cola) fallo ??= "bloque incompleto"
      if (fallo || codigo!==0 || !terminado) {
        const error=Error(etapa+' PID '+hijo.pid+' último cuadro '+ultimo+' '+(fallo||senial||'salida '+codigo)+'\n'+diagnostico.trim().split('\n').slice(-20).join('\n'))
        error.pid=hijo.pid
        reject(error)
      } else resolve({datos:Buffer.concat(salida),log:diagnostico})
    })
    signal?.addEventListener('abort',abortar)
    avance()
    if (signal?.aborted) return abortar()
    if (hijo.pid) {
      try { setPriority(hijo.pid,10) } catch (e) { if(e.code!=='ERR_SYSTEM_ERROR') cancelar(e.message) }
    }
    if(hijo.pid && alAvanzar) {
      aviso=Promise.resolve().then(()=>alAvanzar({etapa,pid:hijo.pid}))
        .catch(e=>cancelar(e instanceof Error ? e : Error(String(e))))
    }
    function enviar() {
      try {
        while (!fallo && cuadros && ultimo+1<cuadros.total) {
          const buffer=cuadros.dibujar(ultimo+1)
          const libre=hijo.stdin.write(buffer)
          ultimo++
          avance()
          if (!libre) {
            hijo.stdin.once('drain',enviar)
            return
          }
        }
        terminado=true
        hijo.stdin.end()
        avance()
      } catch(e) { cancelar(e.message) }
    }
    enviar()
  })
}

export function exigirX264(datos) {
  if (!/\blibx264\b/.test(datos.toString())) throw Error('ENTORNO falta libx264')
}

export async function entorno(opciones={}) {
  const {datos}=await proceso('ENTORNO ffmpeg',['-hide_banner','-encoders'],opciones)
  exigirX264(datos)
  await proceso('ENTORNO ffprobe',['-version'],{...opciones,bin:opciones.ffprobe??'ffprobe'})
}
