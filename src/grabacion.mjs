// La voz grabada: cada toma se decodifica de a partes, se estiman los tiempos de
// sus palabras y se ubica en la señal que se mezcla.
// El método de los tiempos (pausas, reparto por letras, signos) es el de
// ShortForge (cli/lib/cuts.mjs y engine/captions.mjs, Apache-2.0), reescrito.
import { closeSync, openSync, readSync } from 'node:fs'
import { resolve } from 'node:path'
import { error, diagnostico, conjunto, aviso, comprobar } from './errores.mjs'
import { proceso } from './proceso.mjs'
import { huella } from './huella.mjs'
import { separar } from './subtitulos.mjs'
import { leer } from './numeros.mjs'
import { porCuadro, TASA } from './reloj.mjs'

const MAXIMO=3600*TASA
export const TRAMO=TASA/100 // un nivel cada 10 ms
const PAUSA=15 // en tramos: más corto es el cierre de una consonante
const DEBAJO=30 // dB bajo la voz que cuentan como silencio
export const PISO=-60 // dBFS: algo más débil no es voz
const MARGEN=TASA/20 // tras el final detectado de la voz
const CERCA=TASA // habla entre un signo y la pausa que puede tomar
export const FUNDIDO=TASA/200
// Letras por segundo de habla, sin las pausas.
export const RITMO=Object.freeze({minimo:4,maximo:28})

const RETARDO=529 // muestras que agrega un decodificador de MP3

// Lo que FFmpeg deja sin descartar al principio de un MP3 que él mismo escribió
// por debajo de 32 kHz: su etiqueta Info declara RETARDO muestras de menos, 47 en
// lugar de 576. Se reconoce por esa cifra, así que un MP3 de otro programa, o de
// un FFmpeg que la escriba bien, queda como está.
function sobranteMP3(ruta) {
  let fd
  const leer=(desde,largo)=>{
    const b=Buffer.alloc(largo)
    return b.subarray(0,readSync(fd,b,0,largo,desde))
  }
  try {
    fd=openSync(ruta,'r')
    const id3=leer(0,10)
    const salto=id3.length===10 && id3.toString('latin1',0,3)==='ID3'
      ? 10+id3.subarray(6).reduce((n,v)=>n*128+v,0) : 0
    const b=leer(salto,200)
    // Capa III de MPEG-2 o 2.5: las frecuencias de menos de 32 kHz.
    if(b.length<200 || b[0]!==0xff || (b[1]&0xe6)!==0xe2 || (b[1]&0x18)===0x18) return 0
    const mono=b[3]>>6===3
    let i=4+(b[1]&1?0:2)+(mono?9:17)
    if(!['Info','Xing'].includes(b.toString('latin1',i,i+4))) return 0
    const campos=b.readUInt32BE(i+4)
    i+=8+[4,4,100,4].reduce((n,largo,bit)=>n+(campos&1<<bit?largo:0),0)
    return /^Lav[cf]/.test(b.toString('latin1',i,i+4)) && b.readUIntBE(i+21,3)>>12===576-RETARDO ? RETARDO : 0
  } catch {
    // Si no se puede leer, lo informa la decodificación.
    return 0
  } finally {
    if(fd!==undefined) closeSync(fd)
  }
}

// Entrega el audio de un archivo en mono, 48 kHz y coma flotante, de a partes.
export async function decodificar(ruta,config,recibir) {
  let muestras=0
  const sobra=sobranteMP3(ruta)
  await proceso('decodificación',['-v','error','-i','file:'+resolve(ruta),'-map','0:a:0',
    ...(sobra?['-af','atrim=start_sample='+sobra+',asetpts=PTS-STARTPTS']:[]),'-t','3601','-ac','1','-ar',String(TASA),'-c:a','pcm_f32le','-f','f32le','-'],
  {...config,bloque:TRAMO*4,cola:null,recibir(b) {
    const x=new Float32Array(b.buffer,b.byteOffset,b.length/4)
    muestras+=x.length
    if(muestras>MAXIMO) throw error('GRABACION_LARGA')
    recibir(x)
  }})
  return muestras
}

