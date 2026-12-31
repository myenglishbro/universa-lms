import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clasesSinGrabacion, seccionSugerida, tituloDeClase } from './subidaRapida.js'

const clase = (sesion_id, fecha, estado_registro = 'pendiente') => ({ sesion_id, fecha, hora_inicio: '19:00', estado_registro, numero: 3 })

test('propone la última clase dictada sin grabación; no las futuras ni la de hoy sin dictar', () => {
  const clases = [clase('a', '2026-10-05'), clase('b', '2026-10-07'), clase('c', '2026-10-09'), clase('hoy', '2026-10-12'), clase('f', '2026-10-14', 'proxima')]
  assert.deepEqual(clasesSinGrabacion(clases, new Set(['c']), '2026-10-12').map((c) => c.sesion_id), ['b', 'a'])
  assert.equal(clasesSinGrabacion([clase('hoy', '2026-10-12', 'registrada')], new Set(), '2026-10-12').length, 1)
  assert.deepEqual(clasesSinGrabacion(clases, null, '2026-10-12'), [])
})

test('el título lleva número y fecha, sin barras', () => {
  assert.equal(tituloDeClase(clase('a', '2026-10-05')), 'Class 3 · Oct 5')
})

test('guarda donde está la última grabación; si no, en la última sección visible', () => {
  const s = (id, oculta, ...lecciones) => ({ id, oculta, lecciones })
  const g = (sesionFecha) => ({ tipo: 'grabacion', sesionFecha })
  assert.equal(seccionSugerida([s('1', false, g('2026-10-07')), s('2', false, g('2026-10-05')), s('3', false)]), '1')
  assert.equal(seccionSugerida([s('1', false), s('2', false), s('3', true, g('2026-10-07'))]), '2')
  assert.equal(seccionSugerida([]), '')
})
