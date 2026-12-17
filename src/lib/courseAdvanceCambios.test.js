import { test } from 'node:test'
import assert from 'node:assert/strict'
import { courseAdvanceDeSalon } from './courseAdvance.js'
import { aplicarCambios, contenidoDeClases, firmaCurso, firmaDe } from './courseAdvanceCambios.js'

const salon = { nivelCodigo: 'basico', minutos: 60, tipoAlumno: 'nuevo', capacidad: 10, cicloDesde: 1, cicloHasta: 2 }
const nueva = (t) => [{ t, fw: 400 }]

test('sin cambios, el temario queda igual', () => {
  const ca = courseAdvanceDeSalon(salon)
  const r = aplicarCambios(ca, [])
  assert.deepEqual(r.clases.map((c) => c.lines), ca.clases.map((c) => c.lines))
  assert.ok(r.clases.every((c) => c.editado === null))
})

test('el cambio del salón manda sobre el del temario base, y también se ve en la vista', () => {
  const ca = courseAdvanceDeSalon(salon)
  const firma = firmaDe(ca.clases[4])
  const base = aplicarCambios(ca, [{ firma, lineas: nueva('Base') }])
  assert.equal(base.clases[4].lines[0].t, 'Base')
  assert.equal(base.clases[4].editado, 'base')

  const ambos = aplicarCambios(ca, [{ firma, lineas: nueva('Base') }, { clase: 5, lineas: nueva('Salón') }])
  assert.equal(ambos.clases[4].lines[0].t, 'Salón')
  assert.equal(ambos.filas.find((f) => f.tipo === 'clase' && f.numero === 5).lines[0].t, 'Salón')
})

test('redistribuir: el contenido cambia de puesto, la cantidad de clases no, y no se aplica a otro temario', () => {
  const ca = courseAdvanceDeSalon(salon)
  const lista = contenidoDeClases(ca.clases)
  lista.splice(10, 0, lista[9]) // una clase más para esa unidad
  lista.splice(30, 1) // y una menos para otra
  const orden = { orden: lista, firma_curso: firmaCurso(ca), de_salon: true }

  const r = aplicarCambios(ca, [orden])
  assert.equal(r.clases.length, ca.clases.length)
  assert.deepEqual(r.clases[10].lines, ca.clases[9].lines)
  assert.equal(r.filas.filter((f) => f.tipo === 'clase').length, ca.clases.length)
  assert.equal(r.ordenado, 'salon')

  const otro = courseAdvanceDeSalon({ ...salon, minutos: 120 })
  assert.equal(aplicarCambios(otro, [orden]).ordenado, null)
})
