// Excel de la revisión de pagos: la misma información del reporte para pagos, en tres hojas (resumen, detalle por curso y pendientes).
import { etiquetaPeriodo, hoyLima } from './horasDocentes.js'
import { carita, controles, detalleNota, ETIQUETA_ESTADO, fechaCorta, nombreProyecto, notasDocente, sustituciones } from './revisionPagos.js'

const redondear = (n) => Math.round(n * 100) / 100
const horas = (min) => redondear((Number(min) || 0) / 60)
const unir = (lista) => lista.filter(Boolean).join('\n')
const pct = (avance) => {
  const a = carita(avance)
  return a ? a.pct / 100 : null
}
const fecha = (f) => (f ? new Date(`${f}T00:00:00Z`) : null)
const TIPO = { salon: 'Classroom', paquete: 'Hour package', adicional: 'Additional hours' }
const sinPlazo = (d) => d.estado === 'listo' || d.estado === 'revisar'

// Estado del control en la primera línea y, debajo, el detalle (fechas, notas o proyectos).
const celdaControl = (k, detalle = []) => ({ estado: k.estado, valor: unir([k.texto, ...detalle]) })

export const nombreExcelRevision = (periodo) => `UNIVERSA payment review ${periodo.desde} to ${periodo.hasta}.xlsx`

export const COLUMNAS_RESUMEN = [
  ['Teacher', 30], ['Status', 24], ['Due', 13], ['Done to date', 13], ['Courses', 9], ['Pending items', 10], ['Hours', 9],
  ['Amount', 14], ['Discount', 13], ['To pay', 15], ['Absences / cancellations', 34], ['Comment', 48],
]

export function filasResumen(docentes) {
  return docentes.map((d) => [
    d.docente,
    ETIQUETA_ESTADO[d.estado],
    sinPlazo(d) ? null : fecha(d.limite),
    pct(d.avance),
    d.cursos.length,
    d.pendientes,
    horas(d.cursos.reduce((a, c) => a + (Number(c.minutos) || 0), 0)),
    d.monto,
    d.descuento,
    d.neto,
    unir(d.faltas.map((f) => `${fechaCorta(f.fecha)} ${f.nombre}`)),
    d.revision?.comentario ?? '',
  ])
}

export const COLUMNAS_DETALLE = [
  ['Teacher', 26], ['Course', 32], ['Type', 15], ['Hours', 9], ['Done to date', 13], ['Videos', 22], ['Grades', 40], ['Materials', 24],
  ['Attendance', 22], ['Substitution', 34], ['Observations', 36], ['Next grade due', 24], ['Amount', 14], ['Discount', 13], ['To pay', 15],
]

export function filasDetalle(docentes) {
  return docentes.flatMap((d) =>
    d.cursos.map((c) => {
      const k = controles(c)
      const fechas = (x) => (x.fechas ? x.fechas.map(fechaCorta) : [])
      return [
        d.docente,
        c.curso,
        TIPO[c.tipo] ?? c.tipo,
        horas(c.minutos),
        pct(c.avance),
        celdaControl(k.video, [fechas(k.video).join(', ')]),
        celdaControl(k.notas, c.notas_debidas.map((n) => `${n.nombre}: ${detalleNota(n)}`)),
        celdaControl(k.materiales, [c.proyectos.actual && nombreProyecto(c.proyectos.actual), c.proyectos.siguiente && `Next: ${nombreProyecto(c.proyectos.siguiente)}`]),
        celdaControl(k.asistencia, [fechas(k.asistencia).join(', ')]),
        unir(sustituciones(c)),
        unir([...notasDocente(c), c.observaciones]),
        c.proxima ? `${c.proxima.nombre}, ${fechaCorta(c.proxima.fecha)}` : '',
        c.monto,
        c.descuento,
        c.neto,
      ]
    }),
  )
}

export const COLUMNAS_PENDIENTES = [['Teacher', 28], ['Email', 32], ['Course', 32], ['Pending item', 90], ['Due', 13]]

export function filasPendientes(docentes) {
  return docentes.flatMap((d) => d.cursos.flatMap((c) => c.pendientes.map((p) => [d.docente, d.correo ?? '', c.curso, p, fecha(d.limite)])))
}

const MORADO = 'FF410099'
const SUAVE = 'FFF4EFFC'
const relleno = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } })
const borde = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } } }
const ESTILO_CONTROL = {
  ok: { font: { color: { argb: 'FF047857' } }, fill: relleno('FFECFDF5') },
  pendiente: { font: { color: { argb: 'FFB45309' }, bold: true }, fill: relleno('FFFFF7ED') },
  revisar: { font: { color: { argb: MORADO }, bold: true }, fill: relleno(SUAVE) },
  na: { font: { color: { argb: 'FF94A3B8' } } },
}
const ESTILO_ESTADO = { listo: 'ok', revisar: 'revisar', solicitar: 'pendiente', esperando: 'pendiente', vencido: 'pendiente' }
const SOLES = '"S/ "#,##0.00'
const FORMATO = { Hours: '0.00', 'Done to date': '0%', Due: 'mmm d, yyyy', Amount: SOLES, Discount: SOLES, 'To pay': SOLES }
const SUMABLES = ['Courses', 'Pending items', 'Hours', 'Amount', 'Discount', 'To pay']
const FILA_CABECERA = 4

