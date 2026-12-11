// Tablero del coordinador académico: definición de cada indicador, línea base y semáforo.
// Los números los calcula SQL (admin_kpi_coordinador); aquí solo se interpretan. Todo son agregados del área, sin nombres.

import { MIN_RESPUESTAS_CONFIABLES } from './encuestas.js'

const get = (obj, ruta) => ruta.split('.').reduce((o, k) => (o == null ? null : o[k]), obj)

// `peso` suma 100 entre los indicadores que puntúan. `mejor`: 'alto' o 'bajo'. `tolAbs`: margen mínimo (en la unidad del indicador) para el ámbar.
// `muestra`: cuántos casos hacen falta en el mes para poder juzgar; con menos, el indicador se muestra pero no puntúa (un 100 % sobre 1 caso no dice nada).
// Pesos pensados para ser justos: lo que el coordinador controla directamente (programar, reprogramar, cerrar) pesa más (55);
// lo que hace sobre todo el docente (marca, puntualidad) pesa poco (10) y la encuesta (20) depende en buena parte de quién enseña.
export const KPIS = [
  { id: 'cumplimiento', grupo: 'Operation', nombre: 'Classes held', ruta: 'clases.cumplimiento', unidad: '%', mejor: 'alto', peso: 20, tolAbs: 0,
    muestra: { ruta: 'clases.vencidas', min: 20, texto: 'classes due' },
    formula: 'Held classes ÷ classes that were due this month (held + cancelled without a make-up + not closed). A cancelled class that already has its make-up class does not count against.', fuente: 'Class sessions (status held / cancelled / scheduled)' },
  { id: 'recuperacion', grupo: 'Operation', nombre: 'Cancelled classes made up', ruta: 'recuperacion.porcentaje', unidad: '%', mejor: 'alto', peso: 10, tolAbs: 0,
    muestra: { ruta: 'clases.canceladas', min: 3, texto: 'cancelled classes' },
    formula: 'Cancelled classes that already have a make-up class ÷ cancelled classes.', fuente: 'Class sessions (make-up link)' },
  { id: 'sin_cerrar', grupo: 'Operation', nombre: 'Classes left open', ruta: 'clases.sin_cerrar', unidad: '', mejor: 'bajo', peso: 10, tolAbs: 2,
    formula: 'Classes whose date has passed and are still “scheduled” (not marked held or cancelled).', fuente: 'Class sessions' },
  { id: 'evidencia', grupo: 'Class supervision', nombre: 'Classes with complete evidence', ruta: 'evidencia.porcentaje_completas', unidad: '%', mejor: 'alto', peso: 8, tolAbs: 0,
    muestra: { ruta: 'evidencia.clases', min: 20, texto: 'classes whose recording was due' },
    formula: 'Held classes with attendance recorded, the topic written and the recording uploaded within 24 hours of the class ÷ held classes whose recording deadline has passed.', fuente: 'Attendance, class records and course recordings' },
  { id: 'grabacion', grupo: 'Class supervision', nombre: 'Recordings uploaded within 24 h', ruta: 'evidencia.porcentaje_grabacion', unidad: '%', mejor: 'alto', peso: 7, tolAbs: 0,
    muestra: { ruta: 'evidencia.clases', min: 20, texto: 'classes whose recording was due' },
    formula: 'Recordings uploaded no later than 24 hours after the class ended ÷ held classes whose deadline has passed (a missing recording counts as not on time).', fuente: 'Course recordings linked to each class' },
  { id: 'observados', grupo: 'Class supervision', nombre: 'Teachers observed this month', ruta: 'supervision.porcentaje_observados', unidad: '%', mejor: 'alto', peso: 10, tolAbs: 0,
    muestra: { ruta: 'supervision.docentes_activos', min: 3, texto: 'active teachers' },
    formula: 'Teachers with at least one logged class observation this month ÷ teachers who taught this month.', fuente: 'Class observations' },
  { id: 'seguimiento', grupo: 'Class supervision', nombre: 'Agreements followed up', ruta: 'supervision.porcentaje_seguimiento', unidad: '%', mejor: 'alto', peso: 5, tolAbs: 0,
    muestra: { ruta: 'supervision.seguimientos', min: 2, texto: 'follow-ups due' },
    formula: 'Observation agreements whose follow-up date fell this month and were marked as done ÷ agreements whose follow-up date fell this month.', fuente: 'Class observations' },
  { id: 'cobertura_marca', grupo: 'Class supervision', nombre: 'Held classes with teacher check-in', ruta: 'marcas.cobertura', unidad: '%', mejor: 'alto', peso: 3, tolAbs: 0,
    muestra: { ruta: 'marcas.realizadas', min: 20, texto: 'held classes' },
    formula: 'Held classes with a teacher check-in ÷ held classes.', fuente: 'Teacher check-ins' },
  { id: 'puntualidad', grupo: 'Class supervision', nombre: 'Teacher punctuality', ruta: 'marcas.puntualidad', unidad: '%', mejor: 'alto', peso: 3, tolAbs: 0,
    muestra: { ruta: 'marcas.con_marca', min: 10, texto: 'check-ins' },
    formula: 'Check-ins at most 5 minutes after the start time ÷ check-ins.', fuente: 'Teacher check-ins vs. class start' },
  { id: 'tickets_a_tiempo', grupo: 'Coordination', nombre: 'Tasks done by their deadline', ruta: 'tickets.porcentaje_a_tiempo', unidad: '%', mejor: 'alto', peso: 8, tolAbs: 0,
    muestra: { ruta: 'tickets.con_limite', min: 5, texto: 'tasks with a due date' },
    formula: 'Tasks closed this month on or before their due date ÷ tasks closed that had a due date. Whole Task Board.', fuente: 'Task Board' },
  { id: 'horas_resolucion', grupo: 'Coordination', nombre: 'Hours to close a task', ruta: 'tickets.horas_resolucion', unidad: ' h', mejor: 'bajo', peso: 4, tolAbs: 4,
    muestra: { ruta: 'tickets.cerrados', min: 3, texto: 'closed tasks' },
    formula: 'Average hours between creating and closing a task (closed this month). Whole Task Board.', fuente: 'Task Board' },
  { id: 'satisfaccion', grupo: 'Quality', nombre: 'Class satisfaction (1–5)', ruta: 'encuestas.promedio', unidad: '', mejor: 'alto', peso: 12, tolAbs: 0.1,
    muestra: { ruta: 'encuestas.respuestas', min: MIN_RESPUESTAS_CONFIABLES, texto: 'survey responses' },
    formula: 'Average “overall” rating students gave to the classes of the month.', fuente: 'Class feedback' },
]

