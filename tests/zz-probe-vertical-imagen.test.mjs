// Temporary probe, removed before the final version of the pull request. Linux only.
import test from 'node:test'
import { setPriority } from 'node:os'
import { probe } from './probe.mjs'

setPriority(10)
test('probe vertical imagen: what the new order changes',async()=>{ if (process.platform==='linux') await probe('vertical','imagen') })
