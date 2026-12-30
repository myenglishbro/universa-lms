import { test } from 'node:test'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs'
import { agruparRevision } from './revisionPagos.js'
import { construirExcelRevision, filasDetalle, filasPendientes, filasResumen, nombreExcelRevision } from './revisionPagosExcel.js'

const periodo = { desde: '2026-11-28', hasta: '2026-12-27' }
const curso = (extra = {}) => ({
  docente_id: 'd1', docente: 'Ana', correo: 'ana@example.com', grupo_id: 's1', curso: 'Kids A1', tipo: 'salon', monto: 100, minutos: 240, clases: 4,
  sin_video: [], sin_asistencia: [], sin_marca: [], sin_marca_paquete: 0, tardanzas: 0, minutos_tarde: 0, reemplazado: [], cubrio: [],
  notas: null, materiales_manual: true, observaciones: null, ...extra,
})
const docentes = () =>
  agruparRevision(
    {
      cursos: [curso(), curso({ grupo_id: 's2', curso: '=SUM(1)', sin_video: ['2026-12-03'], tardanzas: 1, minutos_tarde: 5 })],
      revisiones: [{ docente_id: 'd1', descuento_pct: 10, solicitado_at: 'x', fecha_limite: '2026-12-31', comentario: 'Pay later' }],
      faltas: [{ docente_id: 'd1', fecha: '2026-12-05', nombre: 'Kids A1' }],
    },
    '2026-12-28',
  )

test('el resumen y el detalle conservan lo que muestra el reporte', () => {
  const [r] = filasResumen(docentes())
  assert.equal(r[0], 'Ana')
  assert.deepEqual(r.slice(4, 10), [2, 1, 8, 200, 10, 190])
  assert.equal(r[10], 'Dec 5 Kids A1')
  assert.equal(r[11], 'Pay later')
  const [, f] = filasDetalle(docentes())
  assert.deepEqual(f[5], { estado: 'pendiente', valor: '1 pending\nDec 3' })
  assert.equal(f[10], 'Late 1 time (5 min)')
  assert.deepEqual(filasPendientes(docentes()).map((p) => p[3]), ['Upload recordings: Dec 3'])
})

test('el libro trae las tres hojas, totales con fórmula y el texto nunca se vuelve fórmula', async () => {
  const blob = await construirExcelRevision(docentes(), periodo, '2026-12-28')
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await blob.arrayBuffer())
  assert.deepEqual(wb.worksheets.map((w) => w.name), ['Summary', 'Course detail', 'Pending items'])
  assert.deepEqual(wb.getWorksheet('Summary').getCell('J6').value, { formula: 'SUBTOTAL(9,J5:J5)', result: 190 })
  assert.equal(wb.getWorksheet('Course detail').getCell('B6').value, '=SUM(1)')
  assert.equal(nombreExcelRevision(periodo), 'UNIVERSA payment review 2026-11-28 to 2026-12-27.xlsx')
})

test('sin docentes o sin pendientes el libro igual se genera', async () => {
  assert.ok((await construirExcelRevision([], periodo)).size > 0)
})
