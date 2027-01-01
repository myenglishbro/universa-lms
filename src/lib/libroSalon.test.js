import assert from 'node:assert/strict'
import { test } from 'node:test'
import { libroDe } from './libroSalon.js'

test('libro del ciclo del módulo actual, con sus unidades', () => {
  const r = libroDe([{ ciclo: 2, actual: true, unidades: ['Unit 7', 'Unit 8'] }], 2, 1)
  assert.deepEqual(r, { titulo: 'World English 1', nivel: r.nivel, unidades: 'Unit 7, 8' })
})
test('sin módulos usa el ciclo del salón (el 0 cuenta)', () => {
  assert.equal(libroDe([], 1, 0).titulo, 'World English Intro')
})
test('sin ciclo o sin libro definido no se muestra nada', () => {
  assert.equal(libroDe([], 1, null).titulo, 'World English Intro')
  assert.equal(libroDe([], null, null), null)
  assert.equal(libroDe([], 7, 12), null)
})

test('un salón C5 usa World English 3 aunque sus módulos digan ciclo 7', () => {
  assert.equal(libroDe([{ ciclo: 7, actual: true, unidades: ['Unit 1'] }], 4, 5).titulo, 'World English 3')
})