// Por qué cada indicador le toca al coordinador (función del Anexo 01 del contrato), qué mirar, pasos concretos y dónde hacerlo.
// El docente es quien dicta, marca y llega a tiempo; el coordinador responde por supervisarlo, detectarlo y actuar.
export const GUIA = {
  cumplimiento: {
    porque: 'Annex 01 (directing academic activities): the coordinator supervises that courses run as planned, handles incidents and reschedules classes. A class that does not happen is a service not delivered.',
    revisar: 'Every day, check yesterday’s classes: were they held? If one did not happen, cancel it in the system and schedule its make-up right away. Before a class, if a teacher cannot teach, assign a substitute.',
    pasos: [
      'Each morning, open the Agenda and review yesterday’s classes. Anything not held must be closed as cancelled the same day.',
      'For every cancellation, schedule the make-up class in the same step (the cancel dialog proposes a date).',
      'When a teacher warns they cannot teach, assign a substitute before the class (open the classroom’s calendar and assign a replacement).',
      'Look for classrooms or teachers that cancel often and find the cause: availability, schedule, or a recurring technical problem.',
    ],
    donde: 'Agenda · Group classrooms (calendar of each classroom)',
  },
  recuperacion: {
    porque: 'Annex 01: the coordinator manages the rescheduling of classes. A class cancelled and never made up is a paid class the student never received.',
    revisar: 'Every week, list the cancelled classes that have no make-up class and schedule each one. Do it when you cancel, not later.',
    pasos: [
      'Every Monday, go through last week’s cancelled classes and check each one has a make-up class.',
      'Pick a date that works for both the teacher and the students; accept the proposed date when it fits.',
      'If no date fits, tell the students and note why, so the make-up does not get forgotten.',
      'Do not leave make-ups for the end of the cycle: the later they are, the less likely students attend.',
    ],
    donde: 'Group classrooms (calendar: cancelled classes)',
  },
  sin_cerrar: {
    porque: 'Annex 01: the coordinator supervises the academic planning and reports on it. If past classes stay “scheduled”, the platform cannot know what really happened and every other number is distorted.',
    revisar: 'Every day, bring this number to zero: mark each past class as held or cancelled in its classroom calendar. Teacher check-ins help you confirm which ones happened.',
    pasos: [
      'Make “zero classes left open” a daily habit: filter classes with a past date that are still scheduled.',
      'Mark each past class as held (or cancelled) in its classroom calendar. Teacher check-ins show which classes really took place.',
      'For any class you cannot confirm, ask the teacher the same day and close it as held or cancelled.',
      'If one teacher or classroom leaves classes open again and again, talk to them.',
    ],
    donde: 'Group classrooms (calendar: mark a class as held) · Agenda',
  },
  cobertura_marca: {
    porque: 'The teacher is the one who checks in, but Annex 01 makes the coordinator verify teachers’ schedules, attendance and punctuality, and the evidence of classes taught.',
    revisar: 'Make sure teachers actually connect and check in. Each week, find held classes with no check-in, ask the teacher, and correct the record if the class did happen.',
    pasos: [
      'Remind all teachers at the start of every cycle that checking in is mandatory and how to do it.',
      'Every week, list held classes without a check-in and ask each teacher whether they connected.',
      'If the class did happen, correct the record; if it did not, treat it as a cancellation and schedule the make-up.',
      'Escalate with HR only for repeated cases, after talking to the teacher.',
    ],
    donde: 'Teachers · Teacher hours',
  },
  puntualidad: {
    porque: 'The teacher is the one who arrives late; the coordinator answers for supervising it (Annex 01: verify schedules, attendance and punctuality) and for acting on it.',
    revisar: 'Look for teachers who check in late again and again. Talk to them and agree a change. When a delay is expected, arrange cover in time.',
    pasos: [
      'Every week, look for the same teachers checking in late repeatedly, not isolated delays.',
      'Talk to them privately, understand the cause (schedule, connection, overlapping classes) and agree a concrete change.',
      'If the cause is a schedule overlap, fix it in the teacher’s availability.',
      'When a delay is announced, arrange a substitute or warn the students.',
    ],
    donde: 'Teachers · Teacher hours',
  },
  tickets_a_tiempo: {
    porque: 'Annex 01: the coordinator follows up on commitments and coordinates solving academic incidents. A task that expires without being closed or renegotiated is a commitment not followed up.',
    revisar: 'Give every task a realistic due date. Review the Task Board daily and, before something expires, finish it or renegotiate the date.',
    pasos: [
      'Always set a due date when creating a task: tasks without one are not measured and tend to be forgotten.',
      'Be realistic when setting dates; it is better to agree a later date than to miss an early one.',
      'Review the Task Board every morning and sort by due date.',
      'If something cannot be done on time, change the date and tell whoever is waiting, before it expires.',
    ],
    donde: 'Task Board',
  },
  horas_resolucion: {
    porque: 'Annex 01: the coordinator attends and coordinates the resolution of academic incidents. The time an issue stays open is how long a teacher or student waits for an answer.',
    revisar: 'Handle urgent items first, do not leave tasks “waiting” without a reason, and close each one as soon as it is resolved.',
    pasos: [
      'Triage new tasks every morning: urgent and high priority first.',
      'Do not leave tasks “on hold” without writing why and until when.',
      'Close each task as soon as it is resolved; a task done but left open inflates the time.',
      'Split big tasks into smaller ones so that progress is visible and they close sooner.',
    ],
    donde: 'Task Board',
  },
  satisfaccion: {
    porque: 'Annex 01: the coordinator analyses satisfaction surveys and checks the quality and consistency of the service. The rating depends on who teaches, and the coordinator assigns, supports and develops those teachers.',
    revisar: 'Read the surveys every month. Talk to teachers with low ratings, share what the best-rated teachers do, and assign teachers by specialty.',
    pasos: [
      'Open Class feedback every month and compare teachers; look at the criteria (clarity, participation, pace), not only the overall rating.',
      'Talk to teachers with sustained low ratings and agree one concrete change; observe one of their classes.',
      'Share the practices of the best-rated teachers in a feedback meeting.',
      'Check that the survey response rate is healthy; with few responses the rating is not reliable.',
    ],
    donde: 'Class feedback · Teachers',
  },
}

