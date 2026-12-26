// Toda palabra que dice la voz está en un subtítulo, salvo que esté escrita en pantalla
// en ese momento. Textos al azar, siempre los mismos, por el camino que arma los
// subtítulos de verdad. El comprobador lee números por su cuenta y no usa el del motor.
import test from 'node:test'
import assert from 'node:assert/strict'
import { compilar } from '../src/compilar.mjs'
import { MODULOS } from '../src/modulos.mjs'
import { cifra } from '../src/dato.mjs'
import { leer, salidaDe } from './comun.mjs'
import { CHICOS, DECENAS, CIENTOS, enPalabras, sortear } from './decir.mjs'

const PASO=1600, PAUSA=19200, FPS=30
const lista=t=>t.split(' ')
// Cada unidad como se escribe al lado del número y todo lo que se puede decir por ella.
const UNIDADES={
  es:{km:['km','kilómetros','kilómetro'],m:['m','metros','metro'],kg:['kg','kilos','kilo','kilogramos','kilogramo'],s:['s','segundos','segundo'],min:['min','minutos','minuto'],
    '%':['%','por ciento'],'°C':['°C','°','grados','grados Celsius','grados centígrados'],mW:['mW'],MW:['MW'],mIU:['mIU'],MIU:['MIU'],años:['años'],naves:['naves'],'$':['$','dólares','dólar'],'€':['€','euros','euro']},
  en:{km:['km','kilometers','kilometer','kilometres','kilometre'],m:['m','meters','meter','metres','metre'],kg:['kg','kilograms','kilogram','kilos','kilo'],s:['s','seconds','second'],min:['min','minutes','minute'],
    '%':['%','percent','per cent'],'°F':['°F','°','degrees','degrees Fahrenheit'],mW:['mW'],MW:['MW'],mIU:['mIU'],MIU:['MIU'],years:['years'],ships:['ships'],'$':['$','dollars','dollar'],'€':['€','euros','euro']}
}
const NEUTRAS={es:lista('nave llega cerca planeta mañana corazón azules hoy miran rojo'),en:lista('ship arrives near planet blue hearts today looks bright')}
// Las que rodean o cambian una cantidad, y trozos sueltos que no deberían estar.
const RUIDO={es:[...lista('y de a en menos cada la año ano años punto coma medio media tercios docenas por hora mil millones millón cien ciento uno un una veintiuno cuadrados bajo cero pico'),'dos-mil','40%','3.000','1,5','2MW'],
  en:[...lista('and of to in minus every the year years point half thirds dozen per hour thousand million hundred a one once ten squared below zero odd out'),'two-thousand','40%','3,000','1.5','2MW']}
const DE_FRASE=['!','?','...'], SIGNOS=[...DE_FRASE,...DE_FRASE,'-','–','−','%','°','&','+','x','/']
const MULTIPLOS={es:[[1e12,'billon','billones'],[1e6,'millon','millones'],[1e3,'mil','mil']],en:[[1e12,'trillion','trillion'],[1e9,'billion','billion'],[1e6,'million','million'],[1e3,'thousand','thousand']]}

// El comprobador. Una palabra vale con cualquier mayúscula y sin tildes; un símbolo, no.
const sinTildes=t=>t.replace(/[áéíóúü]/gi,c=>c.normalize('NFD')[0])
const baja=t=>sinTildes(t).toLowerCase()
// Las que valen con cualquier mayúscula aunque sean cortas y sigan a un número.
const CORTAS=lista('a x °c °f km kg cm w kw gw tw kwh gwh twh hz khz ghz v kv j kj n kn l cl dl ft lb lbs mph rpm min p dr mr mrs sr tv vs y o de del al el la los las un uno una dos mil en con por sin que se es día mes año vez of to in on at by or and the for per one two six ten day')
const PALABRAS=new Set([...CORTAS,...[...['es','en'].flatMap(id=>[...NEUTRAS[id],...RUIDO[id],...CHICOS[id],...DECENAS[id],...MULTIPLOS[id].flatMap(m=>m.slice(1)),...Object.values(UNIDADES[id]).flat().flatMap(lista)]),
  ...CIENTOS,...lista('veintiún veintiuna hundred negative')].filter(p=>/^\p{L}{2,}$/u.test(p) && !/^m?(?:mw|miu)$/i.test(p))].map(baja))
