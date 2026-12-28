import { test } from 'node:test'
import assert from 'node:assert/strict'
import { agruparRevision, carita, correoPendientes, periodoARevisar, notasDelCurso, proyectosDelCurso, reporteRevisionHtml, sustituciones } from './revisionPagos.js'

const curso = (extra = {}) => ({
  docente_id: 'd1', docente: 'Ana', correo: null, grupo_id: 's1', curso: 'Kids A1', tipo: 'salon', monto: 100, minutos: 240, clases: 4,
  sin_video: [], sin_asistencia: [], sin_marca: [], sin_marca_paquete: 0, tardanzas: 0, minutos_tarde: 0, reemplazado: [], cubrio: [],
  notas: null, materiales_manual: true, observaciones: null, ...extra,
})
const temario = [
  { fecha: '2026-12-02', titulo: 'Unit 07', lineas: ['Lesson A'] },
  { fecha: '2026-12-04', titulo: 'Unit 07', lineas: ['Lesson B'] },
  { fecha: '2026-12-27', titulo: 'Unit 08', lineas: ['Lesson A'] },
  { fecha: '2027-01-08', titulo: 'Module 03 Closing', lineas: ['WRITING TEST 3'] },
]
const notas = {
  alumnos: 5,
  evaluaciones: [
    { modulo: 3, modulo_nombre: 'Module 3', nombre: 'Formative', tipo: 'formative', unidades: ['Unit 7', 'Unit 8'], participacion: false, registradas: { 'Unit 7': { publicadas: 0, borradores: 2 } } },
    { modulo: 3, modulo_nombre: 'Module 3', nombre: 'Writing', tipo: 'writing', unidades: [], participacion: false, registradas: {} },
  ],
}
const datos = (cursos, revisiones = []) => ({ cursos, revisiones, faltas: [] })

test('al inicio de un periodo se revisa el anterior', () => {
  assert.equal(periodoARevisar('2026-12-28').desde, '2026-11-28')
  assert.equal(periodoARevisar('2027-01-15').desde, '2026-12-28')
})

test('el descuento solo afecta a los cursos con pendientes', () => {
  const revision = { docente_id: 'd1', descuento_pct: '10', solicitado_at: '2026-12-28T15:00:00Z', fecha_limite: '2026-12-31', fecha_nueva: null }
  const [d] = agruparRevision(datos([curso(), curso({ grupo_id: 's2', sin_video: ['2026-12-03'] })], [revision]), '2027-01-02')
  assert.equal(d.descuento, 10)
  assert.equal(d.neto, 190)
  assert.equal(d.estado, 'vencido')
})

test('estados: listo, por solicitar y en plazo', () => {
  assert.equal(agruparRevision(datos([curso()]))[0].estado, 'listo')
  const falta = curso({ materiales_manual: false })
  assert.equal(agruparRevision(datos([falta]))[0].estado, 'solicitar')
  const revision = { docente_id: 'd1', solicitado_at: 'x', fecha_limite: '2026-12-31' }
  assert.equal(agruparRevision(datos([falta], [revision]), '2026-12-31')[0].estado, 'esperando')
  assert.equal(agruparRevision(datos([curso({ materiales_manual: true })]))[0].estado, 'listo')
})

test('el correo lista lo pendiente por curso y el reporte escapa el texto', () => {
  const periodo = { desde: '2026-11-28', hasta: '2026-12-27' }
  const docentes = agruparRevision(datos([curso({ curso: '<b>X</b>', sin_video: ['2026-12-03'], notas })]), '2026-12-28', { s1: temario })
  const { cuerpo } = correoPendientes(docentes[0], periodo, { limite: '2026-12-31', hoy: '2026-12-28' })
  assert.match(cuerpo, /Upload recordings: Dec 3/)
  assert.match(cuerpo, /Grades – Formative Unit 7, class of Dec 4: 3 to enter, 2 to publish/)
  assert.match(cuerpo, /by Dec 31/)
  assert.ok(!reporteRevisionHtml(docentes, periodo).includes('<b>X</b>'))
})

test('las suplencias dicen quién apoyó y en qué fechas', () => {
  const c = curso({ reemplazado: [{ fecha: '2026-12-03', docente: 'Luis' }, { fecha: '2026-12-10', docente: 'Luis' }], cubrio: [{ fecha: '2026-12-12', docente: 'Eva', motivo: 'Sick leave' }] })
  assert.deepEqual(sustituciones(c), ['Substituted by Luis: Dec 3, Dec 10 (no reason recorded)', 'Covered for Eva: Dec 12 (Sick leave)'])
})

