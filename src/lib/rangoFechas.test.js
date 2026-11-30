import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MAX_DIAS_RANGO, diaIsoDe, diasDeLasFechas, fechasRango } from './rangoFechas.js'

test('diaIsoDe: lunes = 1, domingo = 7', () => {
  assert.equal(diaIsoDe('2026-12-07'), 1)
  assert.equal(diaIsoDe('2026-12-13'), 7)
})

test('fechasRango: incluye extremos y respeta los días elegidos', () => {
  assert.deepEqual(fechasRango('2026-12-07', '2026-12-09'), ['2026-12-07', '2026-12-08', '2026-12-09'])
  assert.deepEqual(fechasRango('2026-12-07', '2026-12-20', [1, 3]), ['2026-12-07', '2026-12-09', '2026-12-14', '2026-12-16'])
  assert.deepEqual(fechasRango('2026-12-07', '2026-12-07'), ['2026-12-07'])
})

test('fechasRango: rangos inválidos o vacíos', () => {
  assert.deepEqual(fechasRango('2026-12-09', '2026-12-07'), [])
  assert.deepEqual(fechasRango('', '2026-12-07'), [])
  assert.deepEqual(fechasRango('2026-12-07', '2026-12-09', []), [])
})

test('fechasRango: un rango larguísimo se corta para detectarlo', () => {
  assert.ok(fechasRango('2026-01-01', '2030-01-01').length > MAX_DIAS_RANGO)
})

test('diasDeLasFechas: distintos y ordenados', () => {
  assert.deepEqual(diasDeLasFechas(['2026-12-14', '2026-12-07', '2026-12-09']), [1, 3])
})