// Alto de fila según las líneas que ocupará el texto: Excel no siempre lo ajusta al abrir.
const alto = (valores, anchos) => {
  const lineas = valores.map((v, i) => (typeof v === 'string' ? v.split('\n').reduce((n, t) => n + Math.max(1, Math.ceil(t.length / (anchos[i] - 2))), 0) : 1))
  return Math.max(1, ...lineas) * 15 + 4
}

// Devuelve un Blob. Recibe los docentes ya agrupados (agruparRevision), es decir, los que se ven en pantalla.
export async function construirExcelRevision(docentes, periodo, hoy = hoyLima()) {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  wb.creator = 'UNIVERSA'
  wb.created = new Date()
  const porRevisar = docentes.filter((d) => d.avance.porRevisar).length
  const total = (k) => redondear(docentes.reduce((a, d) => a + d[k], 0))
  const subtitulo = [
    `${etiquetaPeriodo(periodo)} · reviewed ${fechaCorta(hoy)} · ${docentes.length} teacher${docentes.length === 1 ? '' : 's'} · Total to pay S/ ${total('neto').toFixed(2)}`,
    porRevisar ? `${porRevisar} teacher(s) still have items to review: amounts are not final.` : '',
  ]

  const hoja = (nombre, titulo, columnas, filas, { fijas = 1, totales = false, pintar } = {}) => {
    const ws = wb.addWorksheet(nombre, {
      views: [{ state: 'frozen', xSplit: fijas, ySplit: FILA_CABECERA }],
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${FILA_CABECERA}:${FILA_CABECERA}`, margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } },
      headerFooter: { oddFooter: '&R&P / &N' },
    })
    const anchos = columnas.map(([, ancho]) => ancho)
    ws.columns = anchos.map((width) => ({ width }))
    ws.getCell('A1').value = `UNIVERSA · ${titulo}`
    ws.getCell('A1').font = { bold: true, size: 16, color: { argb: MORADO } }
    ws.getCell('A2').value = subtitulo[0]
    ws.getCell('A2').font = { color: { argb: 'FF64748B' } }
    ws.getCell('A3').value = subtitulo[1]
    ws.getCell('A3').font = { bold: true, color: { argb: 'FFB45309' } }

    const cabecera = ws.getRow(FILA_CABECERA)
    columnas.forEach(([texto], i) => {
      const celda = cabecera.getCell(i + 1)
      celda.value = texto
      celda.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      celda.fill = relleno(MORADO)
      celda.alignment = { vertical: 'middle', wrapText: true }
    })
    cabecera.height = 30

    filas.forEach((valores, n) => {
      const fila = ws.getRow(FILA_CABECERA + 1 + n)
      const textos = valores.map((v) => (v && typeof v === 'object' && !(v instanceof Date) ? v.valor : v))
      textos.forEach((v, i) => {
        const celda = fila.getCell(i + 1)
        celda.value = v
        celda.alignment = { vertical: 'top', wrapText: true }
        celda.border = borde
        if (FORMATO[columnas[i][0]]) celda.numFmt = FORMATO[columnas[i][0]]
        if (valores[i]?.estado) Object.assign(celda, ESTILO_CONTROL[valores[i].estado])
      })
      fila.height = alto(textos, anchos)
      pintar?.(fila, n)
    })

    const ultima = FILA_CABECERA + filas.length
    if (filas.length) ws.autoFilter = { from: { row: FILA_CABECERA, column: 1 }, to: { row: ultima, column: columnas.length } }
    // SUBTOTAL: al filtrar, el total sigue a lo que se ve.
    if (totales && filas.length) {
      const fila = ws.getRow(ultima + 1)
      columnas.forEach(([texto], i) => {
        const celda = fila.getCell(i + 1)
        if (SUMABLES.includes(texto)) {
          const letra = ws.getColumn(i + 1).letter
          const result = redondear(filas.reduce((a, f) => a + (Number(f[i]) || 0), 0))
          celda.value = { formula: `SUBTOTAL(9,${letra}${FILA_CABECERA + 1}:${letra}${ultima})`, result }
          celda.numFmt = FORMATO[texto] ?? '0'
        } else if (i === 0) celda.value = 'Total'
        celda.font = { bold: true }
        celda.fill = relleno(SUAVE)
      })
    }
    return ws
  }

  hoja('Summary', 'Teacher payment review', COLUMNAS_RESUMEN, filasResumen(docentes), {
    totales: true,
    pintar: (fila, n) => Object.assign(fila.getCell(2), ESTILO_CONTROL[ESTILO_ESTADO[docentes[n].estado]]),
  })
  hoja('Course detail', 'Detail by teacher and course', COLUMNAS_DETALLE, filasDetalle(docentes), { fijas: 2, totales: true })
  const pendientes = filasPendientes(docentes)
  const ws = hoja('Pending items', 'What is still missing', COLUMNAS_PENDIENTES, pendientes)
  if (!pendientes.length) ws.getCell(`A${FILA_CABECERA + 1}`).value = 'Nothing pending.'

  const buffer = await wb.xlsx.writeBuffer()
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