const sinBordes=p=>p.replace(/^[¿¡"'“”‘’«([]+|[.,;:!?…"'“”’»)\]]+$/g,'')||p
const plana=p=>{
  const t=sinTildes(sinBordes(p))
  return t.toLowerCase().split('-').every(q=>PALABRAS.has(q)) ? t.toLowerCase() : t
}
const redondo=n=>Number(n.toPrecision(15))
// El valor de unas cifras en el idioma del guion. «3.000» es tres mil o tres según cuál.
function deCifras(t,idioma) {
  const [m,c]=idioma==='es' ? ['\\.',','] : [',','\\.'], partida=new RegExp('^\\d{1,3}(?:'+m+'\\d{3})+(?:'+c+'\\d+)?$')
  if (partida.test(t)) return Number(t.replace(new RegExp(m,'g'),'').replace(',','.'))
  if (/^\d+(?:[.,]\d+)?$/.test(t)) return Number(t.replace(',','.'))
}
// El valor de un entero dicho en palabras, o nada si sobra o falta una.
function deLetras(p,idioma) {
  const en=idioma==='en'
  if (!p.length) return
  for (const [vale,uno,varios] of MULTIPLOS[idioma]) {
    const i=p.findLastIndex(q=>q===uno || q===varios)
    if (i<0) continue
    const antes=i ? en && i===1 && p[0]==='a' ? 1 : deLetras(p.slice(0,i),idioma) : en || vale>1e3 ? undefined : 1
    const cola=p.slice(i+1), y=en && cola[0]==='and', sigue=cola.length ? deLetras(cola.slice(+y),idioma) : 0
    return antes>0 && antes<(vale===1e3 ? 1e3 : 1e6) && sigue<(y ? 100 : vale) && (sigue>0 || !cola.length) ? antes*vale+sigue : undefined
  }
  if (en) {
    const i=p.indexOf('hundred')
    if (i>0) {
      const antes=i===1 && p[0]==='a' ? 1 : deLetras(p.slice(0,i),idioma), cola=p.slice(i+1), sigue=cola.length ? deLetras(cola.slice(+(cola[0]==='and')),idioma) : 0
      return antes<100 && antes%10 && (sigue>0 && sigue<100 && antes<10 || !cola.length) ? antes*100+sigue : undefined
    }
  } else if (p[0]==='cien') return p.length===1 ? 100 : undefined
  else {
    const i=CIENTOS.findIndex(c=>c===p[0] || c.replace(/os$/,'as')===p[0])
    if (i>=0) { const sigue=p.length>1 ? deLetras(p.slice(1),idioma) : 0; return sigue<100 ? (i+1)*100+sigue : undefined }
  }
  const chico=q=>CHICOS[idioma].findIndex(c=>baja(c)===(en ? q : q.replace(/^(veinti)?una?$/,'$1uno'))), decena=q=>DECENAS[idioma].indexOf(q)
  const de=q=>(decena(q)+(en ? 2 : 3))*10, unidad=n=>n>0 && n<10
  const q=en ? p.flatMap(t=>/^\w+ty-\w+$/.test(t) ? t.split('-') : [t]) : p
  if (q.length===1) return decena(q[0])>=0 ? de(q[0]) : chico(q[0])>=0 ? chico(q[0]) : undefined
  if (decena(q[0])>=0 && (en || q[1]==='y') && q.length===(en ? 2 : 3) && unidad(chico(q.at(-1)))) return de(q[0])+chico(q.at(-1))
  // Un año en inglés: dos números de dos cifras.
  if (en) for (let i=1;i<p.length;i++) {
    const [a,b]=[p.slice(0,i),p.slice(i)].map(t=>t.length<3 ? deLetras(t,idioma) : undefined)
    if (a>9 && a<100 && b>9 && b<100) return a*100+b
  }
}
function valorDe(p,idioma) {
  if (!p.length) return
  const signo=/^[-−](?=\d)/.test(p[0]), menos=(idioma==='es' ? ['menos'] : ['minus','negative']).includes(p[0])
  if (signo || menos) { const n=valorDe(menos ? p.slice(1) : [p[0].slice(1),...p.slice(1)],idioma); return n>0 ? -n : undefined }
  const c=deCifras(p[0],idioma)
  if (c!==undefined) {
    const vale=p.length===1 ? 1 : p.length===2 ? MULTIPLOS[idioma].find(m=>m.includes(p[1]))?.[0] : p.slice(1).join(' ')===(idioma==='es' ? 'mil millones' : 'thousand million') ? 1e9 : undefined
    return vale && redondo(c*vale)
  }
  const i=p.findIndex(q=>(idioma==='es' ? ['coma','punto'] : ['point']).includes(q))
  if (i<0) return deLetras(p,idioma)
  // «Uno coma cinco millones».
  const grande=p.length>i+2 && MULTIPLOS[idioma].find(m=>m.includes(p.at(-1)))?.[0], cola=p.slice(i+1,grande ? -1 : undefined), entera=deLetras(p.slice(0,i),idioma)
  const digitos=cola.map(q=>CHICOS[idioma].findIndex((d,n)=>n<10 && baja(d)===q)), junta=deLetras(cola,idioma)
  const parte=cola.length && digitos.every(d=>d>=0) ? digitos.join('') : junta>9 ? String(junta) : undefined
  return entera===undefined || parte===undefined ? undefined : redondo(Number(entera+'.'+parte)*(grande||1))
}
const agrupar=(digitos,idioma)=>digitos.replace(/\B(?=(\d{3})+$)/g,idioma==='es' ? '.' : ',')
// Si unas palabras dicen justo esa cantidad: el valor y después su unidad, si tiene.
function esCantidad(palabras,{valor,digitos,unidad},idioma) {
  const [,signo,moneda='',n,pegada='']=/^([-−]?)([$€]?)([-−]?\d[\d.,]*?)([%°$€\p{L}].*)?$/u.exec(sinBordes(palabras[0]))??[]
  const p=(n ? [signo+n,...(pegada ? [pegada] : []),...palabras.slice(1),...(moneda ? [moneda] : [])] : /^[$€]$/.test(palabras[0]) ? [...palabras.slice(1),palabras[0]] : palabras).map(plana)
  return (unidad ? UNIDADES[idioma][unidad]??[unidad] : ['']).some(dicho=>{
    const u=dicho ? lista(dicho).map(plana) : [], corte=p.length-u.length
    if (corte<1 || u.some((q,i)=>p[corte+i]!==q)) return false
    const num=p.slice(0,corte), grande=/llon(?:es)?$|llion$/.test(num.at(-2)??'') && num.at(-1)===(idioma==='es' ? 'de' : 'of')
    // Un número enorme no entra en un Number: vale solo con las mismas cifras.
    if (digitos) return num.length===1 && [digitos,agrupar(digitos,idioma)].includes(num[0])
    return valorDe(grande && u.length ? num.slice(0,-1) : num,idioma)===valor
  })
}
// Lo mismo, una o más veces seguidas y sin una pausa en el medio de ninguna.
const soloCantidad=(dichas,c,idioma)=>!dichas.length || dichas.some((d,i)=>!dichas.slice(0,i).some(q=>q.corte) &&
  esCantidad(dichas.slice(0,i+1).map(q=>q.palabra),c,idioma) && soloCantidad(dichas.slice(i+1),c,idioma))
// Si lo dicho está en el título, seguido y en orden. Una cantidad no tiene pausas adentro.
// Un signo suelto del título, como «/», se puede no decir.
function enTitulo(dichas,piezas,idioma) {
  const escritas=piezas.flatMap(z=>lista(z.texto).map((texto,i,todas)=>({texto,...(i===0 && z.cantidad && {cantidad:z.cantidad,largo:todas.length})})))
  // Los números del ruido, como «3.000» o «40%», también son cantidades.
  for (const e of escritas) {
    const [,n,unidad]=/^(\d[\d.,]*)(%|MW)?$/.exec(e.texto)??[]
    if (n && !e.cantidad && deCifras(n,idioma)!==undefined) Object.assign(e,{cantidad:{valor:deCifras(n,idioma),unidad},largo:1})
  }
  // Una unidad suelta que cayó justo después de un número sin unidad es la suya.
  escritas.forEach((e,t)=>{ if (e.cantidad && !e.cantidad.unidad && UNIDADES[idioma][escritas[t+1]?.texto]) Object.assign(e,{cantidad:{...e.cantidad,unidad:escritas[t+1].texto},largo:2}) })
  // Lejos de un número, o después de «un», que también es un artículo, «MIU» y «miu» son una palabra. «mIU», con esa mezcla, siempre es un símbolo.
  const numero=t=>t>=0 && (/\d/.test(escritas[t].texto) || !/^(?:un[oa]?|one)$/i.test(escritas[t].texto) && deLetras([plana(escritas[t].texto)],idioma)!==undefined)
  const suelta=p=>/^(?:\p{Lu}?\p{Ll}{0,2}|\p{Lu}{2,3}|\p{Ll}{3})$/u.test(sinBordes(p)) ? sinBordes(p).toLowerCase() : plana(p)
  const misma=(p,t)=>plana(p)===plana(escritas[t].texto) || !numero(t-1) && suelta(p)===suelta(escritas[t].texto)
  // «$5 °» se puede decir «cinco dólares grados»: el signo que sigue a una cantidad, por su nombre.
  const signo=(i,t)=>/\d/.test(escritas[t-1]?.texto) ? ({'°':['grados','degrees'],'%':UNIDADES[idioma]['%']}[escritas[t].texto]??[]).map(lista).filter(d=>d.every((q,j)=>plana(dichas[i+j]?.palabra??'')===plana(q))) : []
  const seguir=(i,t)=>i===dichas.length || t<escritas.length && (misma(dichas[i].palabra,t) && seguir(i+1,t+1) ||
    signo(i,t).some(d=>seguir(i+d.length,t+1)) ||
    i>0 && !/[\p{L}\p{N}%°$€]/u.test(escritas[t].texto) && seguir(i,t+1) ||
    [[escritas[t].cantidad,escritas[t].largo],[escritas[t].cantidad && {...escritas[t].cantidad,unidad:undefined},1]].some(([c,largo])=>{
      for (let k=i+1;c && k<=dichas.length && (k===i+1 || !dichas[k-2].corte);k++)
        if (esCantidad(dichas.slice(i,k).map(d=>d.palabra),c,idioma) && seguir(k,t+largo)) return true
      return false
    }))
  return escritas.some((_,t)=>seguir(0,t))
}

// El generador. Una cantidad al azar, cómo se escribe y cómo se dice.
function mundo(azar,idioma) {
  const uno=l=>l[azar(l.length)], unidades=Object.keys(UNIDADES[idioma])
  // Un símbolo inventado, de una a tres letras, y el mismo con otras mayúsculas.
  const mayusculas=u=>[...u].map(l=>azar(2) ? l.toUpperCase() : l.toLowerCase()).join('')
  const inventar=()=>{
    const u=mayusculas(Array.from({length:azar(3)+1},()=>uno('abcdefghijklmnopqrstuvwxyz')).join(''))
    return PALABRAS.has(u.toLowerCase()) || unidades.some(o=>baja(o)===u.toLowerCase()) ? inventar() : u
  }
  const cantidad=()=>{
    const unidad=azar(4) ? azar(4) ? uno(unidades) : inventar() : undefined
    // De 16 a 18 cifras, la mitad casi redondo.
    if (!azar(8)) return {digitos:String(azar(9)+1)+(azar(2) ? '0'.repeat(15+azar(3)) : Array.from({length:15+azar(3)},()=>azar(10)).join('')).slice(1)+azar(10),unidad}
    const decimales=uno([0,0,0,0,1,2]), n=azar(uno([10,30,100,1000,10000,1e6]))*uno([1,1,1,1000])+(decimales ? (azar(10**decimales-1)+1)/10**decimales : 0)
    return {valor:redondo(azar(8) ? n : -n)||2,decimales,unidad}
  }
  const enCifras=({valor,decimales,digitos})=>digitos ? azar(2) ? digitos : agrupar(digitos,idioma) : azar(3) ? cifra(valor,decimales,idioma) : String(valor).replace('.',idioma==='es' ? ',' : '.')
  const escribir=c=>'$€'.includes(c.unidad??' ') ? c.unidad+enCifras(c) : enCifras(c)+(c.unidad ? (c.unidad==='%' && azar(2) ? '' : ' ')+c.unidad : '')
  // Con tal cual, algo que el motor tiene que reconocer.
  const decir=(c,talCual)=>{
    const inventada=c.unidad && !UNIDADES[idioma][c.unidad]
    if (!azar(3) || talCual && c.digitos) return inventada && azar(2) ? enCifras(c)+c.unidad : escribir(c)
    const [entera,parte]=String(Math.abs(c.valor??Number(c.digitos))).split('.')
    const n=(c.valor<0 ? {es:'menos ',en:'minus '}[idioma] : '')+enPalabras(Number(entera),idioma)+(parte ? {es:' coma ',en:' point '}[idioma]+[...parte].map(d=>CHICOS[idioma][d]).join(' ') : '')
    const u=c.unidad && uno((UNIDADES[idioma][c.unidad]??[c.unidad]).filter(d=>/\p{L}/u.test(d)))
    return n+(u ? (/ll(?:ón|ones|ion)$/.test(n) ? {es:' de ',en:' of '}[idioma] : ' ')+u : '')
  }
  const cruzar=c=>uno([c.unidad ? {...c,unidad:mayusculas(c.unidad)} : cantidad(),c.digitos ? {...c,digitos:c.digitos.slice(0,-1)+azar(10)} : {...c,valor:uno([c.valor*1000,c.valor*10,c.valor+1,-c.valor,Math.trunc(c.valor/10)||7]),decimales:c.decimales},{...c,unidad:uno(unidades)},{...cantidad(),unidad:c.unidad}])
  const suelta=()=>uno([NEUTRAS[idioma],NEUTRAS[idioma],RUIDO[idioma],SIGNOS,CHICOS[idioma],DECENAS[idioma],[...unidades,...Object.values(UNIDADES[idioma]).flat()]].map(uno))
  // Un cambio cualquiera en lo que se dice.
  function romper(p) {
    const i=azar(p.length), otra=[...p]
    // Una que tenga eso, si hay.
    const con=r=>uno([...p.keys()].filter(k=>r.test(p[k].normalize('NFD')))) ?? i
    const cambio=uno([()=>otra.splice(i,0,uno(SIGNOS)),()=>{otra[i]=uno(['-','−','¿','+'])+p[i]},()=>{otra[i]=p[i].toUpperCase()},()=>{otra[i]=p[i].toLowerCase()},
      ()=>{otra[i]=[...p[i]].map(c=>azar(2) ? c.toUpperCase() : c.toLowerCase()).join('')},()=>otra.splice(i,1),()=>otra.splice(i,0,...lista(suelta())),()=>otra.splice(i,1,...lista(suelta())),
      ()=>otra.splice(i,2,...p.slice(i,i+2).reverse()),()=>otra.splice(i,2,p.slice(i,i+2).join('-')),()=>{const k=con(/\p{M}/u); otra[k]=p[k].normalize('NFD').replace(/\p{M}/gu,'')},()=>{otra[con(/^[^\p{L}\p{N}]+$/u)]=uno(SIGNOS)},()=>otra.splice(i,0,p[i]),()=>{otra[i]=p[i]+uno(['.',',','%','º','!',':'])},()=>{const k=con(/^\p{L}{1,3}$/u); otra[k]=mayusculas(p[k])}])
    cambio()
    return otra.length ? otra : p
  }
  return {uno,cantidad,escribir,decir,cruzar,suelta,romper}
}

function textos(clase,cuantos,semilla,idioma) {
  const azar=sortear(semilla), {uno,cantidad,escribir,decir,cruzar,suelta,romper}=mundo(azar,idioma), neutra=()=>uno(NEUTRAS[idioma])
  return Array.from({length:cuantos},()=>{
    const piezas=clase==='dato' ? [{cantidad:cantidad()}] : Array.from({length:azar(4)+1},()=>azar(2) ? {cantidad:cantidad()} : {texto:uno([neutra,neutra,neutra,suelta,()=>uno(SIGNOS)])()})
    for (const z of piezas) z.texto??=escribir(z.cantidad)
    if (clase==='titulo' && !azar(6)) for (const z of piezas) if (!z.cantidad) z.texto=z.texto.toUpperCase()
    const tipo=azar(3), sana=!tipo, bien=z=>z.cantidad ? decir(z.cantidad,sana) : z.texto
    const cruzada=tipo===1 && azar(2) ? uno(piezas.filter(z=>z.cantidad)) : undefined, una=z=>z===cruzada ? decir(cruzar(z.cantidad)) : bien(z)
    // Un tercio dice justo lo que se ve; otro, lo mismo con un solo cambio, en
    // una palabra o en una cantidad; el resto, cualquier cosa.
    let dichas
    if (tipo<2) dichas=clase==='dato' ? [neutra(),neutra(),una(piezas[0]),neutra()] : piezas.map(una)
    else {
      dichas=clase==='titulo' && azar(3) ? piezas.map(bien) : []
      for (let i=azar(4)+1;i--;) dichas.splice(azar(dichas.length+1),0,uno([()=>bien(uno(piezas)),()=>{const c=uno(piezas).cantidad; return c ? decir(cruzar(c)) : suelta()},neutra,suelta])())
    }
    let palabras=dichas.join(' ').split(' ')
    for (let i=cruzada ? 0 : tipo<2 ? tipo : azar(3);i--;) palabras=romper(palabras)
    // Cuándo se dice cada una, con pausas, cambios de toma y entradas de varias palabras.
    let t=azar(4)*PASO, toma=0
    const entradas=[]
    for (let i=0;i<palabras.length;) {
      const n=sana || azar(8) ? 1 : azar(3)+2, largo=3200+azar(9600)
      entradas.push({toma,palabra:palabras.slice(i,i+n).join(' '),inicio:t,fin:t+largo})
      i+=n
      const corte=!sana && !azar(8)
      t+=largo+(corte ? PAUSA+azar(PAUSA) : azar(6) ? 0 : azar(PAUSA))
      if (corte && azar(2) || !sana && !azar(12)) toma++
    }
    return {idioma,clase,piezas,sana,entradas,en:clase==='dato' && !azar(4) ? azar(20)/10 : undefined}
  })
}

// Al componer, los subtítulos ya están: se los lleva de ahí y no dibuja nada, que es lo lento.
class Lista extends Error { constructor(linea) { super(); this.linea=linea } }
const base=leer(), modulos=Object.fromEntries([['dato','dato'],['titulo','imagen']].map(([clase,anim])=>[clase,
  {...MODULOS[anim],componer:{vertical({linea}) { throw new Lista(linea) }}}]))
async function subtitular(casos,idioma,dura) {
  const palabras={}
  const escenas=casos.map(({clase,piezas,entradas,en},i)=>{
    const voz=[], tomas=Map.groupBy(entradas,p=>p.toma)
    for (const [toma,suyas] of tomas) {
      const id='t'+i+'-'+toma, antes=voz.at(-1)?.ultima??0
      palabras[id]=suyas.map(p=>({palabra:p.palabra,inicio:p.inicio-antes,fin:p.fin-antes}))
      voz.push({toma:id,ultima:suyas.at(-1).fin,pausa:0})
    }
    // Hasta un cuadro entero, para que cada escena empiece justo en uno.
    const {ultima}=voz.at(-1), entera=Math.max(Math.ceil(ultima/PASO)+1,Math.ceil((en??0)*48000/PASO)+2)*PASO
    voz.at(-1).pausa=entera-ultima
    const [{cantidad,texto}]=piezas, {valor,decimales,unidad,digitos}=cantidad??{}
    return {id:'e'+i,anim:clase,voz:voz.map(({toma,pausa})=>({toma,pausa})),parametros:clase==='titulo' ? {imagen:'foto',titulo:piezas.map(z=>z.texto).join(' ')} :
      {imagen:'foto',etiqueta:'x',...(digitos ? {valor:texto} : {valor,decimales}),...(unidad && !digitos && {[/^[$€]$/.test(unidad) ? 'prefijo' : 'sufijo']:/^[$€%]$/.test(unidad) ? unidad : ' '+unidad}),...(en!==undefined && {en})}}
  })
  const error=await compilar({...base,idioma,...(dura && {estilo:{titulo:{dura}}}),total:0,escenas,palabras},{salida:salidaDe('vertical',base),modulos}).catch(e=>e)
  if (error instanceof Lista) return error.linea
  throw error
}

for (const clase of ['dato','titulo']) test(clase+': en miles de textos al azar ninguna palabra dicha se pierde',async()=>{
  let podia=0, callo=0
  // Lo que dura el título vale para todo el guion: uno de cada diez con la de fábrica, uno con «escena».
  const azar=sortear(7)
  for (let k=0;k<20;k++) {
    const idioma=['es','en'][k%2], dura=k<2 ? undefined : k<4 ? 'escena' : 0.5+azar(46)/10, tope=dura==='escena' ? Infinity : dura??2
    const casos=textos(clase,200,101+k,idioma), linea=await subtitular(casos,idioma,dura)
    casos.forEach(({piezas,entradas,sana,en=0},i)=>{
      const e=linea.escenas[i], cuadro=t=>e.inicio+Math.round(t/PASO), quedan=new Set(entradas), contexto=()=>JSON.stringify([idioma,dura,piezas.map(z=>z.texto).join(' '),entradas.map(p=>quedan.has(p) ? '['+p.palabra+']' : p.palabra).join(' | ')])
      assert.deepEqual([e.inicio,e.base],i ? [linea.escenas[i-1].fin,e.inicio*PASO] : [0,0])
      // Cada subtítulo tiene, enteras y en orden, las palabras que se dicen mientras dura.
      for (const s of e.subtitulos) {
        const suyas=entradas.filter(p=>p.inicio>=s.muestra-e.base && p.inicio<s.muestra-e.base+s.largo)
        assert.equal(suyas.map(p=>p.palabra).join(' '),s.texto,contexto())
        // Y se ve en los cuadros en que se dicen, sin salir de su escena.
        assert.ok(suyas.every(p=>s.inicio<=cuadro(p.inicio) && s.fin>=cuadro(p.fin)) && s.inicio>=e.inicio && s.fin<=e.fin,'fuera de cuadro '+contexto())
        for (const p of suyas) quedan.delete(p)
      }
      // Las demás tienen que estar escritas en la pantalla cuando se dicen.
      const tramos=[]
      entradas.forEach((p,n)=>{ if (quedan.has(p)) (quedan.has(entradas[n-1]) ? tramos.at(-1) : (tramos.push([]),tramos.at(-1))).push(n) })
      const hasta=e.tiempos?.titulo??e.fin
      // Dura lo que dice el estilo. Solo pasa de ahí, y hasta el doble, si dice entera la frase
      // que suena: todo lo dicho hasta que se va está en él y termina en un corte.
      if (clase==='titulo' && hasta>e.inicio+Math.round(tope*FPS)) {
        const antes=entradas.filter(p=>cuadro(p.inicio)<hasta), ultima=entradas.indexOf(antes.at(-1)), sigue=entradas[ultima+1]
        assert.ok(hasta<=e.inicio+Math.round(2*tope*FPS) && antes.length && antes.every(p=>quedan.has(p)) && cuadro(antes.at(-1).fin)<=hasta &&
          (!sigue || /[.!?…]["'”’»)]*$/.test(antes.at(-1).palabra) || sigue.toma!==antes.at(-1).toma || sigue.inicio-antes.at(-1).fin>=PAUSA),'título de más '+contexto())
      }
      // Del título, al menos la mitad de cada palabra, en cuadros.
      const aTiempo=p=>{
        const a=cuadro(p.inicio), b=cuadro(p.fin)
        return clase==='titulo' ? a<hasta && Math.min(b,hasta)-a>=(b-a)/2 : a>=(e.tiempos?.entra??e.inicio+en*FPS) && b<=(e.tiempos?.sale??e.fin)
      }
      for (const tramo of tramos) {
        const dichas=tramo.flatMap(n=>lista(entradas[n].palabra).map((palabra,j,todas)=>({palabra,
          corte:j===todas.length-1 && entradas[n+1] && (entradas[n+1].toma!==entradas[n].toma || entradas[n+1].inicio-entradas[n].fin>=PAUSA)})))
        assert.ok(tramo.every(n=>aTiempo(entradas[n])),'fuera de tiempo '+contexto())
        assert.ok(clase==='titulo' ? enTitulo(dichas,piezas,idioma) :
          soloCantidad(dichas,piezas[0].cantidad,idioma),contexto())
      }
      // Dicho tal cual y, si es el título, antes de que se vaya.
      if (sana && !en && (clase==='dato' || dura!=='escena' && entradas.at(-1).fin<=tope*48000)) { podia++; callo+=tramos.length>0 }
    })
  }
  // No callar nunca también pasaría lo de arriba.
  assert.ok(callo/podia>0.95 && podia>800,callo+' de '+podia)
})