GUIA.evidencia = {
  porque: 'Annex 01: the coordinator verifies that the course advance is followed and supervises the evidence of the classes taught (attendance, topic and recording). The teacher produces it; the coordinator makes sure it exists.',
  revisar: 'Open Class supervision every day and check the last few days: which held classes lack attendance, a topic or a recording.',
  pasos: [
    'Open Class supervision each morning and look at the last 7 days.',
    'Message the teacher the same day with the exact class and what is missing (attendance, topic or recording).',
    'Look for patterns: the same teacher missing evidence again and again needs a conversation, not another reminder.',
    'At the start of each cycle, restate the rule to every teacher: attendance, topic and recording within 24 hours of the class.',
  ],
  donde: 'Class supervision (Evidence tab)',
  decir: 'Many classes are missing their attendance, topic or recording. Check the list every day and chase each teacher the same day.',
  preguntar: 'Which teachers are behind with their evidence, and is it forgetfulness or a technical problem?',
  plazo: 'Backlog cleared within 1 week',
}
GUIA.grabacion = {
  porque: 'Annex 01: the coordinator supervises that teachers send the evidence of the classes taught. The recording is what lets students catch up and lets the coordinator review the class.',
  revisar: 'Check pending recordings every day: a recording is due 24 hours after the class ends.',
  pasos: [
    'Each morning, open the Evidence tab and look at recordings marked “missing” (over 24 h).',
    'Ask the teacher to upload it today; if the recording failed, agree what to do (re-record a summary, notify students).',
    'If uploading is hard for a teacher, find out why: link permissions, file size, or not knowing how.',
    'Keep a tutorial for teachers on how to upload recordings to the course.',
  ],
  donde: 'Class supervision (Evidence tab) · Group classrooms (course content)',
  decir: 'Recordings are being uploaded after the 24-hour limit or not at all. Students depend on them, so chase each missing one daily.',
  preguntar: 'Which recordings are missing and why? Is there a recurring technical cause?',
  plazo: 'Missing recordings uploaded within 3 days',
}
GUIA.observados = {
  porque: 'Annex 01: the coordinator supervises and evaluates teacher performance, observes classes, reviews the materials taught and holds feedback meetings. Observing is the coordinator’s own action, not the teacher’s.',
  revisar: 'Plan the month: every teacher who teaches should be observed at least once, live or from a recording, and each observation logged.',
  pasos: [
    'At the start of the month, list the teachers and schedule at least one observation each (start with new teachers and those with low ratings).',
    'Use the monthly recording sample in Class supervision to pick classes without bias.',
    'Log each observation right after, with strengths, what to improve and agreements.',
    'Hold the feedback meeting within a week and set a follow-up date.',
  ],
  donde: 'Class supervision (Observations tab)',
  decir: 'Too few teachers were observed this month. Every teacher should be observed at least once a month; schedule the missing ones this week.',
  preguntar: 'Which teachers have not been observed, and when will you observe each one?',
  plazo: 'Calendar of observations within 3 days',
}
GUIA.seguimiento = {
  porque: 'Annex 01: the coordinator holds feedback meetings and records the follow-up of the agreements made. An agreement that is never checked changes nothing.',
  revisar: 'Every observation with agreements needs a follow-up date; on that date, check whether the agreement was met and close it.',
  pasos: [
    'Always set a follow-up date when you log agreements.',
    'On the date, check the agreement (observe again or review a recording) and mark it as done.',
    'If it was not met, talk to the teacher again and set a new date; escalate to HR only after repeated cases.',
    'Review overdue follow-ups every week.',
  ],
  donde: 'Class supervision (Observations tab)',
  decir: 'There are agreements with teachers whose follow-up date has passed without being checked. Close each one this week.',
  preguntar: 'Which agreements are overdue, and what happened with each?',
  plazo: 'Overdue follow-ups closed within 1 week',
}

