// Temporary probe for issue 89, to be removed: it reports and never fails.
import test from 'node:test'
import { half,probe,still,TRAIN } from './probe-89.mjs'

const FOUR=['good','repeat','delay','swap']
test('probe: change between decoded frames, first images',t=>probe(t,half(TRAIN).map(id=>[id,dir=>still(t,dir,id,
  [['today','none',[...FOUR,'early','late']],['today','flat',FOUR],['today','same',FOUR],['today','odd',FOUR]])])))
