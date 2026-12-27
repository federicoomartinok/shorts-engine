import { falloHijo, aviso, error, comprobar, cancelado, inesperado } from './errores.mjs'
import { spawn } from 'node:child_process'
import { setPriority } from 'node:os'

const pasos={decodificación:'recording decoding','ENTORNO ffmpeg':'FFmpeg setup','ENTORNO ffprobe':'FFprobe setup',
  'medir mezcla':'mix loudness measurement',corrección:'loudness correction',
  medición:'audio analysis',normalización:'audio normalization',CODIFICADOR:'video encoding',
  sondeo:'file inspection',volumen:'loudness checks',mezcla:'audio checks',
  marcas:'sync checks',firmas:'image checks'}

// Las etapas de análisis y mezcla escriben a archivo o al muxer null.
// Reservamos stdout para progreso y dejamos intactos los informes de stderr.
export function etapaAudio(etapa,args,opciones) {
  return proceso(etapa,['-nostats','-progress','pipe:1',...args],{...opciones,progreso:true})
}

// FFmpeg deja quieto el tiempo de salida mientras el video alcanza al audio:
// medidos con FFmpeg 9.1 a 1080x1920, hasta 23 cuadros a 60 fps. Con el doble de
// margen, cada uno de esos cuadros recibidos renueva el plazo, así que solo
// tiene que superar lo que tarda un cuadro y no la tanda entera.
const QUIETOS=46

export function proceso(etapa,args,{
  ffmpeg='ffmpeg', bin=ffmpeg, cuadros, bloque, cola=0, recibir, plazo=30000, signal, alAvanzar, progreso=false
}={}) {
  return new Promise((resolve,reject)=>{
    if (!Number.isInteger(plazo) || plazo<1 || plazo>2147483647) throw error('PLAZO_INVALIDO',{ms:plazo},'ENTORNO plazo')
    if(recibir && (!Number.isSafeInteger(bloque) || bloque<1)) throw error('BLOQUE_INVALIDO',{},'ENTORNO bloque')
    comprobar(signal)
    const datos={programa:bin,paso:pasos[etapa]??etapa,ms:plazo,etapa}
    let hijo
    try { hijo=spawn(bin,args,{windowsHide:true}) }
    catch(e) { throw falloHijo(e,datos,undefined,-1,'') }
    let ultimo=-1, diagnostico='', fallo, timer, terminado=!cuadros
    // Al llenar las colas, cada escritura cuenta hasta el primer cuadro informado.
    // Desde entonces los cuadros intermedios pueden avanzar con la salida
    // trabada: renuevan el plazo el tiempo de salida, el ultimo cuadro y hasta
    // QUIETOS cuadros enviados desde el último avance.
    const codificando=etapa==='CODIFICADOR'
    let codificados=0, tiempo='', quietos=0, preparando=false
    const salida=[]
    function cancelar(motivo) {
      if(fallo?.corte && (motivo==='cancelado' || motivo==='sin progreso')) fallo=motivo
      fallo ??= motivo
      if (hijo.pid && hijo.exitCode===null && !hijo.killed) hijo.kill('SIGKILL')
    }
    const abortar=()=>cancelar('cancelado')
    function avance() {
      clearTimeout(timer)
      const vencer=()=>cancelar('sin progreso')
      // While a frame is being prepared this child is only waiting. One more
      // timeout lets a stuck clip report first, with its own error.
      timer=setTimeout(()=>{ if(preparando) timer=setTimeout(vencer,plazo); else vencer() },plazo)
    }
    const fallar=cause=>cancelar({cause})
    hijo.on('error',e=>e.code==='ENOENT'?cancelar(e.message):fallar(e))
    const falloEntrada=e=>['EPIPE','ECONNRESET','EOF','ERR_STREAM_DESTROYED'].includes(e?.code)
      ? cancelar({corte:e.message}) : fallar(e)
    hijo.stdin.on('error',falloEntrada)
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
      if (!progreso) { salida.push(b); if(!codificando) avance(); return }
      const lineas=(pendiente+b).split(/\r?\n/)
      pendiente=lineas.pop()
      for(const linea of lineas) {
        const valor=Number(/^out_time_us=(\d+)$/.exec(linea)?.[1])
        if (valor>micros) { micros=valor; avance() }
      }
    })
    hijo.stderr.on('data',b=>{
      diagnostico=(diagnostico+b).slice(-12000)
      if (progreso) return
      const frame=Number(b.toString().match(/frame=\s*(\d+)/)?.[1])
      const pts=b.toString().match(/time=(\d+:\d+:\d+\.\d+)/)?.[1]
      if (frame>codificados) {
        if (!codificando || !codificados || frame===cuadros?.total) avance()
        codificados=frame
      }
      if (pts>tiempo) { tiempo=pts; quietos=0; avance() }
    })
    let aviso, falloAviso
    hijo.once('close',async (codigo,senial)=>{
      clearTimeout(timer)
      await aviso
      signal?.removeEventListener('abort',abortar)
      if (falloAviso) return reject(falloAviso)
      if (fallo instanceof Error) return reject(fallo)
      // cola null: el largo no se sabe de antemano.
      if (!fallo && usados && (usados===cola || cola===null)) {
        try { recibir(buffer.subarray(0,usados)) } catch(e) { return reject(e) }
      } else if (usados!==cola && cola!==null) fallo ??= "bloque incompleto"
      if (fallo || codigo!==0 || !terminado) {
        const detalle=diagnostico.trim().split('\n').slice(-20).join('\n')
        if(fallo && typeof fallo==='object' && 'cause' in fallo)
          return reject(falloHijo(fallo.cause,datos,hijo.pid,ultimo,detalle))
        const motivo=fallo?.corte??(fallo||senial||'salida '+codigo)
        const mensaje=etapa+' PID '+hijo.pid+' último cuadro '+ultimo+' '+motivo+'\n'+detalle
        const tipo=!hijo.pid?'PROGRAMA_AUSENTE':fallo==='sin progreso'?'PLAZO_VENCIDO':'PROCESO_FALLIDO'
        const e=fallo==='cancelado'?cancelado(signal,mensaje):error(tipo,datos,mensaje)
        reject(Object.assign(e,{pid:hijo.pid,detalle}))
      } else resolve({datos:Buffer.concat(salida),log:diagnostico})
    })
    signal?.addEventListener('abort',abortar)
    avance()
    if (signal?.aborted) return abortar()
    if (hijo.pid) {
      try { setPriority(hijo.pid,10) } catch (e) { if(e.code!=='ERR_SYSTEM_ERROR') fallar(e) }
    }
    if(hijo.pid && alAvanzar) {
      aviso=Promise.resolve().then(()=>alAvanzar({etapa,pid:hijo.pid}))
        .catch(e=>{
          falloAviso=e instanceof Error ? e : inesperado(e)
          cancelar(falloAviso)
        })
    }
    async function enviar() {
      try {
        while (!fallo && cuadros && ultimo+1<cuadros.total) {
          if (cuadros.preparar) {
            preparando=true
            try { await cuadros.preparar(ultimo+1) } finally { preparando=false }
            if (fallo || hijo.exitCode!==null || hijo.signalCode!==null) return
          }
          const buffer=cuadros.dibujar(ultimo+1)
          let libre
          try { libre=hijo.stdin.write(buffer) } catch(e) { return falloEntrada(e) }
          ultimo++
          if (!progreso && (!codificando || !codificados || ++quietos<=QUIETOS)) avance()
          if (!libre) {
            hijo.stdin.once('drain',enviar)
            return
          }
        }
        terminado=true
        try { hijo.stdin.end() } catch(e) { return falloEntrada(e) }
        avance()
      } catch(e) { fallar(e) }
    }
    enviar()
  })
}

