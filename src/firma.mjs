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
function distancia(a,b) {
  let suma=0,peor=0
  for(let i=0;i<CELDAS;i++) {
    const d=Math.abs(a[i]-b[i])
    suma+=d*d
    peor=Math.max(peor,d)
  }
  return {suma,peor}
}

// En una escena quieta solo se ordenan dos cuadros si alguna celda cambia más de
// DISTINTO. Devuelve cuánto cambia la que más cambia, o 0 si no se comparan.
export function comparable(a,b) {
  const {peor}=distancia(a,b)
  return peor>DISTINTO ? peor : 0
}

// En una escena con movimiento, x264 deja los bordes nítidos hasta medio píxel
// corridos: un cuadro bueno puede parecerse más al vecino. Solo ordenan los pares
// con una celda que cambia más de MOVIDO, y en ellos las celdas que cambian más de
// CAMBIA. Donde no cambian pesa más la compresión.
export const MOVIDO=13
const CAMBIA=2
// El camino de un cuadro a otro que se distingue: las celdas que cambian y cuánto.
export function camino(propia,otra) {
  let peor=0,n=0
  for(let i=0;i<CELDAS;i++) {
    const d=Math.abs(otra[i]-propia[i])
    if(d>peor) peor=d
    if(d>CAMBIA) n++
  }
  if(peor<=MOVIDO) return
  const celdas=new Uint16Array(n), pesos=new Int16Array(n)
  let base=0,largo=0
  for(let i=0,k=0;i<CELDAS;i++) {
    const d=otra[i]-propia[i]
    if(d<=CAMBIA && d>=-CAMBIA) continue
    celdas[k]=i
    pesos[k++]=d
    base+=propia[i]*d
    largo+=d*d
  }
  return {celdas,pesos,base,largo}
}
// Cuánto de ese camino recorrió la vista: 0 es la propia y largo la otra. Desde la
// mitad se parece más a la otra. Es un entero, para que el límite sea exacto.
export function avance({celdas,pesos,base},vista) {
  let suma=-base
  for(let k=0;k<celdas.length;k++) suma+=vista[celdas[k]]*pesos[k]
  return suma
}
// Desde cuántos cuadros de corrimiento rechaza un par a d cuadros de distancia: la
// mitad del camino, con un tope. Los números salen de videos a 1 %/s con once imágenes y
// son provisorios hasta confirmarlos con otras.
// Cerca, el tope es 2,5: el peor cuadro bueno midió 0,91 a 30 fps y 1,15 a 60, y se
// vieron todas las fallas de 3 cuadros.
const CERCA=16
// Desde 13 cuadros la compresión ya hace medir de menos una falla de 3: a 50 fps y
// 3 %/s se vieron 2,44 y 2,48, que no llegan al tope. El límite no cambia; lo dice el informe.
const JUSTO=13
// Lejos la compresión engaña más, y el tope es el doble del peor bueno. Con menos
// contraste que eso no se compara: es un tramo ciego.
const LEJOS={
  // Peor bueno, 1,60. La falla más chica de 5 cuadros midió 2,75 y la de 10, 4,86. De 6 a
  // 9 no se midió.
  30:{lejos:30,tope:32,escapan:9},
  // Peor bueno, 2,18 hasta 30 cuadros y 5,26 desde 31. La falla más chica de 5 midió 4,64:
  // es el margen más justo.
  60:{lejos:30,tope:44,escapan:4}
}
// 24, 25 y 50 no se midieron: llevan lo más prudente de los dos.
const lejania=fps=>LEJOS[fps] ?? {lejos:Math.min(fps,30),tope:44,escapan:9}
// En décimos de cuadro.
export const limite=(d,fps)=>Math.min(5*d,d>CERCA ? lejania(fps).tope : 25)
// Desde el cuarto cuadro, un par también ve si la imagen se corrió para el otro
// lado. Hace falta en las puntas de la escena, donde hay cuadros de un solo lado.
export const ambos=d=>d>3

export const TOLERANCIA=[1.55,3.6,3.6]

