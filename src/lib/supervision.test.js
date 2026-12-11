import test from 'node:test'
import assert from 'node:assert/strict'
import { CRITERIOS_OBS, estadoSeguimiento, faltantes, lecturaPuntaje, puntajeObservacion, resumenDocente, textoGrabacion } from './supervision.js'

const todos = (n) => Object.fromEntries(CRITERIOS_OBS.map((c) => [c.id, n]))

test('puntaje: nivel 1 = 0, nivel 4 = 100, mezcla = promedio', () => {
  assert.equal(puntajeObservacion(todos(1)), 0)
  assert.equal(puntajeObservacion(todos(4)), 100)
  assert.equal(puntajeObservacion(todos(3)), 66.67)
  assert.equal(puntajeObservacion({ ...todos(4), planificacion: 1 }), Math.round(((25 / 7 - 1) / 3) * 10000) / 100)
})

test('puntaje: hace falta calificar al menos 5 criterios', () => {
  const cinco = Object.fromEntries(CRITERIOS_OBS.slice(0, 5).map((c) => [c.id, 4]))
  assert.equal(puntajeObservacion(cinco), 100)
  assert.equal(puntajeObservacion(Object.fromEntries(CRITERIOS_OBS.slice(0, 4).map((c) => [c.id, 4]))), null)
  assert.equal(puntajeObservacion({}), null)
})

test('lectura del puntaje', () => {
  assert.equal(lecturaPuntaje(null).clave, 'sin')
  assert.equal(lecturaPuntaje(80).clave, 'bien')
  assert.equal(lecturaPuntaje(60).clave, 'medio')
  assert.equal(lecturaPuntaje(20).clave, 'bajo')
})

test('grabación: a tiempo, tarde, falta y en plazo', () => {
  assert.equal(textoGrabacion('ok', 3).clave, 'ok')
  assert.match(textoGrabacion('tarde', 30).texto, /30 h/)
  assert.equal(textoGrabacion('falta').clave, 'falta')
  assert.equal(textoGrabacion('en_plazo').clave, 'plazo')
})

test('faltantes de una clase', () => {
  assert.deepEqual(faltantes({ asistencia: true, tema: true, grabacion: 'ok' }), [])
  assert.deepEqual(faltantes({ asistencia: true, tema: true, grabacion: 'en_plazo' }), [])
  assert.deepEqual(faltantes({ asistencia: false, tema: false, grabacion: 'falta' }), ['attendance', 'topic', 'recording'])
  assert.deepEqual(faltantes({ asistencia: true, tema: true, grabacion: 'tarde' }), ['recording on time'])
})

test('resumen por docente y estado del seguimiento', () => {
  assert.deepEqual(resumenDocente({ completas: 8, grab_evaluables: 10, grab_a_tiempo: 9 }), { completas: 80, grabacion: 90 })
  assert.deepEqual(resumenDocente({ completas: 0, grab_evaluables: 0, grab_a_tiempo: 0 }), { completas: null, grabacion: null })
  const hoy = '2027-01-15'
  assert.equal(estadoSeguimiento({}, hoy), 'sin')
  assert.equal(estadoSeguimiento({ seguimiento_fecha: '2027-01-10', seguimiento_hecho_at: 'x' }, hoy), 'hecho')
  assert.equal(estadoSeguimiento({ seguimiento_fecha: '2027-01-10' }, hoy), 'vencido')
  assert.equal(estadoSeguimiento({ seguimiento_fecha: '2027-01-20' }, hoy), 'pendiente')
})
