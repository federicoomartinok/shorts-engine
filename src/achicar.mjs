// La foto lista para moverse sin titilar. Lo que en pantalla sería más fino que dos
// píxeles no se puede mostrar: si queda, cambia de un cuadro a otro. drawImage no lo
// quita bien, así que se quita acá, una vez por plano.
import { createCanvas, ImageData } from '@napi-rs/canvas'

// Queda más grande que en pantalla: a la medida justa la nitidez cambia con cada
// fracción de píxel.
const SOBRA=1.5
// Lanczos: quita lo muy fino y ablanda poco el resto.
const LADO=3
const seno=x=>x ? Math.sin(Math.PI*x)/(Math.PI*x) : 1
const lanczos=x=>Math.abs(x)<LADO ? seno(x)*seno(x/LADO) : 0

// Para cada uno de los n píxeles que quedan, desde cuál de los largo de antes y cuánto
// pesa cada uno. ancho es lo que abarca el filtro.
function pesos(largo,n,ancho) {
  return Array.from({length:n},(_,i)=>{
    const centro=(i+.5)*largo/n-.5
    const desde=Math.max(0,Math.ceil(centro-LADO*ancho)), hasta=Math.min(largo-1,Math.floor(centro+LADO*ancho))
    const lista=Float64Array.from({length:hasta-desde+1},(_,j)=>lanczos((desde+j-centro)/ancho))
    const suma=lista.reduce((a,b)=>a+b,0)
    return {desde,lista:lista.map(v=>v/suma)}
  })
}

// ancho es lo que mide en pantalla la parte {x,y,w,h} de la foto.
export function achicar(foto,ancho,{x,y,w,h}={x:0,y:0,w:foto.width,h:foto.height}) {
  const paso=w/ancho, k=Math.min(1,SOBRA/paso)
  const W=Math.ceil(w*k), H=Math.ceil(h*k), lienzo=createCanvas(W,H), ctx=lienzo.getContext('2d')
  if (paso<=1) {
    ctx.drawImage(foto,x,y,w,h,0,0,w,h)
    return lienzo
  }
  const columnas=pesos(w,W,paso), filas=pesos(h,H,paso)
  // Con el color multiplicado por la opacidad, un píxel transparente no mancha.
  const datos=new Uint8ClampedArray(W*H*4), renglon=new Float32Array(W*4)
  // Las filas que el filtro todavía suma, en orden. Son pocas: la que termina pasa a los
  // datos y deja su lugar a otra, para no guardar toda la foto con decimales.
  const abiertas=[], libres=[]
  let abrir=0
  function terminar({fila,suma}) {
    for (let i=0,o=fila*W*4;i<suma.length;i+=4) {
      const a=suma[i+3]
      if (a<=0) continue
      for (let q=0;q<3;q++) datos[o+i+q]=suma[i+q]/a
      datos[o+i+3]=a
    }
    libres.push(suma.fill(0))
  }
  // De a franjas, para no tener la foto entera dos veces en memoria.
  const ALTO=64, franja=createCanvas(w,ALTO), c=franja.getContext('2d',{willReadFrequently:true})
  for (let y0=0;y0<h;y0+=ALTO) {
    const n=Math.min(ALTO,h-y0)
    c.clearRect(0,0,w,ALTO)
    c.drawImage(foto,x,y+y0,w,n,0,0,w,n)
    const {data}=c.getImageData(0,0,w,n)
    for (let j=0;j<n;j++) {
      for (let i=0;i<W;i++) {
        const {desde,lista}=columnas[i]
        let r=0, g=0, b=0, a=0
        for (let q=0,o=(j*w+desde)*4;q<lista.length;q++,o+=4) {
          const t=lista[q]*data[o+3]
          r+=t*data[o]
          g+=t*data[o+1]
          b+=t*data[o+2]
          a+=t
        }
        renglon[4*i]=r
        renglon[4*i+1]=g
        renglon[4*i+2]=b
        renglon[4*i+3]=a
      }
      const fila=y0+j
      for (;abrir<H && filas[abrir].desde<=fila;abrir++)
        abiertas.push({fila:abrir,...filas[abrir],suma:libres.pop() ?? new Float32Array(W*4)})
      for (const {desde,lista,suma} of abiertas) {
        const t=lista[fila-desde]
        for (let i=0;i<suma.length;i++) suma[i]+=t*renglon[i]
      }
      while (abiertas.length && abiertas[0].desde+abiertas[0].lista.length===fila+1) terminar(abiertas.shift())
    }
  }
  ctx.putImageData(new ImageData(datos,W,H),0,0)
  return lienzo
}