// Para quien dirige: qué decirle al coordinador, qué preguntarle y en qué plazo pedir respuesta (cada indicador).
Object.assign(GUIA.cumplimiento, {
  decir: 'Classes are not being held at the usual rate. I need to know where classes were lost this month and why, and a plan so that every cancelled class gets a make-up date.',
  preguntar: 'Which classrooms or teachers concentrate the cancellations, and what is the cause?',
  plazo: 'Answer within 1 week',
})
Object.assign(GUIA.recuperacion, {
  decir: 'Cancelled classes are not being made up. I want every cancelled class of this month with a make-up date.',
  preguntar: 'Which cancelled classes still have no make-up, and what is blocking them?',
  plazo: 'List with dates within 1 week',
})
Object.assign(GUIA.sin_cerrar, {
  decir: 'There are classes whose date has passed that still show as scheduled. Close them today and make closing the previous day’s classes a daily routine.',
  preguntar: 'Why were these classes left open, and what will you change so it does not repeat?',
  plazo: 'Cleared by tomorrow',
})
Object.assign(GUIA.cobertura_marca, {
  decir: 'Many held classes have no teacher check-in. Find out whether the teachers are really connecting, and remind them that checking in is mandatory.',
  preguntar: 'Do the classes without a check-in really happen? Which teachers are involved?',
  plazo: 'Report within 1 week',
})
Object.assign(GUIA.puntualidad, {
  decir: 'Some teachers are starting late. Identify the repeat cases, talk to them, and tell me what you agreed.',
  preguntar: 'Is it the same teachers every week? What is the cause: schedule, connection, overlapping classes?',
  plazo: 'Conversations held within 2 weeks',
})
Object.assign(GUIA.tickets_a_tiempo, {
  decir: 'Tasks are closing after their due date. Review the Task Board every day and renegotiate dates before they expire.',
  preguntar: 'Which tasks expired and why: unrealistic dates, or too much work?',
  plazo: 'Overdue tasks resolved within 1 week',
})
Object.assign(GUIA.horas_resolucion, {
  decir: 'Tasks are taking longer than usual to close. Tell me which ones are blocked and what you need from me.',
  preguntar: 'Which open tasks have been waiting the longest, and who is each waiting for?',
  plazo: 'Blocked tasks listed within 1 week',
})
Object.assign(GUIA.satisfaccion, {
  decir: 'Students are rating classes lower than usual. Review the surveys, tell me which teachers are behind it and what support you will give them.',
  preguntar: 'Which teachers have a sustained low rating, and what is the plan for each?',
  plazo: 'Plan within 2 weeks',
})

