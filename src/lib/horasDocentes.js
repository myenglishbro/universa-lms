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

// ¿La actividad aún no termina? Lima es UTC−5 todo el año.
export const sinTerminar = (fecha, hora, minutos) => new Date(`${fecha}T${hora}-05:00`).getTime() + minutos * 60000 > Date.now()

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
// grupos: [{ s: fila del resumen (salón, paquete o actividad adicional), clases: filas del detalle de ese grupo }].
export function reportePagoHtml(docente, periodo, grupos) {
  const suma = (k) => grupos.reduce((a, g) => a + (Number(g.s[k]) || 0), 0)
  const total = Math.round(suma('monto') * 100) / 100
  const minutos = suma('minutos_pagables')
  const cuantas = grupos.reduce((a, g) => a + g.clases.filter(sePaga).length, 0)
  const tarifa = (s) => (s.precio_hora == null ? 'no rate' : `${fmtSoles(s.precio_hora)} / h`)
  const horario = (f) => `${f.hora_inicio.slice(0, 5)}–${f.hora_fin.slice(0, 5)}`

  const resumen = grupos
    .map(({ s, clases }) => `<tr><td>${esc(s.salon)}</td><td class="r">${clases.filter(sePaga).length}</td><td class="r">${esc(fmtMinutos(s.minutos_pagables))}</td><td class="r">${esc(tarifa(s))}</td><td class="r b">${esc(fmtSoles(s.monto))}</td></tr>`)
    .join('')

  const bloques = grupos
    .map(({ s, clases }) => {
      const pagadas = clases.filter(sePaga)
      const excluidas = clases.filter((f) => (f.dictada ?? !!f.entrada) && f.excluida)
      if (!pagadas.length && !excluidas.length) return ''
      const filas = pagadas
        .map((f) => {
          const notas = [f.tipo === 'adicional' ? f.nota : '', f.motivo_minutos ? `scheduled ${fmtMinutos(f.minutos_programados)} · ${f.motivo_minutos}` : ''].filter(Boolean)
          return `<tr><td>${esc(formatoFecha(f.fecha))}</td><td>${esc(horario(f))}${notas.map((n) => `<small>${esc(n)}</small>`).join('')}</td><td class="r">${esc(fmtMinutos(minutosPagados(f)))}</td><td class="r">${esc(fmtSoles(montoClase(f, s.precio_hora)))}</td></tr>`
        })
        .join('')
      const filasExcl = excluidas.map((f) => `<tr class="x"><td>${esc(formatoFecha(f.fecha))}</td><td>${esc(horario(f))}</td><td colspan="2">Not paid: ${esc(f.motivo_exclusion)}</td></tr>`).join('')
      return `<section><header><h3>${esc(s.salon)}</h3><p>${esc(s.servicio ?? '')} · ${esc(tarifa(s))}${s.precio_ajustado ? ` (adjusted; standard ${esc(fmtSoles(s.precio_base))})` : ''}</p></header>
<table><thead><tr><th class="f">Date</th><th>Time</th><th class="r n">Hours</th><th class="r n">Amount</th></tr></thead><tbody>${filas || '<tr><td colspan="4">No paid classes.</td></tr>'}${filasExcl}</tbody>
<tfoot><tr><td colspan="2">Subtotal · ${pagadas.length} item${pagadas.length === 1 ? '' : 's'}</td><td class="r">${esc(fmtMinutos(s.minutos_pagables))}</td><td class="r">${esc(fmtSoles(s.monto))}</td></tr></tfoot></table></section>`
    })
    .join('')

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Payment report · ${esc(docente.docente)}</title><style>
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:system-ui,"Segoe UI",Arial,sans-serif;color:#1e1b2e;margin:0 auto;padding:32px;max-width:820px;font-size:12.5px;line-height:1.45}
.top{background:#410099;color:#fff;border-radius:14px;padding:20px 24px;display:flex;justify-content:space-between;align-items:flex-end;gap:16px}
.marca{font-size:11px;font-weight:700;letter-spacing:.18em;color:#cbb5ee}h1{font-size:22px;margin:6px 0 0}.top p{margin:2px 0 0;color:#e6dcf7}.der{text-align:right}
.cifras{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:10px;margin:12px 0 4px}.cifra{border:1px solid #e6dcf7;border-radius:12px;padding:12px 16px}
.cifra span{display:block;font-size:11px;color:#64748b}.cifra strong{font-size:20px;font-variant-numeric:tabular-nums}.cifra.t{background:#f4effc}.cifra.t strong{font-size:26px;color:#410099}
h2{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:#410099;margin:24px 0 8px}
section{border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;margin-bottom:12px}section header{background:#f8fafc;padding:10px 12px;border-bottom:1px solid #e2e8f0}
h3{font-size:13.5px;margin:0}section header p{margin:1px 0 0;color:#64748b;font-size:11.5px}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{padding:7px 12px;border-bottom:1px solid #eef1f6;text-align:left;vertical-align:top}
th{font-size:10.5px;color:#64748b;font-weight:600}th.f{width:130px}th.n{width:100px}.r{text-align:right}.b{font-weight:700}
small{display:block;color:#64748b;font-size:11px}tr.x td{color:#94a3b8;font-style:italic}tfoot td{font-weight:700;background:#f4effc;border-bottom:0}
.firmas{display:grid;grid-template-columns:1fr 1fr;gap:48px;margin-top:56px}.firmas div{border-top:1px solid #94a3b8;padding-top:6px;text-align:center;color:#64748b}
.pie{margin-top:20px;font-size:10.5px;color:#94a3b8;text-align:center}
@page{margin:12mm}@media print{body{padding:0;max-width:none}tr,section header,.firmas{break-inside:avoid}section header{break-after:avoid}thead{display:table-header-group}tfoot{display:table-row-group}section{overflow:visible}}</style></head><body>
<div class="top"><div><div class="marca">UNIVERSA</div><h1>Teacher payment report</h1><p>${esc(docente.docente)}</p></div><div class="der"><p>Payment period</p><p class="b">${esc(etiquetaPeriodo(periodo))}</p></div></div>
<div class="cifras"><div class="cifra t"><span>Total to pay</span><strong>${esc(fmtSoles(total))}</strong></div><div class="cifra"><span>Hours to pay</span><strong>${esc(fmtMinutos(minutos))}</strong></div><div class="cifra"><span>Classes and activities</span><strong>${cuantas}</strong></div></div>
<h2>Summary</h2><section><table><thead><tr><th>Classroom / activity</th><th class="r">Items</th><th class="r">Hours</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>${resumen}</tbody>
<tfoot><tr><td>Total</td><td class="r">${cuantas}</td><td class="r">${esc(fmtMinutos(minutos))}</td><td></td><td class="r">${esc(fmtSoles(total))}</td></tr></tfoot></table></section>
<h2>Detail</h2>${bloques}
<div class="firmas"><div>Administration</div><div>${esc(docente.docente)}</div></div>
<p class="pie">Amounts before bonuses or deductions · Generated on ${esc(formatoFecha(hoyLima()))}</p></body></html>`
}
const formatoFecha = (f) => corta(f, { weekday: 'short', month: 'short', day: 'numeric' })
