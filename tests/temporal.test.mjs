import test from 'node:test'
import assert from 'node:assert/strict'

test('control temporal de fallo en Windows',()=>assert.notEqual(process.platform,'win32'))
