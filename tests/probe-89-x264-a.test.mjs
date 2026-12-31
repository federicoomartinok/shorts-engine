// Temporary probe for issue 89, to be removed: it reports and never fails.
import test from 'node:test'
import { half,ordinary,probe,still,TEST,TRAIN } from './probe-89.mjs'

const FAST=TEST.filter(id=>id.endsWith('/60'))
test('probe: encoder settings, a',t=>probe(t,[
  ['ordinary',dir=>ordinary(t,dir,process.platform==='win32' ? 'horizontal' : 'vertical')],
  ...half(TRAIN).map(id=>[id,dir=>still(t,dir,id,['skip','dead'].flatMap(s=>
    [[s,'none',['good','repeat','delay','swap']],[s,'flat',['good']],[s,'same',['good','repeat']],[s,'odd',['good']]]))]),
  ...half(FAST).map(id=>[id,dir=>still(t,dir,id,['skip','dead'].map(s=>[s,'none',['good','repeat','swap']]))])
]))