test('solo se piden las notas cuya clase pasó hace 3 días o más', () => {
  const { debidas, proxima } = notasDelCurso(notas, temario, '2026-12-28')
  assert.deepEqual(debidas, [{ nombre: 'Formative Unit 7', fecha: '2026-12-04', faltan: 3, borradores: 2 }])
  assert.equal(notasDelCurso(notas, temario, '2026-12-28').total, 1)
  assert.deepEqual(proxima, { nombre: 'Formative Unit 8', fecha: '2026-12-27' })
})

test('los materiales se revisan a mano, con la fecha del proyecto', () => {
  const clases = [{ fecha: '2026-12-10', titulo: '', lineas: ['PROJECT 3 (Units 07-09)'] }, { fecha: '2027-01-20', titulo: '', lineas: ['PROJECT 4 (Units 10-12)'] }]
  assert.deepEqual(proyectosDelCurso(clases, '2026-12-28'), { actual: { numero: 3, fecha: '2026-12-10' }, siguiente: { numero: 4, fecha: '2027-01-20' } })
  const [d] = agruparRevision(datos([curso({ materiales_manual: false })]), '2026-12-28', { s1: clases })
  assert.deepEqual(d.cursos[0].pendientes, ['Upload the project materials (PPT or PDF) to Resources – Project 3, class of Dec 10'])
})

test('el porcentaje a la fecha cuenta clases, notas y materiales revisados', () => {
  const [d] = agruparRevision(datos([curso({ sin_video: ['2026-12-03'], materiales_manual: false })]))
  assert.deepEqual(d.avance, { total: 9, hechas: 7, porRevisar: 0 })
  assert.deepEqual(carita(d.avance), { pct: 77, cara: '🙂', texto: '23% to go' })
  assert.equal(carita(agruparRevision(datos([curso()]))[0].avance).pct, 100)
  assert.equal(carita({ total: 0, hechas: 0 }), null)
})

test('lo que falta revisar nunca cuenta como cumplido', () => {
  const sinRevisar = curso({ materiales_manual: null, notas: { alumnos: 5, evaluaciones: [] } })
  const [d] = agruparRevision(datos([sinRevisar]))
  assert.equal(d.estado, 'revisar')
  assert.deepEqual(carita(d.avance), { pct: 80, cara: '🧐', texto: '20% to go · 2 to review' })
  const [listo] = agruparRevision(datos([{ ...sinRevisar, materiales_manual: true, notas_manual: true }]))
  assert.equal(listo.estado, 'listo')
  assert.equal(carita(listo.avance).pct, 100)
})

test('Task 1 y 2 se fechan en el Writing Test, no en las unidades 1 y 2', () => {
  const writing = { modulo: 3, modulo_nombre: 'Module 3', nombre: 'Writing', tipo: 'writing', unidades: ['Task 1', 'Task 2'], participacion: false, registradas: {} }
  const n = { alumnos: 2, evaluaciones: [writing] }
  assert.deepEqual(notasDelCurso(n, temario, '2026-12-28').debidas, [])
  assert.deepEqual(notasDelCurso(n, temario, '2027-01-15').debidas.map((x) => [x.nombre, x.fecha]), [['Writing Task 1 (Module 3)', '2027-01-08'], ['Writing Task 2 (Module 3)', '2027-01-08']])
})

test('la participación se pide por clase sin registrar y se publica al cerrar el módulo', () => {
  const e = { modulo: 3, modulo_nombre: 'Module 3', nombre: 'Participation', tipo: 'participacion', unidades: [], participacion: false, registradas: {}, sin_participacion: [], fin_modulo: '2027-01-04' }
  const pedir = (cambios) => notasDelCurso({ alumnos: 2, evaluaciones: [{ ...e, ...cambios }] }, temario, '2026-12-28').debidas.map((x) => x.detalle)
  assert.deepEqual(pedir({}), [])
  assert.deepEqual(pedir({ sin_participacion: ['2026-12-16'] }), ['not recorded on Dec 16'])
  assert.deepEqual(pedir({ fin_modulo: '2026-12-16' }), ['2 to publish'])
})

test('el comentario del docente sale en el reporte, escapado', () => {
  const docentes = agruparRevision(datos([curso()], [{ docente_id: 'd1', comentario: 'Pay <now>' }]))
  assert.match(reporteRevisionHtml(docentes, { desde: '2026-11-28', hasta: '2026-12-27' }), /Comment:<\/b> Pay &lt;now&gt;/)
})
