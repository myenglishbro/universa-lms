import test from 'node:test'
import assert from 'node:assert/strict'
import { contenidoPorSesion, courseAdvanceDeSalon, courseAdvanceUrl, estructuraSemanal } from './courseAdvance.js'
import { generarCourseAdvance } from './courseAdvanceBuild.js'

test('enlace por nivel y estructura semanal', () => {
  assert.match(courseAdvanceUrl('basico', 3, 90), /^https:\/\/drive\.google\.com\/file\/d\/1Ah850/)
  assert.equal(courseAdvanceUrl('master', 3, 90), '')
  assert.equal(courseAdvanceUrl('basico', 4, 60), '')
  assert.deepEqual(estructuraSemanal({ frecuencia: { minutos: [90, 90, 90] } }), { clases: 3, minutos: 90 })
  assert.equal(estructuraSemanal({ frecuencia: { minutos: [120, 60] } }), null)
})

test('el generador da las horas del PDF (Basic 1h30 = 121,5 h) y 90 min tiene una intro distinta para alumno continuo', () => {
  const nuevo = generarCourseAdvance({ nivel: 'basic', min: 90, tipo: 'nuevo' })
  const cont = generarCourseAdvance({ nivel: 'basic', min: 90, tipo: 'continuo' })
  assert.equal(nuevo.horas, 121.5)
  assert.equal(nuevo.clases.filter((c) => c.kind === 'intro').length, 3)
  assert.equal(cont.clases.filter((c) => c.kind === 'intro').length, 2)
  assert.equal(generarCourseAdvance({ nivel: 'basic', min: 75 }), null)
})

test('canceladas y extras no avanzan el temario; la recuperación ocupa el lugar', () => {
  const ca = courseAdvanceDeSalon({ nivelCodigo: 'basico', minutos: 90, tipoAlumno: 'nuevo', capacidad: 6 })
  const ses = [
    { id: 'a', fecha: '2026-01-05', hora: '18:00', tipo: 'regular', cancelada: false },
    { id: 'b', fecha: '2026-01-07', hora: '18:00', tipo: 'regular', cancelada: true },
    { id: 'x', fecha: '2026-01-08', hora: '18:00', tipo: 'extra', cancelada: false },
    { id: 'r', fecha: '2026-01-09', hora: '18:00', tipo: 'recuperacion', cancelada: false },
    { id: 'c', fecha: '2026-01-12', hora: '18:00', tipo: 'regular', cancelada: false },
  ]
  const m = contenidoPorSesion(ca, ses)
  assert.equal(m.get('a').numero, 1)
  assert.equal(m.has('b'), false)
  assert.equal(m.has('x'), false)
  assert.equal(m.get('r').numero, 2)
  assert.equal(m.get('c').numero, 3)
  assert.equal(contenidoPorSesion(null, ses).size, 0)
})