export function exigirX264(datos) {
  if (!/\blibx264\b/.test(datos.toString())) throw error('ENCODER_AUSENTE',{},'ENTORNO falta libx264')
}

async function avisarVersion(programa,texto,alAvisar) {
  const version=/^\w+ version (\S+)/m.exec(texto)?.[1]??'unknown'
  if(!/^n?9\.1(?:[-.].*)?$/.test(version))
    await alAvisar?.(aviso('VERSION_NO_PROBADA',{programa,version}))
}

// El modo ABR del AAC existe desde FFmpeg 9.1. Se le pregunta al binario
// elegido, sin guiarse por su número de versión. Sin ese modo queda el
// codificador normal de esa versión.
export async function modoAAC(opciones={}) {
  const {datos}=await proceso('ENTORNO ffmpeg',['-hide_banner','-h','encoder=aac'],{...opciones,alAvanzar:undefined})
  return /\baac_rc\b/.test(datos.toString()) ? ['-aac_rc','abr'] : []
}

export async function entorno(opciones={}) {
  const {datos,log}=await proceso('ENTORNO ffmpeg',['-encoders'],opciones)
  await avisarVersion('ffmpeg',log,opciones.alAvisar)
  comprobar(opciones.signal)
  exigirX264(datos)
  const probe=await proceso('ENTORNO ffprobe',['-version'],{...opciones,bin:opciones.ffprobe??'ffprobe'})
  await avisarVersion('ffprobe',probe.datos,opciones.alAvisar)
  comprobar(opciones.signal)
}
