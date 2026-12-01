// Horas del docente: periodos de pago y formatos. El periodo va del 28 de un mes al 27 del siguiente, ambos días incluidos
// (28-nov a 27-dic, 28-dic a 27-ene…). Lo trabajado el 28 y el 27 se paga en ese periodo. Las fechas son 'YYYY-MM-DD' (hora de Lima).
export const DIA_INICIO = 28
export const DIA_FIN = 27
const ZONA = 'America/Lima'

const pad = (n) => String(n).padStart(2, '0')
const iso = (indiceMes, dia) => `${Math.floor(indiceMes / 12)}-${pad((indiceMes % 12) + 1)}-${pad(dia)}`
const indiceMes = (fechaIso) => {
  const [y, m] = fechaIso.split('-').map(Number)
  return y * 12 + (m - 1)
}

// Periodo que empieza en el día 28 del mes con ese índice (año × 12 + mes).
const periodoDesdeMes = (i) => ({ desde: iso(i, DIA_INICIO), hasta: iso(i + 1, DIA_FIN) })

// Periodo al que pertenece una fecha: del día 28 en adelante abre el periodo de ese mes; antes, pertenece al que abrió el mes anterior.
export function periodoDe(fechaIso) {
  const dia = Number(fechaIso.split('-')[2])
  const i = indiceMes(fechaIso)
  return periodoDesdeMes(dia >= DIA_INICIO ? i : i - 1)
}

// Periodo anterior (delta -1) o siguiente (delta 1).
export const moverPeriodo = (p, delta) => periodoDesdeMes(indiceMes(p.desde) + delta)

