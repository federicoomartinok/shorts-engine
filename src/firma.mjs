import { error, inesperado } from './errores.mjs'
import {deflateRawSync,inflateRawSync} from 'node:zlib'
import {openSync,closeSync,readSync,writeFileSync} from 'node:fs'

export const CELDAS=240*135, TAM=3*CELDAS

// BT.709 de rango limitado. Cada muestra resume 8×8 píxeles.
export function firmar(a,ancho=1920) {
  const firma=Buffer.alloc(TAM)
  const alto=CELDAS*64/ancho
  let c=0
  for(let y=0;y<alto;y+=8) for(let x=0;x<ancho;x+=8) {
    let r=0,g=0,b=0
    for(let j=y;j<y+8;j++) {
      for(let i=(j*ancho+x)*4,end=i+32;i<end;i+=4) {
        r+=a[i]
        g+=a[i+1]
        b+=a[i+2]
      }
    }
    const luz=.2126*r+.7152*g+.0722*b
    firma[c]=Math.round(16+219*luz/(255*64))
    firma[CELDAS+c]=Math.round(128+112*(b-luz)/(255*64*(1-.0722)))
    firma[2*CELDAS+c]=Math.round(128+112*(r-luz)/(255*64*(1-.2126)))
    c++
  }
  return firma
}

export function escritor(ruta) {
  const fd=openSync(ruta,'w')
  let anterior
  return {
    guardar(firma) {
      const datos=anterior?.equals(firma) ? Buffer.alloc(0) : deflateRawSync(firma)
      const largo=Buffer.alloc(4)
      largo.writeUInt32LE(datos.length)
      try {
        writeFileSync(fd,largo)
        if(datos.length) writeFileSync(fd,datos)
      } catch(e) {
        if(e.code==='ENOSPC') throw inesperado(e,'PC sin espacio para las firmas de imagen')
        throw e
      }
      anterior=firma
    },
    cerrar:()=>closeSync(fd)
  }
}

export function lector(ruta) {
  const fd=openSync(ruta,'r')
  let anterior
  function leer(n) {
    const b=Buffer.alloc(n)
    if(readSync(fd,b)!==n) throw error('FIRMA_INCOMPLETA',{},'QA IMAGEN firma incompleta')
    return b
  }
  return {
    siguiente() {
      const n=leer(4).readUInt32LE()
      if(n>TAM+1024) throw error('FIRMA_LARGO',{n,max:TAM+1024},"QA IMAGEN largo inválido")
      if(n) anterior=inflateRawSync(leer(n),{maxOutputLength:TAM})
      if(anterior?.length!==TAM) throw error('FIRMA_INVALIDA',{},'QA IMAGEN firma inválida')
      return anterior
    },
    cerrar:()=>closeSync(fd)
  }
}


// RMS local de los errores de las celdas. La última región vuelve hacia
// adentro para que los bordes se midan con el mismo número de muestras.
export function diferencias(a,b,columnas=240) {
  const filas=CELDAS/columnas
  const max=[]
  const n=16
  for(let k=0;k<3;k++) {
    let peor=0
    for(let y=0;y<filas;y+=n) for(let x=0;x<columnas;x+=n) {
      const y0=Math.min(y,filas-n), x0=Math.min(x,columnas-n)
      let suma=0
      for(let j=y0;j<y0+n;j++) {
        for(let i=k*CELDAS+j*columnas+x0,fin=i+n;i<fin;i++) suma+=(a[i]-b[i])**2
      }
      peor=Math.max(peor,suma)
    }
    max.push(Math.sqrt(peor)/n)
  }
  return max
}


// El parecido temporal resuelve reemplazos por un vecino que aún están
// dentro del margen espacial. Se cubre una décima de segundo a cada lado.
export const vecinos = fps => Math.max(3,Math.round(fps/10))
export const DISTINTO=3
// Donde los dos cuadros casi no difieren pesa más la compresión que el orden.
export const CAMBIA=2
export function parecido(propia,otra,vista,cambia=CAMBIA) {
  let peor=0,costo=0,ajeno=0
  for(let i=0;i<CELDAS;i++) {
    const d=Math.abs(propia[i]-otra[i])
    if(d>peor) peor=d
    if(d<=cambia) continue
    costo+=(propia[i]-vista[i])**2
    ajeno+=(otra[i]-vista[i])**2
  }
  return {peor,costo,ajeno}
}

export const TOLERANCIA=[1.55,3.6,3.6]

export function comparar(referencia,cuadros,columnas=240,fps=30) {
  const lado=vecinos(fps)
  const buffer=new Map()
  let f=0, sinOrden=0
  const maximos=[0,0,0]
  return {
    // Pares de vecinos distintos que se parecen demasiado para saber su orden.
    get sinOrden() { return sinOrden },
    recibir(vista) {
      if(f>=cuadros) throw error('IMAGEN_CANTIDAD',{n:f+1,cuadros},'QA IMAGEN cantidad de cuadros')
      for(let j=f;j<=Math.min(f+lado,cuadros-1);j++) {
        if(!buffer.has(j)) buffer.set(j,referencia.siguiente())
      }
      const propia=buffer.get(f)
      const valores=diferencias(propia,vista,columnas)
      for(const [k,v] of valores.entries()) {
        if(!(v<=TOLERANCIA[k]))
          throw error('IMAGEN_DETALLE',{cuadro:f,fps,k,rms:v,max:TOLERANCIA[k]},'QA IMAGEN detalle cuadro '+f+' canal '+k+' difiere RMS '+v.toFixed(4))
      }
      for(const [j,otra] of buffer) {
        if(otra===propia) continue
        const {peor,costo,ajeno}=parecido(propia,otra,vista)
        if(peor<=DISTINTO) {
          if(peor && j>f) sinOrden++
          continue
        }
        if(ajeno<=costo)
          throw error('IMAGEN_ORDEN',{cuadro:f,fps,j},'QA IMAGEN cuadro '+f+' se parece al '+j)
      }
      buffer.delete(f-lado)
      valores.forEach((v,k)=>{ maximos[k]=Math.max(maximos[k],v) })
      f++
    },
    terminar() {
      if(f!==cuadros) throw error('IMAGEN_CANTIDAD',{n:f,cuadros},'QA IMAGEN cantidad de cuadros')
      return maximos
    }
  }
}