// Qué datos de contexto acompañan a cada indicador (se muestran dentro de su tarjeta, para leerlo bien).
export const CONTEXTO_DE = {
  cumplimiento: ['reemplazos'],
  evidencia: ['asistencia'],
  satisfaccion: ['respuesta', 'respuestas'],
  tickets_a_tiempo: ['tk_cerrados', 'tk_creados'],
  horas_resolucion: ['tk_creados'],
}

// Lectura de la nota global: qué significa el número y qué tan urgente es.
export function veredicto(nota) {
  if (nota == null) return { nivel: 'sin', titulo: 'Not enough history yet', texto: 'There is no earlier month to compare against, so no score yet.' }
  if (nota >= 75) return { nivel: 'bien', titulo: 'On track', texto: 'Most indicators are at or above their usual level.' }
  if (nota >= 50) return { nivel: 'atencion', titulo: 'Needs attention', texto: 'Several indicators are below their usual level. Talk to the coordinator about the priorities.' }
  return { nivel: 'accion', titulo: 'Action needed', texto: 'Most indicators are clearly below their usual level. Ask for a plan this week.' }
}

// Datos de contexto: no puntúan (dependen de más cosas que el coordinador), pero explican un mes raro.
export const CONTEXTO = [
  { id: 'respuesta', nombre: 'Survey response rate', ruta: 'encuestas.tasa_respuesta', unidad: '%' },
  { id: 'respuestas', nombre: 'Survey responses', ruta: 'encuestas.respuestas', unidad: '' },
  { id: 'asistencia', nombre: 'Student attendance', ruta: 'asistencia.porcentaje', unidad: '%' },
  { id: 'reemplazos', nombre: 'Classes taught by a substitute', ruta: 'reemplazos.porcentaje', unidad: '%' },
  { id: 'notas', nombre: 'Grades published', ruta: 'notas.publicadas', unidad: '' },
  { id: 'borradores', nombre: 'Draft grades older than 7 days (today)', ruta: 'notas.borradores_antiguos_hoy', unidad: '' },
  { id: 'tk_cerrados', nombre: 'Tasks closed', ruta: 'tickets.cerrados', unidad: '' },
  { id: 'tk_creados', nombre: 'Tasks created', ruta: 'tickets.creados', unidad: '' },
]

