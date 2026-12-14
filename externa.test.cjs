const test = require('node:test')
test('externa.test.cjs descubierta fuera de tests', () => {})
test('fallo deliberado para comprobar el check prueba', () => {
  throw new Error('Fallo deliberado de la sonda de CI')
})
