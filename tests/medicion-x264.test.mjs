// Medición descartable: no se integra. Tabla de ajustes de x264 para movimiento lento.
import test from 'node:test'
import { mkdirSync,mkdtempSync,readFileSync,rmSync,statSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setPriority } from 'node:os'
import { createCanvas } from '@napi-rs/canvas'
import { vistas } from '../src/verificar.mjs'
import { comparar,firmar,parecido,vecinos,DISTINTO } from '../src/firma.mjs'
import { FORMATOS } from '../src/formatos.mjs'

setPriority(10)
const fuente=readFileSync('tests/orden.test.mjs','utf8')
const PINTAR=Function('return '+fuente.slice(fuente.indexOf('const PINTAR=')+13,fuente.indexOf('const lienzos')))()
const CONFIG={hoy:'',pskip:':fast-pskip=0',decimate:':dct-decimate=0',ambos:':fast-pskip=0:dct-decimate=0',
  'ambos+dz10':':fast-pskip=0:dct-decimate=0:deadzone-inter=10'}
const N=36
const escenas=Object.keys(PINTAR).flatMap(p=>[1,2].map(v=>[p,v]))
// Cambiados 8 y 9, repetido 26.
const malo=n=>n===8?9:n===9?8:n===26?25:n

test('tabla x264',{skip:process.platform==='win32'},async()=>{
  mkdirSync('build',{recursive:true})
  const raiz=mkdtempSync('build/x264-')
  try {
    for (const formato of ['horizontal','vertical']) {
      const {ancho:w,alto:h}=FORMATOS[formato]
      const fotos=Object.fromEntries(Object.keys(PINTAR).map(p=>{
        const c=createCanvas(w*1.25,h*1.25)
        PINTAR[p](c.getContext('2d'),w*1.25,h*1.25)
        return [p,c]
      }))
      const lienzo=createCanvas(w,h), ctx=lienzo.getContext('2d')
      for (const fps of [24,25,30,50,60]) {
        const firmas=[], res={}
        for (const orden of ['bueno','malo']) {
          const hijos=Object.entries(CONFIG).map(([nombre,extra])=>{
            const ruta=raiz+'/'+nombre+'.mp4'
            const hijo=spawn('ffmpeg',['-hide_banner','-y','-benchmark','-f','rawvideo','-pix_fmt','rgba','-s',w+'x'+h,'-r',String(fps),'-i','pipe:0',
              '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',
              '-c:v','libx264','-preset','veryfast','-threads:v','4','-crf','16','-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709'+extra,ruta],{windowsHide:true})
            let log=''
            hijo.stderr.on('data',d=>log+=d)
            return {nombre,ruta,hijo,fin:once(hijo,'close'),log:()=>log}
          })
          for (let i=0;i<escenas.length*N;i++) {
            const [pinta,v]=escenas[Math.floor(i/N)], n=orden==='bueno'?i%N:malo(i%N), k=(1+v/100)**(n/fps)
            ctx.reset()
            ctx.imageSmoothingQuality='medium'
            ctx.drawImage(fotos[pinta],(w-w*k)/2,(h-h*k)/2,w*k,h*k)
            const datos=Buffer.from(lienzo.data())
            if (orden==='bueno') firmas.push(firmar(datos,w))
            await Promise.all(hijos.map(({hijo})=>hijo.stdin.write(datos) || once(hijo.stdin,'drain')))
          }
          for (const {nombre,ruta,hijo,fin,log} of hijos) {
            hijo.stdin.end()
            const [codigo]=await fin
            if (codigo) throw Error(log())
            const vista=[]
            await vistas(ruta,formato,b=>vista.push(Buffer.from(b)))
            const r=res[nombre]??={}
            r[orden]=vista
            if (orden==='bueno') Object.assign(r,{bytes:statSync(ruta).size,cpu:/utime=([\d.]+)/.exec(log())?.[1]})
          }
        }
        for (const [nombre,r] of Object.entries(res)) escenas.forEach(([pinta,v],e)=>{
          const a=e*N, margen=(vista,n)=>{
            let m=Infinity
            for (let j=Math.max(0,n-vecinos(fps));j<=Math.min(N-1,n+vecinos(fps));j++) {
              const {peor,costo,ajeno}=parecido(firmas[a+n],firmas[a+j],vista[a+n])
              if (peor>DISTINTO) m=Math.min(m,ajeno/costo)
            }
            return m
          }
          const tramo=(vista,b,c)=>{
            let i=a+b
            const control=comparar({siguiente:()=>firmas[i++]},c-b,w/8,fps)
            try { vista.slice(a+b,a+c).forEach(control.recibir); return 'pasa'+control.sinOrden }
            catch(error) { return error.codigo.slice(7) }
          }
          console.log(['TABLA',formato,fps,nombre,pinta+v,'bueno',Math.min(...Array.from({length:N},(_,n)=>margen(r.bueno,n))).toFixed(3),tramo(r.bueno,0,N),
            'cambiado',Math.min(margen(r.malo,8),margen(r.malo,9)).toFixed(3),tramo(r.malo,0,18),'repetido',margen(r.malo,26).toFixed(3),tramo(r.malo,18,N),r.bytes,r.cpu].join('|'))
        })
      }
    }
  } finally { rmSync(raiz,{recursive:true,force:true}) }
})
