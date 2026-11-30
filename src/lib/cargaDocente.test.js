import assert from 'node:assert/strict'
import { test } from 'node:test'
import { salonOcupaDocente } from './salones.js'

test('salonOcupaDocente: activo, finalizado y pasado de su fecha de fin', () => {
  const hoy = '2026-12-10'
  assert.equal(salonOcupaDocente({ estado: 'en_curso', fechaFin: '2026-12-20' }, hoy), true)
  assert.equal(salonOcupaDocente({ estado: 'en_curso', fechaFin: '2026-12-10' }, hoy), true) // termina hoy: aún lo ocupa
  assert.equal(salonOcupaDocente({ estado: 'en_curso', fechaFin: '2026-12-09' }, hoy), false) // venció ayer
  assert.equal(salonOcupaDocente({ estado: 'finalizado', fechaFin: '2027-01-30' }, hoy), false)
  assert.equal(salonOcupaDocente({ estado: 'pendiente', fechaFin: '' }, hoy), true) // sin fecha de fin sigue ocupando
})
