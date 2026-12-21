import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), 'utf8')

// Las dos plataformas donde corre la suite, con la versión fijada.
test('los avisos de terceros enlazan el SBOM de cada binario de canvas', () => {
  const version = JSON.parse(leer('../package.json')).dependencies['@napi-rs/canvas']
  const avisos = leer('../THIRD_PARTY_NOTICES.md')
  for (const plataforma of ['win32-x64-msvc', 'linux-x64-gnu']) {
    const enlace = 'https://unpkg.com/@napi-rs/canvas-' + plataforma + '@' + version + '/sbom.cdx.json'
    assert.ok(avisos.includes(enlace), enlace)
  }
})
