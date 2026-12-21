// Medición descartable: no se integra. Tabla de ajustes de x264 para movimiento lento.
import test from 'node:test'
import { mkdirSync,mkdtempSync,readFileSync,rmSync,statSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { deflateSync } from 'node:zlib'
import { once } from 'node:events'
import { setPriority } from 'node:os'
import { createCanvas } from '@napi-rs/canvas'
import { vistas } from '../src/verificar.mjs'
import { diferencias,firmar,parecido,vecinos,DISTINTO,TOLERANCIA } from '../src/firma.mjs'
import { FORMATOS } from '../src/formatos.mjs'

setPriority(10)
const fuente=readFileSync('tests/orden.test.mjs','utf8')
const PINTAR=Function('return '+fuente.slice(fuente.indexOf('const PINTAR=')+13,fuente.indexOf('const lienzos')))()
const SOLOS={hoy:'',aq0:':aq-mode=0',mbtree0:':mbtree=0',bframes0:':bframes=0',subme7:':subme=7',crf12:':crf=12'}
const N=36
// La imagen lisa a cuatro velocidades y con dos comienzos: medio píxel de diferencia.
const escenas=[1,2,3,4].flatMap(v=>[0,.5].map(corrida=>({v,corrida})))
// Cambiados 8 y 9, repetido 17, y desde 26 todo un cuadro tarde.
const malo=n=>n===8?9:n===9?8:n===17?16:n>=26?n-1:n
const tipo=n=>n===8||n===9?1:n===17?2:n>=26?3:0

function emitir(clave,datos) {
  const texto=deflateSync(JSON.stringify(datos)).toString('base64')
  for (let i=0;i<texto.length;i+=6000) console.log('DATOS|'+clave+'|'+i/6000+'|'+texto.slice(i,i+6000))
}

test('tabla x264',{skip:process.platform==='win32'},async()=>{
  mkdirSync('build',{recursive:true})
  const raiz=mkdtempSync('build/x264-'), puntaje={}
  async function codificar(configs,formato,fps,total,dibujar,cadaUno) {
    const {ancho:w,alto:h}=FORMATOS[formato]
    const hijos=Object.entries(configs).map(([nombre,extra])=>{
      const ruta=raiz+'/'+nombre+'.mp4', crf=/crf=(\d+)/.exec(extra)?.[1]??'16'
      const hijo=spawn('ffmpeg',['-hide_banner','-y','-benchmark','-f','rawvideo','-pix_fmt','rgba','-s',w+'x'+h,'-r',String(fps),'-i','pipe:0',
        '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',
        '-c:v','libx264','-preset','veryfast','-threads:v','4','-crf',crf,'-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709'+extra.replace(/:crf=\d+/,''),ruta],{windowsHide:true})
      let log=''
      hijo.stderr.on('data',d=>log+=d)
      return {nombre,ruta,hijo,fin:once(hijo,'close'),log:()=>log}
    })
    for (let i=0;i<total;i++) {
      const datos=dibujar(i)
      await Promise.all(hijos.map(({hijo})=>hijo.stdin.write(datos) || once(hijo.stdin,'drain')))
    }
    for (const {nombre,ruta,hijo,fin,log} of hijos) {
      hijo.stdin.end()
      const [codigo]=await fin
      if (codigo) throw Error(log())
      const vista=[]
      await vistas(ruta,formato,b=>vista.push(Buffer.from(b)))
      cadaUno(nombre,vista,statSync(ruta).size,Number(/utime=([\d.]+)/.exec(log())?.[1]))
    }
  }
  async function ronda(configs,conPares) {
    for (const formato of ['horizontal','vertical']) {
      const {ancho:w,alto:h}=FORMATOS[formato]
      const [lisa,detalle]=['lisa','detalle'].map(p=>{
        const c=createCanvas(w*1.25,h*1.25)
        PINTAR[p](c.getContext('2d'),w*1.25,h*1.25)
        return c
      })
      const lienzo=createCanvas(w,h), ctx=lienzo.getContext('2d')
      const pintar=(foto,k,corrida)=>{
        ctx.reset()
        ctx.imageSmoothingQuality='medium'
        ctx.drawImage(foto,(w-w*k)/2+corrida,(h-h*k)/2+corrida,w*k,h*k)
        return Buffer.from(lienzo.data())
      }
      for (const fps of [24,25,30,50,60]) {
        const firmas=[], base=formato+','+fps
        const dibujar=orden=>i=>{
          const {v,corrida}=escenas[Math.floor(i/N)], n=orden(i%N)
          const datos=pintar(lisa,1.001*(1+v/100)**(n/fps),corrida)
          if (firmas.length===i) firmas.push(firmar(datos,w))
          return datos
        }
        for (const [orden,cual] of [[n=>n,'bueno'],[malo,'malo']])
          await codificar(configs,formato,fps,escenas.length*N,dibujar(orden),(nombre,vista,bytes,cpu)=>{
            const filas=[], detalles=[]
            for (let i=0;i<vista.length;i++) {
              const n=i%N, a=i-n
              if (cual==='malo' && !tipo(n)) continue
              const rms=diferencias(firmas[i],vista[i],w/8)
              detalles.push([i,...rms.map(x=>+x.toFixed(3))])
              for (let j=Math.max(0,n-vecinos(fps));j<=Math.min(N-1,n+vecinos(fps));j++) {
                if (j===n) continue
                const {peor,costo,ajeno}=parecido(firmas[i],firmas[a+j],vista[i])
                filas.push([i,j,peor,costo,ajeno])
                if (cual==='bueno' && escenas[a/N].v<=2 && peor>DISTINTO && ajeno<=costo) puntaje[nombre]=(puntaje[nombre]??0)+1
              }
              if (cual==='bueno' && escenas[a/N].v<=2 && rms.some((x,k)=>x>TOLERANCIA[k])) puntaje[nombre]=(puntaje[nombre]??0)+1
            }
            emitir([base,nombre,cual].join(','),{bytes,cpu,filas,detalles})
          })
        // La diferencia entre los cuadros dibujados, una vez por par.
        if (conPares) emitir(base+',pares,-',firmas.flatMap((firma,i)=>{
          const n=i%N
          return Array.from({length:Math.min(vecinos(fps),N-1-n)},(_,d)=>
            [i,n+d+1,+diferencias(firma,firmas[i+d+1],w/8)[0].toFixed(3)])
        }))
        if (fps===30 || fps===60) await codificar(configs,formato,fps,N,i=>pintar(detalle,1.02**(i/fps),0),
          (nombre,vista,bytes,cpu)=>emitir([base,nombre,'detalle'].join(','),{bytes,cpu}))
      }
    }
  }
  try {
    await ronda(SOLOS,true)
    const mejores=Object.keys(SOLOS).filter(n=>n!=='hoy').sort((a,b)=>(puntaje[a]??0)-(puntaje[b]??0)).slice(0,2)
    console.log('PUNTAJE',JSON.stringify(puntaje),mejores.join('+'))
    await ronda({[mejores.join('+')]:mejores.map(n=>SOLOS[n]).join('')},false)
  } finally { rmSync(raiz,{recursive:true,force:true}) }
})