// escenas son las que tienen movimiento. Las demás se comparan como siempre.
export function comparar(referencia,cuadros,columnas=240,fps=30,escenas=[]) {
  const lado=vecinos(fps)
  // Si ningún vecino cambió lo suficiente se busca más lejos, hasta 30 cuadros a
  // cada lado: son, como mucho, 61 firmas en memoria (6 MB).
  const {lejos,escapan}=lejania(fps)
  const buffer=new Map(), orden=escenas.map(e=>({escena:e.id,comparados:0,sinComparar:0,ciegos:[],dudosos:[],escapan:0}))
  let f=0
  // La corrida que rechaza en el primer par que rechaza, en cuadros.
  function juzgar(pares,vista) {
    for(const p of pares) {
      const suma=avance(p.camino,vista)*p.d, {largo}=p.camino
      if((ambos(p.d) ? Math.abs(suma) : suma)*10>=limite(p.d,fps)*largo) return {...p,corrida:suma/largo}
    }
  }
  function ordenar(escena,cuenta,propia,vista) {
    // A cada lado, a qué distancia está el primer cuadro que se distingue.
    const cerca={}, pares=[]
    for(const sentido of [-1,1]) {
      for(let d=1;d<=lejos && (d<=lado || !cerca[sentido]);d++) {
        const j=f+sentido*d, otra=buffer.get(j), propio=escena.inicio<=j && j<escena.fin
        if(!otra || d>lado && !propio) break
        const c=camino(propia,otra)
        // Cada par de la escena se cuenta una vez, hacia adelante.
        if(sentido>0 && propio) {
          if(c) cuenta.comparados++
          else if(d<=lado) cuenta.sinComparar++
        }
        if(!c) continue
        if(propio) cerca[sentido]??=d
        pares.push({sentido,d,camino:c})
      }
    }
    const mal=juzgar(pares,vista)
    if(mal) {
      const {sentido,d,corrida}=mal, corridos=ambos(d) ? sentido*Math.round(corrida) : sentido*d, j=f+corridos
      if(j>=escena.inicio && j<escena.fin || !ambos(d)) rechazar(j)
      throw error('IMAGEN_ORDEN',{cuadro:f,fps,corridos:Math.abs(corridos)},
        'QA IMAGEN cuadro '+f+' está corrido unos '+Math.abs(corridos)+' cuadros')
    }
    const {escapan:n,mas}=prometer(escena,cerca,pares,propia)
    // Sin nada con qué ordenar es ciego, salvo que el detalle ya rechace todo corrimiento
    // de más de dos cuadros. Si ninguno de los de la escena se rechaza, no hay nada probado.
    if(!cerca[-1] && !cerca[1] && (n>2 || n===Math.max(f-escena.inicio,escena.fin-1-f))) sumar(cuenta.ciegos,{})
    else if(n>2) sumar(cuenta.dudosos,{escapan:n,mas})
    else cuenta.escapan=Math.max(cuenta.escapan,n)
  }
  // Cuántos cuadros tarde o adelantada puede ir la imagen acá sin que se note. Se
  // prueba con las referencias: si en lugar de este cuadro se viera otro, a k cuadros,
  // ¿se rechazaría? El orden nunca promete menos que lo medido, porque la compresión hace
  // medir de menos.
  function prometer(escena,cerca,pares,propia) {
    // El par más lejano casi siempre decide solo.
    const orden=pares.toSorted((a,b)=>b.d-a.d)
    const lados=[[-1,f-escena.inicio],[1,escena.fin-1-f]].map(([sentido,hay])=>{
      const medidos=[cerca[sentido],ambos(cerca[-sentido]) ? cerca[-sentido] : undefined].filter(Boolean)
      return {sentido,hay,piso:Math.min(hay,...medidos.map(d=>d>CERCA ? escapan : d>=JUSTO ? 3 : Math.floor(limite(d,fps)/10)))}
    })
    // La falla más larga que el orden no ve y que cuenta.
    function buscar(cuenta) {
      let n=0,mas=false
      for(const {sentido,hay,piso} of lados) {
        const pasa=k=>{
          const otra=buffer.get(f+sentido*k)
          return (k<=piso || !juzgar(orden,otra)) && cuenta(otra,k===lejos || k<=piso)
        }
        let k=Math.min(hay,lejos)
        // Si pasa el más lejano que se guarda, la falla puede seguir más allá.
        if(k===lejos && pasa(k)) mas=true
        else while(k>0 && !pasa(k)) k--
        n=Math.max(n,k)
      }
      return {escapan:n,mas}
    }
    // Lo que cambia DISTINTO o menos no se cuenta, como en lo quieto.
    const solo=buscar((otra,siempre)=>siempre || distancia(propia,otra).peor>DISTINTO)
    if(solo.escapan<=2 && (cerca[-1] || cerca[1])) return solo
    // Donde el orden no alcanza queda el detalle, por el que cada cuadro pasa antes: si las
    // dos referencias difieren en más del doble de la tolerancia, una imagen dentro de la
    // tolerancia de la otra está fuera de la de este, y se rechaza. Lo que no rechaza
    // cuenta también si solo cambia el color, que el orden no mira.
    return buscar((otra,siempre)=>(siempre || propia.some((v,i)=>Math.abs(v-otra[i])>DISTINTO)) &&
      diferencias(propia,otra,columnas).every((v,c)=>v<=2*TOLERANCIA[c]))
  }
  const segundos=t=>({...t,desde:t.inicio/fps,hasta:t.fin/fps,...(t.escapan && {segundos:t.escapan/fps})})
  function sumar(tramos,{escapan,mas}) {
    if(tramos.at(-1)?.fin!==f) tramos.push({inicio:f,fin:f})
    const t=tramos.at(-1)
    t.fin++
    if(escapan) t.escapan=Math.max(t.escapan ?? 0,escapan)
    if(mas) t.mas=true
  }
  function rechazar(j) { throw error('IMAGEN_ORDEN',{cuadro:f,fps,j},'QA IMAGEN cuadro '+f+' se parece al '+j) }
  const maximos=[0,0,0]
  return {
    recibir(vista) {
      if(f>=cuadros) throw error('IMAGEN_CANTIDAD',{n:f+1,cuadros},'QA IMAGEN cantidad de cuadros')
      const n=escenas.findIndex(e=>e.inicio<=f && f<e.fin), escena=escenas[n]
      const hasta=Math.max(f+lado,escena ? Math.min(f+lejos,escena.fin-1) : 0)
      for(let j=f;j<=Math.min(hasta,cuadros-1);j++) {
        if(!buffer.has(j)) buffer.set(j,referencia.siguiente())
      }
      const propia=buffer.get(f)
      const valores=diferencias(propia,vista,columnas)
      for(const [k,v] of valores.entries()) {
        if(!(v<=TOLERANCIA[k]))
          throw error('IMAGEN_DETALLE',{cuadro:f,fps,k,rms:v,max:TOLERANCIA[k],...(escena && {escena:escena.id,movimiento:true})},
            'QA IMAGEN detalle cuadro '+f+' canal '+k+' difiere RMS '+v.toFixed(4)+
            (escena ? '. Probá otra velocidad, otro tipo de movimiento u otra imagen' : ''))
      }
      if(escena) ordenar(escena,orden[n],propia,vista)
      else {
        const costo=distancia(propia,vista).suma
        for(const [j,otra] of buffer) {
          if(Math.abs(j-f)>lado || otra===propia || !comparable(propia,otra)) continue
          if(distancia(otra,vista).suma<=costo) rechazar(j)
        }
      }
      for(const j of buffer.keys()) if(j<=f-(escena ? lejos : lado)) buffer.delete(j)
      valores.forEach((v,k)=>{ maximos[k]=Math.max(maximos[k],v) })
      f++
    },
    terminar() {
      if(f!==cuadros) throw error('IMAGEN_CANTIDAD',{n:f,cuadros},'QA IMAGEN cantidad de cuadros')
      return maximos
    },
    // De cada escena con movimiento: los pares que se pudieron ordenar, los tramos
    // ciegos y los dudosos, con sus segundos en el video, y cuántos cuadros tarde puede
    // ir la imagen en los dudosos y en el resto sin que se note.
    // Una falla que empieza o termina en un tramo ciego puede ser más larga que lo que
    // se probó en el dudoso de al lado.
    orden:()=>orden.map((o,i)=>({...o,
      ciegos:o.ciegos.map(segundos),
      dudosos:o.dudosos.map(t=>segundos(o.ciegos.some(c=>c.fin===t.inicio || c.inicio===t.fin) ? {...t,mas:true} : t)),
      verificado:!o.ciegos.length && !o.dudosos.length ? 'todo' : o.ciegos.length && o.ciegos[0].fin-o.ciegos[0].inicio===escenas[i].fin-escenas[i].inicio ? 'nada' : 'en parte'}))
  }
}
