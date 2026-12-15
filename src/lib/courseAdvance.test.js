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

test('el generador da las horas del PDF (Basic 1h30 = 121,5 h) y el alumno continuo no lleva introducción', () => {
  const nuevo = generarCourseAdvance({ nivel: 'basic', min: 90, tipo: 'nuevo' })
  const cont = generarCourseAdvance({ nivel: 'basic', min: 90, tipo: 'continuo' })
  assert.equal(nuevo.horas, 121.5)
  assert.equal(nuevo.clases.filter((c) => c.kind === 'intro').length, 3)
  assert.equal(cont.clases.filter((c) => c.kind === 'intro').length, 0)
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

test('un salón que arranca en el segundo ciclo empieza en la unidad 7', () => {
  for (const minutos of [60, 90, 120, 180]) {
    const base = { nivelCodigo: 'basico', minutos, tipoAlumno: 'nuevo', capacidad: 6 }
    const c1 = courseAdvanceDeSalon({ ...base, cicloDesde: 1 })
    const c2 = courseAdvanceDeSalon({ ...base, cicloDesde: 2 })
    const unidades = (ca) => ca.clases.filter((s) => s.kind === 'unit').flatMap((s) => s.units)
    assert.equal(Math.min(...unidades(c1)), 1)
    assert.equal(Math.min(...unidades(c2)), 7)
    assert.equal(Math.max(...unidades(c2)), 12)
    assert.ok(c2.clases.length < c1.clases.length)
  }
})

test('termina en el primer ciclo: se corta; continuos sin introducción', () => {
  for (const minutos of [60, 90, 120, 180]) {
    const base = { nivelCodigo: 'basico', minutos, capacidad: 6 }
    const c = courseAdvanceDeSalon({ ...base, tipoAlumno: 'nuevo', cicloDesde: 1, cicloHasta: 1 })
    const u = c.clases.filter((s) => s.kind === 'unit').flatMap((s) => s.units)
    assert.equal(Math.max(...u), 6)
    assert.ok(!c.clases.some((s) => s.kind === 'final'))
    assert.ok(c.clases.some((s) => s.kind === 'intro'))
    const k = courseAdvanceDeSalon({ ...base, tipoAlumno: 'continuo', cicloDesde: 1, cicloHasta: 2 })
    assert.ok(!k.clases.some((s) => s.kind === 'intro'))
  }
})

test('un salón privado usa el Course Advance acelerado (80 h), no el grupal', () => {
  const base = { nivelCodigo: 'basico', minutos: 90, tipoAlumno: 'nuevo', capacidad: 6 }
  const grupal = courseAdvanceDeSalon(base)
  assert.equal(grupal.horas, 121.5)
  for (const priv of [{ capacidad: 1 }, { paquete: true }, { modalidadCodigo: 'acelerado' }, { formato: 'privado' }, { nombre: 'Private · Ana' }]) {
    const c = courseAdvanceDeSalon({ ...base, ...priv })
    assert.ok(c.horas < grupal.horas, JSON.stringify(priv))
  }
  assert.equal(courseAdvanceDeSalon({ ...base, nivelCodigo: 'funcional', capacidad: 1 }), null) // Funcional no tiene acelerado
})
