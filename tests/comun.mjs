import { cpSync,readFileSync } from 'node:fs'
import { basename,dirname } from 'node:path'
import { leer } from '../src/leer.mjs'
import { trabajo } from '../src/trabajo.mjs'
import { componer } from '../src/componer.mjs'
import { FORMATOS, MARCAS_DEMO } from '../src/formatos.mjs'

export const EN_PRUEBA = Object.keys(FORMATOS)
export const salidaDe = (formato,datos=leer())=>datos.salidas.find(s=>s.formato===formato)
export const solo = (formato,datos=leer())=>({...datos,salidas:[salidaDe(formato,datos)]})
// La demo, con sus ráfagas y marcas.
export const demo = (dir,datos=leer(),render=componer)=>trabajo(dir,datos,render,{marcas:MARCAS_DEMO})

export function vigente(destino) {
  const {salidas}=JSON.parse(readFileSync(dirname(destino)+'/aprobado.json'))
  const {corrida}=salidas.find(s=>s.id===basename(destino))
  return destino+'/corridas/'+corrida
}

// Los sabotajes se hacen sobre una copia, nunca dentro de una corrida aprobada.
export function copia(destino) {
  const carpeta=destino+'/prueba'
  cpSync(vigente(destino),carpeta,{recursive:true})
  return carpeta
}
