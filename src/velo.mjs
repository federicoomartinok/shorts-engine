import { cajas, visible } from './texto.mjs'

// Sobre una foto con mucho detalle, un texto se lee con esfuerzo aunque tenga contorno.
// Antes de escribirlo se mide lo que tiene atrás y, si hace falta, se lo apaga un poco
// hacia el color del contorno: una mancha suave, sin bordes, más fuerte cuanto más
// detalle hay. Atrás de un texto que ya se lee bien no se toca nada.

// Lo más que se apaga el fondo, y entre qué medidas pasa de nada a todo.
// Por debajo de minimo no se nota y no se pone.
export const VELO = {maximo:0.55,minimo:0.1,desde:9,hasta:26}
// Cuánto sobresale la mancha de la tinta, en tamaños de letra, antes de desvanecerse.
const AIRE = 0.35

const luz = (r,g,b)=>0.2126*r+0.7152*g+0.0722*b
const luzDe = color=>luz(...[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)))

// El detalle de un recorte RGBA, de 0 a 255: cuánto cambia la luz entre vecinos del
// ancho de un trazo. Y qué tan cerca está su luz de la del texto, de 0 a 1.
export function medir(datos,ancho,alto,celda,texto) {
  // Con las celdas corridas media celda también: un dibujo parejo puede caer justo
  // repartido entre vecinas y promediarse.
  const [entera,corrida] = [0,celda>>1].map(corre=>{
    const nx = Math.floor((ancho-corre)/celda), ny = Math.floor((alto-corre)/celda)
    if (nx<2 || ny<2) return {detalle:0,cerca:0}
    const medias = new Float64Array(nx*ny)
    for (let j=0;j<ny;j++) for (let i=0;i<nx;i++) {
      let suma = 0
      for (let y=corre+j*celda;y<corre+(j+1)*celda;y++) for (let x=corre+i*celda,p=4*(y*ancho+x);x<corre+(i+1)*celda;x++,p+=4) suma += luz(datos[p],datos[p+1],datos[p+2])
      medias[j*nx+i] = suma/(celda*celda)
    }
    let cambio = 0, total = 0
    for (let j=0;j<ny;j++) for (let i=0;i<nx;i++) {
      const m = medias[j*nx+i]
      total += m
      if (i+1<nx) cambio += Math.abs(m-medias[j*nx+i+1])
      if (j+1<ny) cambio += Math.abs(m-medias[(j+1)*nx+i])
    }
    return {detalle:cambio/((nx-1)*ny+nx*(ny-1)),cerca:1-Math.abs(texto-total/(nx*ny))/255}
  })
  return {detalle:Math.max(entera.detalle,corrida.detalle),cerca:entera.cerca}
}

// De 0 a VELO.maximo. El detalle pesa más si el fondo tiene la luz del texto, y más
// todavía en una letra chica, hasta una vez y media.
const CHICA = 60
export function fuerza({detalle,cerca},size=CHICA) {
  const t = Math.min(1,Math.max(0,(detalle*(0.5+cerca)*Math.min(1.5,Math.max(1,CHICA/size))-VELO.desde)/(VELO.hasta-VELO.desde)))
  return VELO.maximo*t*t*(3-2*t)
}

// Los textos que se leen de corrido: los subtítulos y el crédito. El título y el número
// son grandes y su contorno alcanza.
const chico = t=>t.borde && !t.rect && (t.id==='fuente' || t.id.startsWith('subtitulo'))

const union = (t,f,escena,rec,{width,height})=>{
  const propias = cajas(t,f,escena,rec.medir,t.borde)
  return {a:Math.max(0,Math.floor(Math.min(...propias.map(p=>p.a)))),b:Math.min(width,Math.ceil(Math.max(...propias.map(p=>p.b)))),
    c:Math.max(0,Math.floor(Math.min(...propias.map(p=>p.c)))),d:Math.min(height,Math.ceil(Math.max(...propias.map(p=>p.d))))}
}

// Mide el fondo de cada texto chico en cada plano en que se ve: al entrar, en el medio
// y al salir, ya quieto. Se queda con la mayor, una sola por plano: así la mancha no
// cambia mientras la foto se mueve. fondo(f) deja en el lienzo el cuadro f sin textos.
export async function medirVelos(escena,textos,planos,rec,fondo) {
  const tramos = [], cuadros = new Map()
  for (const t of textos.filter(chico)) for (const p of planos) {
    const desde = Math.max(t.desde,p.desde,escena.inicio), hasta = Math.min(t.hasta,p.hasta,escena.fin)
    if (hasta<=desde) continue
    const tramo = {t,id:t.id,desde,hasta,alfa:0}
    tramos.push(tramo)
    for (const f of new Set([desde,Math.floor((desde+hasta-1)/2),hasta-1])) cuadros.set(f,[...cuadros.get(f)??[],tramo])
  }
  // En orden: un clip se lee hacia adelante.
  for (const f of [...cuadros.keys()].sort((x,y)=>x-y)) {
    const ctx = await fondo(f)
    for (const tramo of cuadros.get(f)) {
      const {t} = tramo, {a,b,c,d} = union(t,t.hasta-1,escena,rec,ctx.canvas)
      if (b<=a || d<=c) continue
      const celda = Math.max(2,Math.round(t.size/10))
      tramo.alfa = Math.max(tramo.alfa,fuerza(medir(ctx.getImageData(a,c,b-a,d-c).data,b-a,d-c,celda,luzDe(t.color??'#ffffff')),t.size))
    }
  }
  return tramos.filter(v=>v.alfa>=VELO.minimo).map(({id,desde,hasta,alfa})=>({id,desde,hasta,alfa:Math.round(alfa*100)/100}))
}

// Apaga el fondo atrás de cada texto que lo necesita en el cuadro f, antes de escribirlo.
export function velar(ctx,textos,f,escena,rec) {
  for (const {id,alfa} of (escena.velos??[]).filter(v=>v.desde<=f && f<v.hasta)) {
    const t = textos.find(t=>t.id===id)
    if (!t || !visible(t,f)) continue
    const {a,b,c,d} = union(t,f,escena,rec,ctx.canvas), aire = AIRE*t.size
    if (b<=a || d<=c) continue
    // Una elipse que pasa por las esquinas de la caja con su aire, llena hasta ahí
    // y desvanecida hacia afuera.
    const rx = ((b-a)/2+aire)*Math.SQRT2, ry = ((d-c)/2+aire)*Math.SQRT2, borde = 1.6
    const mancha = ctx.createRadialGradient(0,0,0,0,0,borde)
    const tono = n=>t.contorno+Math.round(255*alfa*n).toString(16).padStart(2,'0')
    mancha.addColorStop(0,tono(1))
    mancha.addColorStop(0.5/borde,tono(1))
    for (let k=1;k<=8;k++) {
      const u = k/8
      mancha.addColorStop((0.5+(borde-0.5)*u)/borde,tono(1-u*u*(3-2*u)))
    }
    ctx.save()
    ctx.translate((a+b)/2,(c+d)/2)
    ctx.scale(rx,ry)
    ctx.fillStyle = mancha
    ctx.fillRect(-borde,-borde,2*borde,2*borde)
    ctx.restore()
  }
}
