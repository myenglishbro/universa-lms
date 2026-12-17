import { test } from 'node:test'
import assert from 'node:assert/strict'
import { importarClases } from './courseAdvanceImportar.js'
import { courseAdvanceDeSalon } from './courseAdvance.js'
import { aplicarCambios, contenidoDeClases, firmaCurso } from './courseAdvanceCambios.js'

const lista = [1, 2, 3].map((id) => ({ id, titulo: 'Unit 01', seccion: { title: 'Unit 01', sub: 's' }, lines: [{ t: 'x', fw: 400 }] }))

test('reemplaza solo las clases del archivo y acepta la respuesta con ```json', () => {
  const r = importarClases(lista, '```json\n{"classes":[{"number":2,"unit":"Unit 02","activities":[{"text":"Lesson A","minutes":30},"Workshop"]}]}\n```')
  assert.equal(r.cambiadas, 1)
  assert.deepEqual(r.lista[1].lines, [{ t: 'Lesson A', fw: 400, m: '30 min' }, { t: 'Workshop', fw: 400 }])
  assert.equal(r.lista[1].seccion.title, 'Unit 02')
  assert.equal(r.lista[0], lista[0])
})

test('avisa de los errores', () => {
  assert.throws(() => importarClases(lista, 'hola'), /not valid JSON/)
  assert.throws(() => importarClases(lista, '[{"number":9,"activities":["a"]}]'), /between 1 and 3/)
  assert.throws(() => importarClases(lista, '[{"number":1,"activities":[]}]'), /needs between/)
})

test('un temario completo reemplaza todo el salón, con su cantidad de clases y sus avisos', () => {
  const ca = courseAdvanceDeSalon({ nivelCodigo: 'basico', minutos: 60, tipoAlumno: 'nuevo', capacidad: 10, cicloDesde: 1, cicloHasta: 2 })
  const clases = Array.from({ length: 117 }, (_, i) => ({ number: i + 1, unit: i < 3 ? 'Introduction' : 'Unit 01', activities: ['c' + (i + 1)], week: i < 3 ? 1 : 2 + Math.floor((i - 3) / 4), month: 1, ...(i === 56 ? { note: 'Report Card' } : {}) }))
  const { lista: l, completo } = importarClases(contenidoDeClases(ca.clases), JSON.stringify({ complete: true, classes: clases }))
  assert.equal(completo, true)
  const r = aplicarCambios(ca, [{ orden: l, firma_curso: firmaCurso(ca), de_salon: true }])
  assert.equal(r.clases.length, 117)
  assert.equal(r.horas, 117)
  assert.equal(r.semanas, 30)
  assert.equal(r.filas.filter((f) => f.tipo === 'clase').length, 117)
  assert.deepEqual(r.filas.filter((f) => f.tipo === 'nota').map((f) => f.text), ['Report Card'])
})