// Los niveles en dB de cada tramo. Solo se guarda un número cada 10 ms.
export function medidor() {
  const niveles=[]
  let suma=0, n=0, muestras=0
  const cerrar=()=>{ niveles.push(10*Math.log10(suma/n||1e-12)); suma=n=0 }
  return {
    recibir(x) {
      for(const v of x) {
        suma+=v*v
        muestras++
        if(++n===TRAMO) cerrar()
      }
    },
    terminar() {
      if(n) cerrar()
      return {niveles,muestras}
    }
  }
}

// En tramos de 10 ms. Un toque desalineado puede ocupar un tramo más.
const TOQUE=6, AISLADO=30

// Buscar desde cada extremo. Varios toques pueden estar cerca entre sí,
// pero hay que encontrar silencio suficiente antes de llegar a la voz.
function extremo(niveles,fuerte,inicio,limite,paso) {
  let borde=inicio, i=inicio
  const dentro=()=>paso>0?i<=limite:i>=limite
  while(dentro()) {
    const golpe=i
    while(dentro() && fuerte(niveles[i])) {
      i+=paso
      if(Math.abs(i-golpe)>TOQUE) return borde
    }
    const silencio=i
    while(dentro() && !fuerte(niveles[i])) i+=paso
    if(Math.abs(i-silencio)>=AISLADO) borde=i
  }
  return borde
}

// Dónde empieza y termina la voz y sus pausas, en muestras. null si es muda.
export function escuchar({niveles,muestras}) {
  const orden=[...niveles].sort((a,b)=>a-b)
  if(!(orden.at(-1)>PISO)) return null
  // La voz sale de los tramos fuertes, así un golpe no la fija. Con muy poca
  // voz en mucho silencio, del más fuerte.
  const alto=orden[Math.floor(orden.length*0.95)]
  const fuerte=v=>v>=(alto>PISO?alto:orden.at(-1))-DEBAJO
  const a=niveles.findIndex(fuerte), b=niveles.findLastIndex(fuerte)
  let primero=extremo(niveles,fuerte,a,b,1), ultimo=extremo(niveles,fuerte,b,a,-1)
  if(primero>ultimo) { primero=a; ultimo=b }
  const pausas=[]
  let desde
  for(let i=primero;i<=ultimo;i++) {
    if(!fuerte(niveles[i])) desde??=i
    else if(desde!==undefined) {
      if(i-desde>=PAUSA) pausas.push([desde*TRAMO,i*TRAMO])
      desde=undefined
    }
  }
  const inicio=primero*TRAMO, fin=Math.min(muestras,(ultimo+1)*TRAMO)
  const oido={inicio,fin,muestras,pausas}
  // Con archivos separados se mantiene el reloj original, incluso si los
  // tiempos escritos abarcan los toques. Silenciar solo los extremos afectados.
  if(primero!==a) oido.desdeVoz=inicio-ANTICIPO
  if(ultimo!==b) oido.hastaVoz=fin+MARGEN
  return oido
}