export const valorDe = (mes, ruta) => {
  const v = get(mes, ruta)
  return v == null || Number.isNaN(Number(v)) ? null : Number(v)
}

// Línea base: promedio de los meses anteriores que tienen dato. null si no hay ninguno.
export function lineaBase(meses, indice, ruta) {
  const previos = meses.slice(0, indice).map((m) => valorDe(m, ruta)).filter((v) => v != null)
  return previos.length ? previos.reduce((s, v) => s + v, 0) / previos.length : null
}

export const TOLERANCIA = 0.1

// 'verde' | 'ambar' | 'rojo' | 'sin'. Verde: igual o mejor que la base; ámbar: hasta 10 % peor (o el margen mínimo del indicador); rojo: peor.
export function estadoDe(valor, base, { mejor, tolAbs = 0 }, tol = TOLERANCIA) {
  if (valor == null || base == null) return 'sin'
  const margen = Math.max(Math.abs(base) * tol, tolAbs)
  if (mejor === 'alto') return valor >= base ? 'verde' : valor >= base - margen ? 'ambar' : 'rojo'
  return valor <= base ? 'verde' : valor <= base + margen ? 'ambar' : 'rojo'
}

const PUNTOS = { verde: 100, ambar: 50, rojo: 0 }

// Detalle por indicador y nota global ponderada (0–100) del mes `indice`. Los indicadores sin dato o sin base no entran en la nota.
export function evaluarMes(meses, indice) {
  const mes = meses[indice]
  const filas = KPIS.map((k) => {
    const valor = valorDe(mes, k.ruta)
    const base = lineaBase(meses, indice, k.ruta)
    const serie = meses.map((m) => valorDe(m, k.ruta))
    const casos = k.muestra ? (valorDe(mes, k.muestra.ruta) ?? 0) : null
    const pocos = k.muestra != null && casos < k.muestra.min
    const estado = pocos ? 'sin' : estadoDe(valor, base, k)
    return { ...k, ...GUIA[k.id], valor, base, serie, casos, pocos, estado }
  })
  const puntuan = filas.filter((f) => f.estado !== 'sin')
  const pesoTotal = puntuan.reduce((s, f) => s + f.peso, 0)
  const nota = pesoTotal > 0 ? Math.round(puntuan.reduce((s, f) => s + f.peso * PUNTOS[f.estado], 0) / pesoTotal) : null
  return { filas, nota, cubierto: pesoTotal, prioridades: prioridades(filas, pesoTotal), contexto: CONTEXTO.map((c) => ({ ...c, valor: valorDe(mes, c.ruta) })) }
}

