// Lo que escribe el motor. El guion usa siempre CIERTO y FALSO.
const PALABRAS = {
  es:{puntos:'PUNTOS',CIERTO:'CIERTO',FALSO:'FALSO'},
  en:{puntos:'SCORE',CIERTO:'TRUE',FALSO:'FALSE'}
}

export function estado(linea,escena,f) {
  const activos = linea.eventos.filter(v=>v.cuadro<=f)
  return {sello:activos.find(v=>v.escena===escena.id)?.valor,
    puntos:activos.filter(v=>v.valor!=='?').length}
}

// Tramos del marcador y momento del sello: no dependen del formato.
export function cambios(linea,e) {
  const palabras = PALABRAS[linea.idioma??'es']
  const cortes = [...new Set([e.inicio,
    ...linea.eventos.map(v=>v.cuadro).filter(c=>c>e.inicio && c<e.fin),e.fin])].sort((a,b)=>a-b)
  const marcador = !linea.eventos.some(v=>v.valor!=='?') ? [] : cortes.slice(1).map((hasta,i)=>({desde:cortes[i],hasta,
    texto:palabras.puntos+' '+estado(linea,e,cortes[i]).puntos}))
  const evento = linea.eventos.find(v=>v.escena===e.id)
  return {marcador,sello:evento && {desde:evento.cuadro,hasta:e.fin,texto:palabras[evento.valor]??evento.valor}}
}