// Lo que pesa cada palabra: sus letras, con los números y las unidades como se leen en el
// idioma del guion. Las cifras que quedan, como «²», cuentan tres letras. Nada pesa cero.
const letras=(palabras,idioma='es')=>palabras.map((p,i)=>Math.max(1,
  (['es','en'].includes(idioma) ? leer(p,idioma,/\d[)\]"'”’»]*$/.test(palabras[i-1]??'')) : p)
    .replace(/\p{N}/gu,'xxx').replace(/[^\p{L}]/gu,'').length))
const MARCA=/[.;:!?,…]["'»”’)]*$/

// Empareja signos y pausas, ambos en orden: tantos como caigan a menos de CERCA
// y, entre esos, los más cercanos.
function emparejar(signos,pausas) {
  const mejor=(a,b)=>a.pares.length!==b.pares.length ? a.pares.length>b.pares.length : a.error<b.error
  let fila=Array.from({length:pausas.length+1},()=>({pares:[],error:0}))
  for(const signo of signos) {
    const sigue=[fila[0]]
    pausas.forEach((dicho,j)=>{
      let elegido=mejor(fila[j+1],sigue[j]) ? fila[j+1] : sigue[j]
      const lejos=Math.abs(dicho-signo.esperado)
      const toma={pares:[...fila[j].pares,{letras:signo.letras,dicho}],error:fila[j].error+lejos}
      if(lejos<=CERCA && mejor(toma,elegido)) elegido=toma
      sigue.push(elegido)
    })
    fila=sigue
  }
  return fila.at(-1).pares
}

// Los tiempos estimados de las palabras de una frase, en muestras de la toma.
// Solo se reparte el tiempo hablado.
export function estimar(frase,{inicio,fin,muestras,pausas},idioma) {
  const tramos=[]
  let desde=inicio
  for(const [a,b] of pausas) { tramos.push([desde,a]); desde=b }
  tramos.push([desde,fin])
  let total=0
  const finales=tramos.map(([a,b])=>total+=b-a)
  // La muestra donde van s muestras habladas. Justo en una pausa, una palabra
  // empieza después de ella y termina antes.
  const reloj=(s,empieza)=>{
    for(const [a,b] of tramos) {
      if(empieza ? s<b-a : s<=b-a) return a+s
      s-=b-a
    }
    return fin
  }
  const palabras=separar(frase.normalize('NFC'))
  const pesos=letras(palabras,idioma), todas=pesos.reduce((s,n)=>s+n,0)
  let van=0
  const acumuladas=pesos.map(n=>van+=n)
  const signos=palabras.slice(0,-1).flatMap((p,i)=>
    MARCA.test(p) ? [{letras:acumuladas[i],esperado:total*acumuladas[i]/todas}] : [])
  const sabidos=[{letras:0,dicho:0},...emparejar(signos,finales.slice(0,-1)),{letras:todas,dicho:total}]
  const dicho=n=>{
    const k=sabidos.findIndex((s,i)=>i && s.letras>=n)
    const a=sabidos[k-1], b=sabidos[k]
    return a.dicho+(b.dicho-a.dicho)*(n-a.letras)/(b.letras-a.letras)
  }
  let anterior=0
  return palabras.map((palabra,i)=>{
    const inicio=Math.max(anterior,Math.round(reloj(dicho(acumuladas[i]-pesos[i]),true)))
    let final=Math.round(reloj(dicho(acumuladas[i]),false))
    if(i===palabras.length-1) final=Math.min(muestras,fin+MARGEN)
    anterior=Math.max(inicio+1,final)
    return {palabra,inicio,fin:anterior}
  })
}

// Hasta cuánto después de que vuelve la voz se corrige un comienzo dado: 0,3 s. Los
// alineadores medidos atrasaron hasta 0,25 s la palabra que sigue a una pausa.
const ATRASO=0.3*TASA
// Lo que puede diferir un tiempo exacto de lo que se oye. El sonido débil que abre o
// cierra una palabra cuenta como silencio, así que hacia la pausa puede faltar más.
const EXACTO=MARGEN, DEBIL=PAUSA*TRAMO
// Una entrada que se dice con varias palabras puede tener una pausa adentro.
const varias=p=>separar(p).length>1 || /\p{N}/u.test(p)

// Los tiempos dados de una toma, con la palabra que sigue a cada pausa puesta donde se
// oye volver la voz y el final de la anterior donde se calla. Los demás no se tocan.
export function corregir(palabras,{inicio,pausas}) {
  const lista=palabras.map(p=>({...p}))
  for(const [a,b] of [...(inicio>=DEBIL?[[0,inicio]]:[]),...pausas]) {
    // La primera que empieza en la pausa o después. Una que la cruza es del lado en el
    // que tiene más sonido.
    const k=palabras.findIndex(p=>p.inicio>=a || (!varias(p.palabra) && p.fin-b>a-p.inicio))
    if(k<0) continue
    const anterior=palabras[k-1], atraso=palabras[k].inicio-b
    if(atraso>ATRASO || (anterior?.fin>b+EXACTO && varias(anterior.palabra))) continue
    if(lista[k-1]?.fin>a+DEBIL) lista[k-1].fin=a
    // Con dos pausas seguidas antes de la misma palabra decide la última.
    const lejos=(atraso>EXACTO || atraso<-DEBIL) && palabras[k].fin>=b+EXACTO
    lista[k].inicio=lejos?b:palabras[k].inicio
  }
  return lista
}

export const ritmo=(frase,{inicio,fin,pausas},idioma)=>
  letras(separar(frase.normalize('NFC')),idioma).reduce((s,n)=>s+n,0)*TASA/pausas.reduce((n,[a,b])=>n-(b-a),fin-inicio)

const MIN_PAUSA=0.8*TASA, PROPORCION=0.8, ANTICIPO=0.2*TASA
const FACTOR=1.8, FACTOR_BREVE=3, BREVE=2
const VENTAJA=4, DESVIO_MAXIMO=0.20
const duracion=([a,b])=>b-a
const hablado=o=>o.fin-o.inicio-o.pausas.reduce((s,p)=>s+duracion(p),0)

// Partir en los silencios elegidos. Los demás quedan dentro de su toma.
function partir({inicio,fin,muestras,pausas},elegidas) {
  const cortes=[]
  let internas=[]
  function cerrar(hasta,limite) {
    const desde=Math.max(0,inicio-ANTICIPO)
    const oido={inicio:inicio-desde,fin:hasta-desde,muestras:Math.min(limite,hasta+MARGEN)-desde,
      pausas:internas.map(([a,b])=>[a-desde,b-desde])}
    cortes.push({desde,oido})
    internas=[]
  }
  for(const p of pausas) {
    if(!elegidas.has(p)) internas.push(p)
    else { cerrar(p[0],p[0]+MARGEN); inicio=p[1] }
  }
  cerrar(fin,muestras)
  return cortes
}

// Probar cada lugar posible para una unión, pausa interna o repetición.
// Comparar duraciones en escala logarítmica para pesar igual ambos sentidos.
function localizar(pesos,tiempos) {
  const diferencia=tiempos.length-pesos.length
  if(Math.abs(diferencia)!==1) return {indices:[]}
  const opciones=[]
  for(let i=0;i<Math.min(tiempos.length,pesos.length);i++) {
    for(const repetir of diferencia>0?[false,true]:[false]) {
      const p=pesos.slice(), t=tiempos.slice()
      if(diferencia<0) p.splice(i,2,p[i]+p[i+1])
      else if(repetir) p.splice(i,0,p[i])
      else t.splice(i,2,t[i]+t[i+1])
      const ratios=p.map((n,j)=>Math.log(t[j]/n))
      const media=ratios.reduce((a,b)=>a+b)/ratios.length
      opciones.push({i,error:ratios.reduce((s,r)=>s+(r-media)**2,0)})
    }
  }
  opciones.sort((a,b)=>a.error-b.error)
  const indices=[...new Set(opciones.map(o=>o.i))].slice(0,3)
  const otra=opciones.find(o=>o.i!==indices[0])
  return {indices,segura:!otra || otra.error>opciones[0].error*VENTAJA}
}

// frases: [{toma,frase}, ...] en orden. Cada oido es relativo a desde.
export function separarGrabacion(frases,oido,idioma) {
  const n=frases.length, orden=[...oido.pausas].sort((a,b)=>duracion(b)-duracion(a))
  const largas=orden.filter(p=>duracion(p)>=MIN_PAUSA)
  const palabras=frases.map(f=>separar(f.frase.normalize('NFC')))
  const pesos=palabras.map(ps=>letras(ps,idioma).reduce((s,n)=>s+n,0))
  const dudosa=(encontradas,lugares=[])=>({
    falla:diagnostico('CORTES_DUDOSOS',{esperadas:n,encontradas,lugares})})
  const inicio=i=>palabras[i].slice(0,4).join(' ')
  const lugar=(i,cortes)=>({numero:i+1,toma:frases[i].toma,comienzo:inicio(i),
    segundo:((cortes[i].desde+cortes[i].oido.inicio)/TASA).toFixed(2)})
  if(!n) return {falla:diagnostico('GRABACION_SIN_FRASES')}
  if(n===1) return {cortes:partir(oido,new Set())}
  const ultima=orden[n-2], siguiente=orden[n-1]
  if(largas.length<n-1 || (siguiente && duracion(siguiente)>PROPORCION*duracion(ultima))) {
    // Si la pausa competidora apenas baja de 0,8 s también hay que revisarla.
    if(largas.length===n-1) largas.push(siguiente)
    const cortes=partir(oido,new Set(largas))
    const {indices,segura}=localizar(pesos,cortes.map(c=>hablado(c.oido)))
    const lugares=indices.map(i=>lugar(i,cortes))
    if(!segura) return dudosa(cortes.length,lugares)
    const j=indices[0]+1
    return {falla:cortes.length<n
      ?diagnostico('FRASES_JUNTAS',{...lugares[0],numeroSiguiente:j+1,siguiente:frases[j].toma,otra:inicio(j)})
      :diagnostico('FRASE_PARTIDA',lugares[0])}
  }
  const cortes=partir(oido,new Set(orden.slice(0,n-1)))
  const porLetra=hablado(oido)/pesos.reduce((a,b)=>a+b)
  const locales=cortes.map((c,i)=>hablado(c.oido)/pesos[i])
  const fuera=locales.some((local,i)=>{
    const factor=palabras[i].length<=BREVE?FACTOR_BREVE:FACTOR
    return local>porLetra*factor || local*factor<porLetra
  })
  const largasLog=locales.filter((_,i)=>palabras[i].length>BREVE).map(Math.log)
  const promedio=xs=>xs.length?xs.reduce((a,b)=>a+b)/xs.length:0
  const media=promedio(largasLog)
  const desvio=Math.sqrt(promedio(largasLog.map(x=>(x-media)**2)))
  if(!fuera && desvio<=DESVIO_MAXIMO) return {cortes}
  const indices=locales.map((_,i)=>i).filter(i=>fuera || palabras[i].length>BREVE)
  indices.sort((a,b)=>locales[a]-locales[b])
  return {falla:diagnostico('RITMOS_DISTINTOS',{
    lenta:lugar(indices.at(-1),cortes),rapida:lugar(indices[0],cortes)})}
}

async function escucharArchivo(toma,ruta,config,numero) {
  const ilegible=()=>diagnostico('GRABACION_ILEGIBLE',{toma,numero})
  let sha256
  try { sha256=await huella(ruta) }
  catch(e) {
    if(!['ENOENT','EISDIR','EACCES','EPERM'].includes(e.code)) throw e
    return {falla:ilegible()}
  }
  const medida=medidor()
  let finita=true
  try {
    await decodificar(ruta,config,x=>{
      finita&&=x.every(Number.isFinite)
      medida.recibir(x)
    })
  } catch(e) {
    if(e.codigo==='PROCESO_FALLIDO') return {falla:ilegible()}
    if(e.codigo==='GRABACION_LARGA') return {falla:diagnostico('GRABACION_LARGA',{toma,numero})}
    throw e
  }
  const {niveles,muestras}=medida.terminar()
  if(!muestras || !finita) return {falla:ilegible()}
  const oido=escuchar({niveles,muestras})
  return oido ? {sha256,oido} : {falla:diagnostico('GRABACION_MUDA',{toma,numero})}
}

// What errors call the only recording, when the command gives a name that is not voz.
export const recordingName=Symbol('recording')

// Comprueba las grabaciones de un guion ya validado contra su esquema y completa
// las palabras que no estén escritas.
export async function preparar(guion,palabras,voces,{alAvisar,grabacion,...config}) {
  const frases=new Map()
  for(const e of guion.escenas) for(const {toma,frase} of e.voz) if(!frases.has(toma)) frases.set(toma,frase)
  const numeros=new Map([...frases.keys()].map((t,i)=>[t,i+1]))
  let unica
  if(grabacion!==undefined) {
    for(const toma of frases.keys())
      if(Object.hasOwn(palabras,toma)) throw error('TIEMPOS_SIN_ORIGEN',{toma,numero:numeros.get(toma)})
    const ruta=resolve(grabacion)
    const {falla,sha256,oido}=await escucharArchivo(config[recordingName]??'voz',ruta,config)
    if(falla) throw conjunto([falla])
    const lista=Array.from(frases,([toma,frase])=>({toma,frase}))
    const resultado=separarGrabacion(lista,oido,guion.idioma)
    if(resultado.falla) throw conjunto([resultado.falla])
    unica=new Map(lista.map(({toma},i)=>[toma,{...resultado.cortes[i],sha256,ruta}]))
  } else {
    const faltan=[...frases.keys()].filter(t=>!Object.hasOwn(voces,t))
    if(faltan.length) throw conjunto([diagnostico('GRABACION_FALTA',{faltan,numeros:faltan.map(t=>numeros.get(t))})])
    for(const toma of Object.keys(voces))
      if(!frases.has(toma)) await alAvisar?.(aviso('GRABACION_SIN_USO',{toma}))
  }
  const errores=[], listas={}, grabadas={}
  for(const [toma,frase] of frases) {
    comprobar(config.signal)
    const numero=numeros.get(toma)
    const corte=unica?.get(toma)
    const ruta=corte?.ruta??resolve(voces[toma])
    const {falla,sha256,oido,desde}=corte??await escucharArchivo(toma,ruta,config,numero)
    if(falla) { errores.push(falla); continue }
    grabadas[toma]={numero,ruta,sha256,muestras:oido.hastaVoz??oido.muestras,desde,omitir:oido.desdeVoz}
    if(!Object.hasOwn(palabras,toma)) listas[toma]=estimar(frase,oido,guion.idioma)
    else {
      const fin=palabras[toma].at(-1).fin
      if(fin<oido.fin-MARGEN || fin>oido.muestras)
        errores.push(diagnostico('TIEMPOS_GRABACION',{toma,numero}))
      listas[toma]=corregir(palabras[toma],oido)
    }
    const letrasPorSegundo=ritmo(frase,oido,guion.idioma)
    if(!(letrasPorSegundo>=RITMO.minimo && letrasPorSegundo<=RITMO.maximo))
      await alAvisar?.(aviso('RITMO_DUDOSO',{toma,numero,ritmo:letrasPorSegundo.toFixed(1),...RITMO}))
  }
  if(errores.length) throw conjunto(errores)
  return {palabras:{...palabras,...listas},grabadas}
}

// La señal que se mezcla: silencio y cada toma en su muestra, con un fundido
// corto en los cortes.
export async function senal(l,grabadas,config) {
  const audio=new Float32Array(l.cuadros*porCuadro(l.fps))
  const archivos=new Map()
  for(const e of l.escenas) for(const {toma,muestra,largo} of e.voz) {
    const {ruta,sha256,muestras,desde=0,omitir=0}=grabadas[toma]
    if(!archivos.has(ruta)) archivos.set(ruta,[])
    archivos.get(ruta).push({toma,sha256,desde,muestra,omitir,n:Math.min(largo,muestras,audio.length-muestra)})
  }
  for(const [ruta,usos] of archivos) {
    usos.sort((a,b)=>a.desde-b.desde)
    const intacta=async()=>{
      const actual=await huella(ruta).catch(()=>null)
      for(const {toma,sha256} of usos)
        if(actual!==sha256) throw error('GRABACION_MODIFICADA',{toma,numero:grabadas[toma].numero})
    }
    await intacta()
    let i=0, primero=0
    await decodificar(ruta,config,x=>{
      for(let j=primero;j<usos.length && usos[j].desde<i+x.length;j++) {
        const {desde,muestra,n,omitir}=usos[j]
        const fin=Math.min(n,i+x.length-desde)
        for(let k=Math.max(omitir,i-desde);k<fin;k++)
          audio[muestra+k]=x[desde+k-i]*Math.min(1,k/FUNDIDO,(n-1-k)/FUNDIDO)
        if(fin===n && j===primero) primero++
      }
      i+=x.length
    })
    await intacta()
  }
  return Buffer.from(audio.buffer)
}
