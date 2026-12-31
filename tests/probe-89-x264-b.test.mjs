// Temporary probe for issue 89, to be removed: it reports and never fails.
import test from 'node:test'
import { half,ordinary,probe,still,TEST,TRAIN } from './probe-89.mjs'

const FAST=TEST.filter(id=>id.endsWith('/60'))
test('probe: encoder settings, b',t=>probe(t,[
  ...half(TRAIN).map(id=>[id,dir=>still(t,dir,id,['deadnob','crf12'].flatMap(s=>
    [[s,'none',['good','repeat','delay','swap']],[s,'flat',['good']],[s,'same',['good','repeat']],[s,'odd',['good']]]))]),
  ...half(FAST).map(id=>[id,dir=>still(t,dir,id,['deadnob','crf12'].map(s=>[s,'none',['good','repeat','swap']]))])
]))
