// Temporary probe for issue 89, to be removed: it reports and never fails.
import test from 'node:test'
import { half,probe,still,SOFT,TEST } from './probe-89.mjs'

const FOUR=['good','repeat','delay','swap']
test('probe: keys on the other images',t=>probe(t,half([...SOFT,...TEST]).map(id=>[id,dir=>still(t,dir,id,
  ['key1','key3'].flatMap(s=>(SOFT.includes(id) ? ['none'] : ['none','flat']).map(kind=>[s,kind,FOUR])))])))