const corta = (f, opciones) => new Date(`${f}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...opciones })
export const etiquetaPeriodo = (p) => `${corta(p.desde, { month: 'short', day: 'numeric' })} – ${corta(p.hasta, { month: 'short', day: 'numeric', year: 'numeric' })}`

export const hoyLima = () => new Date().toLocaleDateString('en-CA', { timeZone: ZONA })

// 150 → «2 h 30 min»; 120 → «2 h»; 45 → «45 min».
export function fmtMinutos(min) {
  const m = Math.max(0, Math.round(Number(min) || 0))
  const h = Math.floor(m / 60)
  const r = m % 60
  return h && r ? `${h} h ${r} min` : h ? `${h} h` : `${r} min`
}
// Soles: 1234.5 → «S/ 1,234.50». Vacío (null) → «—».
export const fmtSoles = (v) => (v == null ? '—' : `S/ ${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
// Horas con decimales para exportar: 150 → «2.50».
export const horasDecimal = (min) => (Math.round(((Number(min) || 0) / 60) * 100) / 100).toFixed(2)

// Hora de un instante en Lima: «18:52». Vacío si no hay instante.
export const horaLima = (ts) => (ts ? new Date(ts).toLocaleTimeString('en-GB', { timeZone: ZONA, hour: '2-digit', minute: '2-digit' }) : '')
// De un instante al valor de <input type="datetime-local"> en hora de Lima, y de vuelta (Lima no tiene horario de verano: -05:00).
export const aInputLima = (ts) => (ts ? new Date(ts).toLocaleString('sv-SE', { timeZone: ZONA }).slice(0, 16).replace(' ', 'T') : '')
export const deInputLima = (valor) => (valor ? `${valor}:00-05:00` : null)

// Suma de las filas del resumen (por docente, por salón o todo).
export function totales(filas) {
  const t = { programadas: 0, dictadas: 0, sin_marca: 0, minutos_programados: 0, minutos_pagables: 0, minutos_tarde: 0, excluidas: 0, minutos_excluidos: 0, monto: 0 }
  for (const f of filas) for (const k of Object.keys(t)) t[k] += Number(f[k]) || 0
  t.monto = Math.round(t.monto * 100) / 100
  return t
}

// Agrupa el resumen por docente conservando el orden: [{ docente_id, docente, salones: [...], ...totales }].
export function porDocente(filas) {
  const mapa = new Map()
  for (const f of filas) {
    if (!mapa.has(f.docente_id)) mapa.set(f.docente_id, { docente_id: f.docente_id, docente: f.docente, nativo: !!f.nativo, salones: [] })
    mapa.get(f.docente_id).salones.push(f)
  }
  return [...mapa.values()].map((d) => ({ ...d, ...totales(d.salones) }))
}

const celda = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
// CSV del resumen (una fila por docente y salón) listo para abrir en Excel.
export function resumenCsv(filas, periodo) {
  const cab = ['Teacher', 'Classroom', 'Period', 'Scheduled classes', 'Classes held', 'No entry mark', 'Scheduled hours', 'Hours to pay', 'Late minutes', 'Native', 'Service', 'Students', 'Rate per hour (S/)', 'Amount (S/)']
  const lineas = filas.map((f) => [f.docente, f.salon, `${periodo.desde} to ${periodo.hasta}`, f.programadas, f.dictadas, f.sin_marca, horasDecimal(f.minutos_programados), horasDecimal(f.minutos_pagables), f.minutos_tarde, f.nativo ? 'Yes' : 'No', f.servicio, f.alumnos, f.precio_hora ?? '', f.monto ?? ''])
  return `﻿${[cab, ...lineas].map((l) => l.map(celda).join(',')).join('\r\n')}`
}

// Una clase se paga cuando se dictó y administración no la excluyó.
export const sePaga = (f) => (f.dictada ?? !!f.entrada) && !f.excluida

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// Minutos que se pagan de una clase: los corregidos por administración o, si no hay, los programados.
export const minutosPagados = (f) => Number(f.minutos_pagados ?? f.minutos_programados) || 0
export const montoClase = (f, precio) => (precio == null ? null : Math.round((minutosPagados(f) / 60) * Number(precio) * 100) / 100)

// Reporte de pago de un docente en el periodo, como página HTML lista para imprimir o guardar como PDF.
// grupos: [{ s: fila del resumen (salón o paquete), clases: filas del detalle de ese grupo }].
export function reportePagoHtml(docente, periodo, grupos) {
  const total = grupos.reduce((a, g) => a + (Number(g.s.monto) || 0), 0)
  const minutos = grupos.reduce((a, g) => a + (Number(g.s.minutos_pagables) || 0), 0)
  const bloques = grupos
    .map(({ s, clases }) => {
      const pagadas = clases.filter(sePaga)
      const excluidas = clases.filter((f) => (f.dictada ?? !!f.entrada) && f.excluida)
      const filas = pagadas
        .map((f) => `<tr><td>${esc(formatoFecha(f.fecha))}</td><td>${esc(f.hora_inicio.slice(0, 5))}–${esc(f.hora_fin.slice(0, 5))}</td><td class="r">${esc(fmtMinutos(minutosPagados(f)))}${f.motivo_minutos ? `<br><small>scheduled ${esc(fmtMinutos(f.minutos_programados))} · ${esc(f.motivo_minutos)}</small>` : ''}</td><td class="r">${esc(fmtSoles(montoClase(f, s.precio_hora)))}</td></tr>`)
        .join('')
      const filasExcl = excluidas
        .map((f) => `<tr class="x"><td>${esc(formatoFecha(f.fecha))}</td><td>${esc(f.hora_inicio.slice(0, 5))}–${esc(f.hora_fin.slice(0, 5))}</td><td colspan="2">Not paid: ${esc(f.motivo_exclusion)}</td></tr>`)
        .join('')
      return `<h2>${esc(s.salon)} <small>${esc(s.servicio ?? '')} · ${s.precio_hora == null ? 'no rate' : esc(fmtSoles(s.precio_hora)) + ' / h'}${s.precio_ajustado ? ` (adjusted; standard ${esc(fmtSoles(s.precio_base))})` : ''}</small></h2>
<table><thead><tr><th>Date</th><th>Time</th><th class="r">Hours</th><th class="r">Amount</th></tr></thead><tbody>${filas || '<tr><td colspan="4">No paid classes.</td></tr>'}${filasExcl}</tbody>
<tfoot><tr><td colspan="2">Subtotal · ${pagadas.length} class${pagadas.length === 1 ? '' : 'es'}</td><td class="r">${esc(fmtMinutos(s.minutos_pagables))}</td><td class="r">${esc(fmtSoles(s.monto))}</td></tr></tfoot></table>`
    })
    .join('')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Payment report · ${esc(docente.docente)}</title><style>
body{font-family:system-ui,Segoe UI,Arial,sans-serif;color:#0f172a;margin:32px;font-size:13px}h1{font-size:20px;margin:0}p.s{color:#64748b;margin:4px 0 20px}
h2{font-size:14px;margin:20px 0 6px}h2 small{font-weight:400;color:#64748b}table{width:100%;border-collapse:collapse}th,td{padding:5px 8px;border-bottom:1px solid #e2e8f0;text-align:left}
th{font-size:11px;text-transform:uppercase;color:#64748b}.r{text-align:right}tr.x td{color:#94a3b8;text-decoration:none;font-style:italic}tfoot td{font-weight:600;border-top:2px solid #cbd5e1}
.t{margin-top:24px;padding:12px;border:2px solid #0f172a;display:flex;justify-content:space-between;font-size:16px;font-weight:700}
@media print{body{margin:12mm}}</style></head><body>
<h1>Teacher payment report</h1><p class="s">${esc(docente.docente)} · period ${esc(etiquetaPeriodo(periodo))}</p>
${bloques}<div class="t"><span>Total · ${esc(fmtMinutos(minutos))}</span><span>${esc(fmtSoles(Math.round(total * 100) / 100))}</span></div></body></html>`
}
const formatoFecha = (f) => corta(f, { weekday: 'short', month: 'short', day: 'numeric' })
