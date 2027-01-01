// A player or a site that receives the file can start before reading all of it
// only if the index (moov) comes before the media (mdat).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { renderizar } from '../src/index.mjs'
import { escenas, palabras, salida, temporal } from './paquete.mjs'

setPriority(10)

function topLevelAtoms(data) {
  const names=[]
  for(let i=0;i<data.length;) {
    let size=data.readUInt32BE(i)
    // Size 1 means a 64-bit size follows the name.
    if(size===1) size=Number(data.readBigUInt64BE(i+8))
    assert.ok(size>=8 && i+size<=data.length,'broken atom at byte '+i)
    names.push(data.toString('latin1',i+4,i+8))
    i+=size
  }
  return names
}

test('the final MP4 of both formats has moov before mdat',async t=>{
  const vertical={id:'dos',formato:'vertical',zonas:[
    {nombre:'general',arriba:192,derecha:96,abajo:288,izquierda:96}
  ]}
  const {salidas}=await renderizar({...escenas,salidas:[salida,vertical]},{trabajo:temporal(t),palabras})
  assert.equal(salidas.length,2)
  for(const {id,mp4} of salidas) {
    const atoms=topLevelAtoms(readFileSync(mp4))
    console.log(id,atoms.join(' '))
    assert.ok(atoms.includes('moov') && atoms.includes('mdat'),atoms.join(' '))
    assert.ok(atoms.indexOf('moov')<atoms.indexOf('mdat'),id+': '+atoms.join(' '))
  }
})
