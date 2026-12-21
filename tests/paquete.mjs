// Guion mínimo y carpeta temporal de las pruebas del paquete.
import { mkdtempSync,rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const salida={id:'uno',formato:'horizontal',zonas:[
  {nombre:'general',arriba:54,derecha:96,abajo:54,izquierda:96}
]}
export const escenas={version:1,fps:30,total:0,salidas:[salida],escenas:[
  {id:'inicio',anim:'tarjeta',ventana:96000,parametros:{rotulo:'01',texto:'Una nube'},
    voz:[{toma:'cielo',frase:'Nube'}]}
]}
export const palabras={cielo:[{palabra:'Nube',inicio:16000,fin:48000}]}

export function temporal(t) {
  const dir=mkdtempSync(join(tmpdir(),'motor á '))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