// Qué revisar ahora: pendientes concretos del mes elegido, para trabajar sobre ellos (solo cantidades, sin nombres).
// `actual`: el mes elegido es el mes en curso; las dos fotos de «hoy» solo valen entonces.
export function atencion(mes, actual = false) {
  const n = (ruta) => valorDe(mes, ruta) ?? 0
  const sinRecuperar = Math.max(n('clases.canceladas') - n('clases.canceladas_recuperadas'), 0)
  const sinMarca = Math.max(n('marcas.realizadas') - n('marcas.con_marca'), 0)
  const tarde = Math.max(n('marcas.con_marca') - n('marcas.puntuales'), 0)
  const items = [
    { id: 'sin_cerrar', n: n('clases.sin_cerrar'), texto: 'classes are still “scheduled” although their date has passed', accion: 'Mark each one as held or cancelled.' },
    { id: 'sin_recuperar', n: sinRecuperar, texto: 'cancelled classes have no make-up class', accion: 'Schedule the make-up for each one.' },
    { id: 'grab_falta', n: n('evidencia.grab_faltan'), texto: 'held classes have no recording after 24 hours', accion: 'Message those teachers; the list is in Class supervision.' },
    { id: 'sin_tema', n: n('evidencia.sin_tema'), texto: 'held classes have no topic written', accion: 'Ask the teachers to record the topic: it is the proof that the course advance is followed.' },
    { id: 'seguimientos', n: Math.max(n('supervision.seguimientos') - n('supervision.cerrados'), 0), texto: 'observation follow-ups are due and still open', accion: 'Check each agreement with the teacher and close it.' },
    { id: 'sin_marca', n: sinMarca, texto: 'held classes have no teacher check-in', accion: 'Ask those teachers whether they connected, and fix the record if the class did happen.' },
    { id: 'tarde', n: tarde, texto: 'teacher check-ins were more than 5 minutes late', accion: 'Look for repeat cases and talk to those teachers.' },
  ]
  if (actual) {
    items.push(
      { id: 'tareas', n: n('tickets.abiertos_vencidos_hoy'), texto: 'open tasks are past their due date', accion: 'Finish them or renegotiate the date in the Task Board.' },
      { id: 'borradores', n: n('notas.borradores_antiguos_hoy'), texto: 'draft grades have been waiting more than 7 days', accion: 'Ask teachers to publish them, or review why they are stuck.' },
    )
  }
  return items.filter((i) => i.n > 0)
}

// Dónde mejorar: indicadores en ámbar o rojo, ordenados por cuántos puntos de la nota se pueden recuperar (peso × lo que falta).
export function prioridades(filas, cubierto) {
  const falta = { rojo: 100, ambar: 50 }
  return filas
    .filter((f) => f.estado === 'rojo' || f.estado === 'ambar')
    .map((f) => ({ ...f, recuperable: cubierto > 0 ? Math.round(((f.peso * falta[f.estado]) / cubierto) * 10) / 10 : 0 }))
    .sort((a, b) => b.recuperable - a.recuperable || b.peso - a.peso)
}

export const fmtKpi = (v, unidad) => (v == null ? '—' : `${Math.round(v * 10) / 10}${unidad}`)
export const nombreMesKpi = (iso) => new Date(`${String(iso).slice(0, 7)}-15T12:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
