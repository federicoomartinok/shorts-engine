// Firma de un cuadro: promedios de luminancia BT.709 en rango de TV, en la misma
// escala que el plano Y del mp4 decodificado. Las celdas son de 60×60: 32×18 en
// horizontal y 18×32 en vertical.
export const CELDA = 60
export const CELDAS = 32*18

export function firmar(rgba,ancho=1920) {
  const firma=Buffer.alloc(CELDAS), columnas=ancho/CELDA
  for (let celda=0;celda<CELDAS;celda++) {
    const x0=celda%columnas*60, y0=Math.floor(celda/columnas)*60
    let r=0,g=0,b=0
    for (let y=y0;y<y0+60;y++) {
      for (let i=(y*ancho+x0)*4, fin=i+240;i<fin;i+=4) {
        r+=rgba[i]
        g+=rgba[i+1]
        b+=rgba[i+2]
      }
    }
    firma[celda]=Math.round(16+219*(0.2126*r+0.7152*g+0.0722*b)/(255*3600))
  }
  return firma
}

// Fijados con controles: el candidato fiel difiere hasta 3 niveles (también a
// CRF 28) y el negativo más leve, 33. Dos vecinos que difieren hasta 3 niveles
// no se distinguen de la compresión.
export const TOLERANCIA = 8
export const DISTINTO = 3
// Cuántos cuadros a cada lado se comparan: 0,1 s, y nunca menos de tres.
export const vecinos = fps => Math.max(3,Math.round(fps/10))

function diferencia(a,b) {
  let peor=0, suma=0
  for (let i=0;i<CELDAS;i++) {
    const d=Math.abs(a[i]-b[i])
    if (d>peor) peor=d
    suma+=d*d
  }
  return {peor,suma}
}

export function comparar(compuestas,decodificadas,cuadros,fps) {
  const lado=vecinos(fps)
  const largo=cuadros*CELDAS
  if (compuestas.length!==largo || decodificadas.length!==largo)
    throw Error('QA IMAGEN cantidad de cuadros')
  const de=(firmas,f)=>firmas.subarray(f*CELDAS,(f+1)*CELDAS)
  let peorNivel=0
  for (let f=0;f<cuadros;f++) {
    const vista=de(decodificadas,f), propia=de(compuestas,f)
    const {peor,suma}=diferencia(vista,propia)
    if (peor>TOLERANCIA) throw Error('QA IMAGEN cuadro '+f+' difiere '+peor+' niveles')
    if (peor>peorNivel) peorNivel=peor
    for (let v=Math.max(0,f-lado);v<=Math.min(cuadros-1,f+lado);v++) {
      if (v===f || diferencia(propia,de(compuestas,v)).peor<=DISTINTO) continue
      if (diferencia(vista,de(compuestas,v)).suma<=suma)
        throw Error('QA IMAGEN cuadro '+f+' se parece al '+v)
    }
  }
  return peorNivel
}
