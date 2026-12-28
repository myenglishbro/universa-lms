// Revisión previa al pago: qué falta por curso y docente, estado del seguimiento, correo de pendientes y reporte para pagos.
import { contenidoPorSesion } from './courseAdvance.js'
import { etiquetaPeriodo, fmtMinutos, fmtSoles, hoyLima, moverPeriodo, periodoDe } from './horasDocentes.js'

const redondear = (n) => Math.round(n * 100) / 100
export const fechaCorta = (f) => new Date(`${f}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
const listaFechas = (fechas) => fechas.map(fechaCorta).join(', ')
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

export function sumarDias(fecha, dias) {
  const d = new Date(`${fecha}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

// En los primeros días de un periodo se revisa el que acaba de cerrar.
export function periodoARevisar(hoy) {
  const actual = periodoDe(hoy)
  return hoy <= sumarDias(actual.desde, 9) ? moverPeriodo(actual, -1) : actual
}

export const DIAS_PARA_CALIFICAR = 3

// Clases del salón con lo que toca en cada una según el Course Advance. null = el salón no tiene temario.
export function temarioDeSalon(ca, sesiones) {
  if (!ca) return null
  const contenido = contenidoPorSesion(ca, sesiones.map((s) => ({ id: s.id, fecha: s.fecha, hora: s.hora_inicio, tipo: s.tipo, cancelada: false })))
  return sesiones.flatMap((s) => {
    const c = contenido.get(s.id)?.clase
    return c ? [{ fecha: s.fecha, titulo: c.titulo ?? '', lineas: c.lines.map((l) => l.t) }] : []
  })
}

// Última clase que cumple la condición (una unidad o evaluación puede ocupar varias clases).
const ultimaFecha = (temario, cumple) => temario.reduce((f, c) => (cumple(c) && (!f || c.fecha > f) ? c.fecha : f), null)
const trabajaUnidad = (c, n) => [c.titulo, ...c.lineas].some((t) => Number(t.match(/^Unit (\d+)(?: ·|$)/)?.[1]) === n)
const LINEA_EVALUACION = { project: 'PROJECT', writing: 'WRITING TEST' }

// Separa las notas que ya deberían estar (su clase pasó hace 3 días o más) de la siguiente que viene.
export function notasDelCurso(notas, temario, hoy) {
  const debidas = []
  let proxima = null
  let total = 0
  const limite = sumarDias(hoy, -DIAS_PARA_CALIFICAR)
  const revisar = (e, unidad, nombre, fecha) => {
    if (!fecha) return
    if (fecha > limite) {
      if (!proxima || fecha < proxima.fecha) proxima = { nombre, fecha }
      return
    }
    total += 1
    const r = e.registradas[unidad] ?? { publicadas: 0, borradores: 0 }
    const faltan = Math.max(notas.alumnos - r.publicadas - r.borradores, 0)
    if (faltan || r.borradores) debidas.push({ nombre, fecha, faltan, borradores: r.borradores })
  }
  // La participación se registra clase por clase; su nota solo se puede publicar cuando pasó la última clase del módulo.
  const participacion = (e) => {
    const nombre = `${e.nombre} participation (${e.modulo_nombre})`
    const sinRegistro = (e.sin_participacion ?? []).filter((f) => f <= limite)
    const cerrado = Boolean(e.fin_modulo) && e.fin_modulo <= limite
    if (!sinRegistro.length && !cerrado) {
      if (e.fin_modulo && (!proxima || e.fin_modulo < proxima.fecha)) proxima = { nombre, fecha: e.fin_modulo }
      return
    }
    total += 1
    if (sinRegistro.length) {
      debidas.push({ nombre, fecha: sinRegistro.at(-1), detalle: `not recorded on ${listaFechas(sinRegistro)}` })
      return
    }
    const sinPublicar = notas.alumnos - (e.registradas['']?.publicadas ?? 0)
    if (sinPublicar > 0) debidas.push({ nombre, fecha: e.fin_modulo, detalle: `${sinPublicar} to publish` })
  }
  for (const e of notas.evaluaciones) {
    if (e.tipo === 'participacion') {
      participacion(e)
      continue
    }
    // Solo las «Unit N» se fechan por unidad. «Task 1» y «Task 2» del Writing son partes de la misma evaluación.
    const porUnidad = e.unidades.length > 0 && e.unidades.every((u) => /^Unit \d+$/.test(u))
    if (porUnidad) {
      const fechas = e.unidades.map((u) => ultimaFecha(temario, (c) => trabajaUnidad(c, Number(u.match(/\d+/)[0]))))
      e.unidades.forEach((u, i) => revisar(e, u, `${e.nombre} ${u}`, fechas[i]))
    } else {
      const marca = LINEA_EVALUACION[e.tipo] ?? 'MODULE TEST'
      const fecha = ultimaFecha(temario, (c) => c.lineas.some((t) => t.startsWith(`${marca} ${e.modulo}`)))
      for (const u of e.unidades.length ? e.unidades : ['']) revisar(e, u, `${e.nombre}${u ? ` ${u}` : ''} (${e.modulo_nombre})`, fecha)
    }
    if (e.participacion) participacion(e)
  }
  return { debidas, proxima, total }
}

// Proyectos del curso: el último que ya llegó y el siguiente. La fecha es la de su clase en el Course Advance.
export function proyectosDelCurso(temario, hoy) {
  const fechas = new Map()
  for (const c of temario ?? []) {
    for (const t of c.lineas) {
      const n = t.match(/^PROJECT (\d+)/)?.[1]
      if (n) fechas.set(Number(n), c.fecha)
    }
  }
  const lista = [...fechas].map(([numero, fecha]) => ({ numero, fecha })).sort((a, b) => a.fecha.localeCompare(b.fecha))
  return { actual: lista.filter((x) => x.fecha <= hoy).at(-1) ?? null, siguiente: lista.find((x) => x.fecha > hoy) ?? null }
}

export const nombreProyecto = (x) => `Project ${x.numero}: ${fechaCorta(x.fecha)}`

// Los materiales del proyecto (PPT o PDF en Resources) se revisan a mano.
function controlMateriales(c) {
  if (c.materiales_manual === true) return { estado: 'ok', texto: 'Complete' }
  if (c.materiales_manual === false) return { estado: 'pendiente', texto: 'Pending' }
  // Solo «no toca» cuando se sabe que el primer proyecto aún no llega; sin fechas, hay que revisarlo.
  return !c.proyectos?.actual && c.proyectos?.siguiente ? { estado: 'na', texto: 'Not due yet' } : REVISAR
}

const REVISAR = { estado: 'revisar', texto: 'To review' }

// ¿Se puede saber qué notas tocan? Hace falta temario, evaluaciones configuradas y estudiantes.
export const notasCalculables = (c) => Boolean(c.temario && c.notas?.alumnos && c.notas.evaluaciones.length)

function controlNotas(c, na, ok) {
  if (!c.notas) return na // suplente: las notas son del titular
  if (notasCalculables(c)) return c.notas_debidas.length ? { estado: 'pendiente', texto: `${c.notas_debidas.length} pending` } : ok
  if (c.notas_manual === true) return ok
  return c.notas_manual === false ? { estado: 'pendiente', texto: 'Pending' } : REVISAR
}

// «Dec 3 (Unit 07: Lesson A, Lesson B)»: la fecha con lo que tocaba ese día.
export function claseConTema(fecha, temario) {
  const c = temario?.find((x) => x.fecha === fecha)
  if (!c) return fechaCorta(fecha)
  const temas = c.lineas.filter((t) => !t.startsWith('(')).join(', ').replace(/^Unit \d+ · /, '')
  return `${fechaCorta(fecha)} (${[c.titulo, temas].filter(Boolean).join(': ')})`
}

// Columnas de control de un curso: { estado: 'ok' | 'pendiente' | 'revisar' | 'na', texto, fechas? }.
export function controles(c) {
  const na = { estado: 'na', texto: '—' }
  const ok = { estado: 'ok', texto: 'Complete' }
  if (c.tipo === 'adicional') return { video: na, notas: na, materiales: na, asistencia: na }
  if (c.tipo === 'paquete') {
    const n = c.sin_marca_paquete
    return { video: na, notas: na, materiales: na, asistencia: n ? { estado: 'pendiente', texto: `${n} not marked` } : ok }
  }
  const porClase = (fechas) => (fechas.length ? { estado: 'pendiente', texto: `${fechas.length} pending`, fechas } : ok)
  return {
    video: porClase(c.sin_video),
    notas: controlNotas(c, na, ok),
    materiales: controlMateriales(c),
    asistencia: porClase(c.sin_asistencia),
  }
}

export const detalleNota = (n) => n.detalle ?? [n.faltan && `${n.faltan} to enter`, n.borradores && `${n.borradores} to publish`].filter(Boolean).join(', ')

// Lo que el docente tiene que actualizar en un curso, en frases. Vacío = curso al día.
export function pendientesCurso(c) {
  const k = controles(c)
  const lista = []
  if (k.asistencia.estado === 'pendiente') {
    lista.push(c.tipo === 'paquete' ? `Mark ${plural(c.sin_marca_paquete, 'class', 'classes')} as held` : `Record attendance: ${listaFechas(c.sin_asistencia)}`)
  }
  if (k.video.estado === 'pendiente') lista.push(`Upload recordings: ${listaFechas(c.sin_video)}`)
  if (k.notas.estado === 'pendiente') {
    if (!notasCalculables(c)) lista.push('Enter and publish the grades of this course')
    else for (const n of c.notas_debidas) lista.push(n.detalle ? `${n.nombre}: ${n.detalle}` : `Grades – ${n.nombre}, class of ${fechaCorta(n.fecha)}: ${detalleNota(n)}`)
  }
  if (k.materiales.estado === 'pendiente') {
    const x = c.proyectos?.actual ?? c.proyectos?.siguiente
    lista.push(`Upload the project materials (PPT or PDF) to Resources${x ? ` – Project ${x.numero}, class of ${fechaCorta(x.fecha)}` : ''}`)
  }
  return lista
}

// Cuántas cosas tocaban a la fecha y cuántas están hechas. Lo que falta revisar cuenta como no cumplido.
export function avanceCurso(c) {
  const k = controles(c)
  let total = 0
  let hechas = 0
  let porRevisar = 0
  const sumar = (t, faltan) => {
    total += t
    hechas += Math.max(t - faltan, 0)
  }
  const control = ({ estado }) => {
    if (estado === 'revisar') porRevisar += 1
    if (estado !== 'na') sumar(1, estado === 'ok' ? 0 : 1)
  }
  if (c.tipo === 'paquete') sumar(c.dictadas + c.sin_marca_paquete, c.sin_marca_paquete)
  if (c.tipo === 'salon') {
    sumar(c.clases, c.sin_video.length)
    sumar(c.clases, c.sin_asistencia.length)
    if (c.notas && notasCalculables(c)) sumar(c.notas_total, c.notas_debidas.length)
    else control(k.notas)
    control(k.materiales)
  }
  return { total, hechas, porRevisar }
}

// Porcentaje hacia abajo (solo es 100 si no falta nada) con su carita. null = no había nada que revisar.
export function carita({ total, hechas, porRevisar = 0 }) {
  if (!total) return null
  const pct = Math.floor((hechas / total) * 100)
  const soloRevisar = porRevisar > 0 && total - hechas === porRevisar
  const cara = pct === 100 ? '😄' : soloRevisar ? '🧐' : pct >= 75 ? '🙂' : pct >= 50 ? '😐' : '😟'
  const texto = pct === 100 ? 'All done to date' : [`${100 - pct}% to go`, porRevisar && `${porRevisar} to review`].filter(Boolean).join(' · ')
  return { pct, cara, texto }
}

// Agrupa las filas por docente y decide el estado de su seguimiento.
export function agruparRevision({ cursos, revisiones, faltas }, hoy = hoyLima(), temarios = {}) {
  const mapa = new Map()
  for (const c of cursos) {
    if (!mapa.has(c.docente_id)) mapa.set(c.docente_id, { docente_id: c.docente_id, docente: c.docente, correo: c.correo, cursos: [] })
    const temario = temarios[c.grupo_id] ?? null
    const { debidas, proxima, total } = c.notas && temario ? notasDelCurso(c.notas, temario, hoy) : { debidas: [], proxima: null, total: 0 }
    const curso = { ...c, temario, notas_total: total, notas_debidas: debidas, proxima, proyectos: proyectosDelCurso(temario, hoy) }
    mapa.get(c.docente_id).cursos.push({ ...curso, pendientes: pendientesCurso(curso), avance: avanceCurso(curso) })
  }
  return [...mapa.values()].map((d) => {
    const revision = revisiones.find((r) => r.docente_id === d.docente_id) ?? null
    const pct = Number(revision?.descuento_pct) || 0
    const lista = d.cursos.map((c) => {
      const descuento = c.pendientes.length && c.monto != null ? redondear((c.monto * pct) / 100) : 0
      return { ...c, descuento, neto: c.monto == null ? null : redondear(c.monto - descuento) }
    })
    const suma = (k) => redondear(lista.reduce((a, c) => a + (Number(c[k]) || 0), 0))
    const pendientes = lista.reduce((a, c) => a + c.pendientes.length, 0)
    const limite = revision?.fecha_nueva ?? revision?.fecha_limite
    const enCursos = (k) => lista.reduce((a, c) => a + c.avance[k], 0)
    const avance = { total: enCursos('total'), hechas: enCursos('hechas'), porRevisar: enCursos('porRevisar') }
    const estado = !pendientes ? (avance.porRevisar ? 'revisar' : 'listo') : !revision?.solicitado_at ? 'solicitar' : limite && hoy > limite ? 'vencido' : 'esperando'
    return { ...d, avance, cursos: lista, revision, pendientes, estado, limite, monto: suma('monto'), descuento: suma('descuento'), neto: suma('neto'), faltas: faltas.filter((f) => f.docente_id === d.docente_id) }
  })
}

// Correo al docente con lo que falta, curso por curso, y la fecha límite.
export function correoPendientes(d, periodo, { limite, descuento = 0, hoy = hoyLima() }) {
  const bloques = d.cursos.filter((c) => c.pendientes.length).map((c) => `${c.curso}\n${c.pendientes.map((p) => `  • ${p}`).join('\n')}`)
  const consecuencia =
    Number(descuento) > 0
      ? `We will review again after that date. If items are still missing, payment for those courses will be processed with a ${Number(descuento)}% discount.`
      : 'We will review again after that date. If items are still missing, your payment will be processed with a discount.'
  return {
    asunto: `Pending items before your payment (${etiquetaPeriodo(periodo)}) – due ${fechaCorta(limite)}`,
    cuerpo: `Hello ${d.docente},\n\nToday, ${fechaCorta(hoy)}, we reviewed your courses for the ${etiquetaPeriodo(periodo)} payment period. Please update the following by ${fechaCorta(limite)}:\n\n${bloques.join('\n\n')}\n\n${consecuencia}\n\nThank you,\nUniversa Administration`,
  }
}

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export const ETIQUETA_ESTADO = { listo: 'Ready to pay', revisar: 'Needs your review', solicitar: 'Request pending items', esperando: 'Waiting for teacher', vencido: 'Deadline passed' }

// Notas de asistencia del docente en un curso: falta de marca y tardanzas.
export function notasDocente(c) {
  return [
    c.sin_marca.length && `No entry mark: ${listaFechas(c.sin_marca)}`,
    c.tardanzas && `Late ${plural(c.tardanzas, 'time', 'times')} (${c.minutos_tarde} min)`,
  ].filter(Boolean)
}

// Suplencias del curso, con quién apoyó (o a quién apoyó) y en qué fechas.
export function sustituciones(c) {
  // Una frase por docente y motivo: «Substituted by Luis: Dec 3, Dec 10 (sick leave)».
  const frases = (lista, texto) => {
    const grupos = new Map()
    for (const r of lista) {
      const clave = JSON.stringify([r.docente, r.motivo ?? ''])
      grupos.set(clave, [...(grupos.get(clave) ?? []), r.fecha])
    }
    return [...grupos].map(([clave, fechas]) => {
      const [docente, motivo] = JSON.parse(clave)
      return `${texto} ${docente}: ${listaFechas(fechas)} (${motivo || 'no reason recorded'})`
    })
  }
  return [...frases(c.reemplazado, 'Substituted by'), ...frases(c.cubrio, 'Covered for')]
}

// Reporte imprimible para el área de pagos, detallado por docente y curso.
export function reporteRevisionHtml(docentes, periodo, hoy = hoyLima()) {
  const total = (k) => redondear(docentes.reduce((a, d) => a + d[k], 0))
  const celda = (k, detalle = []) => `<td class="${k.estado}">${esc(k.estado === 'ok' ? '✓' : k.texto)}${detalle.map((t) => `<small>${esc(t)}</small>`).join('')}</td>`
  const fechas = (k) => (k.fechas ? [listaFechas(k.fechas)] : [])
  const bloques = docentes
    .map((d) => {
      const filas = d.cursos
        .map((c) => {
          const k = controles(c)
          const supl = sustituciones(c).map((s) => `<small>${esc(s)}</small>`).join('') || '—'
          const obs = [...notasDocente(c), c.observaciones].filter(Boolean)
          return `<tr><td><b>${esc(c.curso)}</b><small>${esc(fmtMinutos(c.minutos))}</small>${carita(c.avance) ? `<small>${carita(c.avance).cara} ${carita(c.avance).pct}%</small>` : ''}</td>${celda(k.video, fechas(k.video))}${celda(k.notas, c.notas_debidas.map((n) => `${n.nombre}: ${detalleNota(n)}`))}${celda(k.materiales, [c.proyectos.actual, c.proyectos.siguiente].filter(Boolean).map(nombreProyecto))}${celda(k.asistencia, fechas(k.asistencia))}<td>${supl}</td><td>${obs.map((o) => `<small>${esc(o)}</small>`).join('') || '—'}</td><td class="r">${esc(fmtSoles(c.monto))}${c.descuento ? `<small>− ${esc(fmtSoles(c.descuento))}</small><b>${esc(fmtSoles(c.neto))}</b>` : ''}</td></tr>`
        })
        .join('')
      const a = carita(d.avance)
      const faltas = d.faltas.length ? `<p class="falta">Absences / cancellations: ${esc(d.faltas.map((f) => `${fechaCorta(f.fecha)} ${f.nombre}`).join('; '))}</p>` : ''
      const comentario = d.revision?.comentario ? `<p class="comentario"><b>Comment:</b> ${esc(d.revision.comentario)}</p>` : ''
      const plazo = d.estado === 'listo' || d.estado === 'revisar' ? '' : d.limite ? ` · due ${fechaCorta(d.limite)}` : ''
      return `<section><header><h3>${a ? `${a.cara} ` : ''}${esc(d.docente)}${a ? ` · ${a.pct}%` : ''}</h3><p>${esc(ETIQUETA_ESTADO[d.estado] + plazo)}</p></header>${comentario}${faltas}
<table><thead><tr><th>Course</th><th>Videos</th><th>Grades</th><th>Materials</th><th>Attendance</th><th>Substitution</th><th>Observations</th><th class="r">Amount</th></tr></thead><tbody>${filas}</tbody>
<tfoot><tr><td colspan="7">Total to pay${d.descuento ? ` (discount ${esc(fmtSoles(d.descuento))})` : ''}</td><td class="r">${esc(fmtSoles(d.neto))}</td></tr></tfoot></table></section>`
    })
    .join('')
  const sinRevisar = docentes.filter((d) => d.avance.porRevisar).length
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Payment review · ${esc(etiquetaPeriodo(periodo))}</title><style>
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:system-ui,"Segoe UI",Arial,sans-serif;color:#1e1b2e;margin:0 auto;padding:24px;max-width:1080px;font-size:11.5px;line-height:1.4}
.top{background:#410099;color:#fff;border-radius:14px;padding:18px 22px;display:flex;justify-content:space-between;align-items:flex-end;gap:16px}
.marca{font-size:11px;font-weight:700;letter-spacing:.18em;color:#cbb5ee}h1{font-size:20px;margin:4px 0 0}.top p{margin:0;color:#e6dcf7}.der{text-align:right}.der strong{font-size:26px;color:#fff;display:block}
section{border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;margin-top:12px}section header{display:flex;justify-content:space-between;align-items:center;background:#f8fafc;padding:8px 10px}
h3{font-size:13.5px;margin:0}header p{margin:0;font-weight:600;color:#410099}.comentario{margin:0;padding:6px 10px;white-space:pre-wrap;background:#f4effc}.falta{margin:0;padding:6px 10px;color:#b45309}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{padding:6px 8px;border-top:1px solid #eef1f6;text-align:left;vertical-align:top}
th{font-size:10px;color:#64748b;text-transform:uppercase}.r{text-align:right;white-space:nowrap}small{display:block;color:#64748b;font-size:10.5px}
td.ok{color:#047857;font-weight:700}td.pendiente{color:#b45309;font-weight:700;background:#fff7ed}td.na{color:#94a3b8}td.revisar{color:#410099;font-weight:700}tfoot td{font-weight:700;background:#f4effc}
@page{size:A4 landscape;margin:10mm}@media print{body{padding:0;max-width:none}tr,section header{break-inside:avoid}section header{break-after:avoid}section{overflow:visible}}</style></head><body>
<div class="top"><div><div class="marca">UNIVERSA</div><h1>Teacher payment review</h1><p>${esc(etiquetaPeriodo(periodo))} · reviewed ${esc(fechaCorta(hoy))}</p>${sinRevisar ? `<p><b>${sinRevisar} teacher(s) still have items to review: amounts are not final.</b></p>` : ''}</div><div class="der"><p>Total to pay</p><strong>${esc(fmtSoles(total('neto')))}</strong><p>${total('descuento') ? `Discounts ${esc(fmtSoles(total('descuento')))} · ` : ''}${docentes.length} teacher${docentes.length === 1 ? '' : 's'}</p></div></div>
${bloques}</body></html>`
}
