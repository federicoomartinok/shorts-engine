// Dónde va una imagen horizontal en un cuadro vertical, con los textos. Los subtítulos y
// el crédito no se mueven: se corre la imagen, y el título o el número van en lo que queda.
// Ningún texto cruza su borde: va entero afuera o entero encima, siempre con AIRE.
import { FORMATOS } from './formatos.mjs'
import { encuadre, fuenteDe, tramos } from './fondo.mjs'
import { AIRE_BANDA as AIRE, alto, fijos } from './rotulos.mjs'

// Lo más que se achica el bloque para que la imagen entre entera debajo de él.
const APRETAR = 0.6

export function ubicarBandas(linea,modulos,rec) {
  if (linea.formato!=='vertical') return
  const {alto:total}=FORMATOS.vertical
  for (const e of linea.escenas) {
    const modulo=modulos[e.anim], planos=modulo.fondo?.(e.parametros,'vertical')
    if (!planos?.length) continue
    const {lista,ordenados}=tramos(planos,e)
    if (!ordenados) continue
    const altos=lista.map(p=>{
      const {x,y,alto}=encuadre(linea,fuenteDe(linea,p),p,()=>[{c:0,d:total}])
      return p.modo!=='llena' && x<=1 && y>1 ? alto : undefined
    })
    if (altos.every(h=>h===undefined)) continue
    const {inicio,bloque,subtitulos,credito,sello}=fijos(linea,e,modulo,rec)
    if (sello) continue
    const b=bloque.length ? alto(bloque) : 0
    const visto=p=>bloque.some(t=>t.desde<p.hasta && t.hasta>p.desde)
    const lugares=lista.map((p,i)=>altos[i]===undefined ? undefined : lugar(altos[i],visto(p) ? b : 0))
    e.bandas=lugares.map(l=>l?.y)
    // El bloque va donde lo dejan todas las imágenes que se ven a la vez que él.
    const suyos=lugares.filter((l,i)=>l && visto(lista[i]))
    if (b && suyos.length) e.bloque={c:Math.max(...suyos.map(l=>l.c)),d:Math.min(...suyos.map(l=>l.d)),centrado:suyos.every(l=>!l.encima)}

    function lugar(h,b) {
      // Afuera: bloque, imagen y subtítulos, con el lugar que sobra repartido en partes iguales.
      const libre=subtitulos.c-AIRE-h-inicio-(b && AIRE)
      const afuera=libre>=b*APRETAR && (()=>{
        const y=Math.round(b ? inicio+Math.min(b,libre)+AIRE+Math.max(0,libre-b)*2/3 : inicio+libre/2)
        return {y,c:inicio,d:y-AIRE}
      })()
      if (afuera) return afuera
      // Encima: la imagen es alta y los lleva a todos adentro.
      const primero=Math.max(0,credito.d+AIRE-h), ultimo=Math.min(total-h,subtitulos.c-2*AIRE-b)
      if (primero<=ultimo) {
        const y=Math.round(Math.max(primero,Math.min(ultimo,inicio-AIRE,(total-h)/2)))
        return {y,c:Math.max(inicio,y+AIRE),d:subtitulos.c-AIRE,encima:true}
      }
    }
  }
}
