// Temporary probe for issue 89, to be removed: it reports and never fails.
import test from 'node:test'
import { half,look,probe,still,TEST,TRAIN,whole } from './probe-89.mjs'

const windows=process.platform==='win32', format=windows ? '/horizontal/' : '/vertical/'
const slow=TRAIN.find(id=>id.includes(format)), fast=TEST.find(id=>id.includes(format) && id.endsWith('/60'))
const soft=windows ? 'a50-f0.62-g8-b0-z1.37/horizontal/30' : 'a50-f0.62-g8-b40-z1.37/vertical/60'
test('probe: how the changed frames look, and the whole MP4',t=>probe(t,[
  ...[slow,fast].map(id=>['whole '+id,dir=>whole(t,dir,id)]),
  ...[slow,fast,soft].map(id=>['look '+id,dir=>look(t,dir,id)]),
  ...half([...TRAIN,...TEST.filter(id=>id.endsWith('/60'))]).map(id=>[id,dir=>still(t,dir,id,[['nob','none',['good','repeat']]])])
]))
