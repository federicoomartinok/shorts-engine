import { error, diagnostico, esquema } from './errores.mjs'
// Los módulos de animación: qué tiene que cumplir uno para registrarse y cómo
// se validan y resuelven sus parámetros. Acá no se nombra ningún módulo.
import Ajv from 'ajv/dist/2020.js'
import { ancla, ayudaAncla } from './subtitulos.mjs'

const fin = /^fin(?:-\d+(?:\.\d+)?)?$/
const esAncla = v => typeof v==='number' ? v>=0 : typeof v==='string' && (ancla.test(v) || fin.test(v))

// La palabra propia de los esquemas: marca un instante. La forma la controla el
// núcleo y el módulo no repite el patrón.
export function conAnclas(ajv) {
  return ajv.addKeyword({keyword:'ancla',metaSchema:{const:true},errors:false,
    error:{message:'must be un ancla: segundos, @palabra o fin'},
    validate:(_,v)=>esAncla(v)})
}

// Solo recorre properties e items: un ancla en otro lado no se convertiría. Lo
// que sigue a estas palabras son datos, no esquemas.
const DATOS = new Set(['const','enum','default','examples'])
const NOMBRADOS = new Set(['properties','patternProperties','$defs','definitions','dependentSchemas'])
function revisarAnclas(nombre,raiz) {
  let marcas = 0, referencia
  function recorrer(esquema,ruta,alcanzable) {
    if (Array.isArray(esquema)) return esquema.forEach((s,i)=>recorrer(s,ruta+'/'+i,false))
    if (!esquema || typeof esquema!=='object') return
    for (const [clave,valor] of Object.entries(esquema)) {
      const aca = ruta+'/'+clave
      if (clave==='ancla') {
        marcas++
        if (!alcanzable || !ruta) throw error('ANCLA_FUERA_DE_LUGAR',nombre+' ANCLA_FUERA_DE_LUGAR '+(ruta||'en la raíz'),{modulo:nombre,campo:ruta})
      }
      if (/^\$(?:dynamic|recursive)?ref$/i.test(clave)) referencia = aca
      if (DATOS.has(clave)) continue
      if (NOMBRADOS.has(clave)) for (const [k,s] of Object.entries(valor))
        recorrer(s,aca+'/'+k,alcanzable && clave==='properties')
      else recorrer(valor,aca,alcanzable && clave==='items')
    }
  }
  recorrer(raiz,'',true)
  // Un $ref puede apuntar a un campo marcado y no se convertiría.
  if (marcas && referencia) throw error('ANCLA_FUERA_DE_LUGAR',nombre+' ANCLA_FUERA_DE_LUGAR '+referencia,{modulo:nombre,campo:referencia})
}

const ajv = conAnclas(new Ajv({allErrors:true,strict:true}))
const validadores = new WeakMap()
function validador(nombre,{esquema}) {
  let test = validadores.get(esquema)
  if (!test) {
    if (esquema?.type!=='object' || esquema.additionalProperties!==false)
      throw error('ESQUEMA_ABIERTO',nombre+' ESQUEMA_ABIERTO la raíz necesita type object y additionalProperties false',{modulo:nombre})
    revisarAnclas(nombre,esquema)
    test = ajv.compile(esquema)
    validadores.set(esquema,test)
  }
  return test
}

// Comprueba cada módulo y devuelve el registro, cerrado.
export function registrar(modulos) {
  for (const [nombre,modulo] of Object.entries(modulos)) {
    if (modulo.nombre!==nombre) throw error('NOMBRE_DISTINTO',nombre+' NOMBRE_DISTINTO '+modulo.nombre,{modulo:nombre})
    validador(nombre,modulo)
  }
  return Object.freeze({...modulos})
}

// Los errores de los parámetros de una escena, cada uno con su ruta.
export function revisarParametros(id,modulo,parametros) {
  const test = validador(modulo.nombre,modulo)
  if (test(parametros)) return []
  const errores = test.errors.map(e=>{
    const campo = e.params.missingProperty ?? e.params.additionalProperty
    return esquema(e,id+' parametros'+e.instancePath+(campo===undefined ? '' : '/'+campo)+' '+e.message,{escena:id,campo:'parametros'})
  })
  if (test.errors.some(e=>e.keyword==='ancla')) errores.at(-1).mensaje+='\n'+ayudaAncla
  return errores
}

// Solo la tarjeta dibuja subtítulos, marcador y sello: en otro módulo, un
// veredicto se contaría sin que nadie lo vea.
export function capasSinDibujo(escena,modulo) {
  if (modulo.dibujaCapas) return []
  return ['veredicto','subtitulos'].filter(campo=>escena[campo]!==undefined)
    .map(campo=>diagnostico('CAPA_SIN_DIBUJO',escena.id+' '+campo+' CAPA_SIN_DIBUJO '+modulo.nombre+' no la dibuja',{escena:escena.id,campo,modulo:modulo.nombre}))
}

// Una copia de los parámetros con cada ancla convertida. objeto ve cada objeto
// ya convertido, con sus campos marcados.
export function convertir(esquema,valor,ruta,ancla,objeto) {
  if (esquema?.ancla) return ancla(valor,ruta)
  if (Array.isArray(valor) && esquema?.items) {
    const desde = esquema.prefixItems?.length ?? 0
    return valor.map((v,i)=>i<desde ? v : convertir(esquema.items,v,ruta+'/'+i,ancla,objeto))
  }
  if (!valor || typeof valor!=='object' || Array.isArray(valor) || !esquema?.properties) return valor
  const {properties} = esquema
  const copia = Object.fromEntries(Object.entries(valor).map(([k,v])=>
    [k,Object.hasOwn(properties,k) ? convertir(properties[k],v,ruta+'/'+k,ancla,objeto) : v]))
  objeto(copia,Object.keys(properties).filter(k=>properties[k].ancla),ruta)
  return copia
}
