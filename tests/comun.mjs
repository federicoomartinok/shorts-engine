import { leer } from '../src/leer.mjs'
import { trabajo } from '../src/trabajo.mjs'
import { componer } from '../src/componer.mjs'
import { FORMATOS, MARCAS_DEMO } from '../src/formatos.mjs'

export const EN_PRUEBA = Object.keys(FORMATOS)
export const salidaDe = (formato,datos=leer())=>datos.salidas.find(s=>s.formato===formato)
export const solo = (formato,datos=leer())=>({...datos,salidas:[salidaDe(formato,datos)]})
// La demo, con sus ráfagas y marcas.
export const demo = (dir,datos=leer(),render=componer)=>trabajo(dir,datos,render,{marcas:MARCAS_DEMO})
