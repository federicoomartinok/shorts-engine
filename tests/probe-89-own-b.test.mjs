// Temporary probe for issue 89, to be removed: it reports and never fails.
import test from 'node:test'
import { half,probe,still,SOFT,TEST } from './probe-89.mjs'

const SIX=['good','repeat','delay','swap','early','late']
test('probe: change between decoded frames, other images',t=>probe(t,half([...TEST,...SOFT]).map(id=>[id,dir=>still(t,dir,id,
  [['today','none',SIX],...(SOFT.includes(id) ? [] : [['today','flat',SIX]])])])))
