// Cliente de Supabase FALSO para las capturas de la guía del docente: devuelve datos ficticios, no abre ninguna conexión.
const pad = (n) => String(n).padStart(2, '0')
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const hoy = new Date()
hoy.setHours(12, 0, 0, 0)
const suma = (d, n) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}
const dow = (d) => (d.getDay() === 0 ? 7 : d.getDay()) // lunes = 1
const dia1 = dow(hoy)
const dia2 = ((dia1 + 1) % 7) + 1 // dos días después

// ---------- Estudiantes ----------
const ALUMNOS = [
  ['a1', 'Ana Paredes'],
  ['a2', 'Luis Mendoza'],
  ['a3', 'Rosa Torres'],
  ['a4', 'Diego Quispe'],
  ['a5', 'Camila Rojas'],
  ['a6', 'Mateo Salas'],
].map(([alumno_id, nombre]) => ({ alumno_id, nombre }))

// ---------- Salones ----------
const horarios = [
  { dia: dia1, hora_inicio: '19:00:00', hora_fin: '20:30:00' },
  { dia: dia2, hora_inicio: '19:00:00', hora_fin: '20:30:00' },
]
const SALONES = [
  { salon_id: 's1', nombre: 'Basic A1 · Mon & Wed 7 pm', nivel: 'Basic A1', horarios, estudiantes: 6, capacidad: 6, lecciones: 14, estado: 'en_curso' },
  { salon_id: 's2', nombre: 'Basic A2 · Tue & Thu 6 pm', nivel: 'Basic A2', horarios: [{ dia: 2, hora_inicio: '18:00:00', hora_fin: '19:30:00' }, { dia: 4, hora_inicio: '18:00:00', hora_fin: '19:30:00' }], estudiantes: 5, capacidad: 6, lecciones: 9, estado: 'en_curso' },
  { salon_id: 's3', nombre: 'Intermediate B1 · Sat 9 am', nivel: 'Intermediate B1', horarios: [{ dia: 6, hora_inicio: '09:00:00', hora_fin: '11:00:00' }], estudiantes: 4, capacidad: 6, lecciones: 6, estado: 'en_curso' },
]

// Clases del salón s1: la número 10 es HOY.
const fechas = []
for (let n = -90; n <= 90; n++) {
  const d = suma(hoy, n)
  if ([dia1, dia2].includes(dow(d))) fechas.push(d)
}
const iHoy = fechas.findIndex((d) => iso(d) === iso(hoy))
const clases = Array.from({ length: 24 }, (_, i) => {
  const d = fechas[iHoy - 9 + i]
  const numero = i + 1
  const base = { sesion_id: `c${numero}`, numero, fecha: iso(d), hora_inicio: '19:00:00', hora_fin: '20:30:00', tipo: 'regular', estado: 'programada', tema: null, presentes: 0, ausentes: 0, tardanzas: 0, justificados: 0 }
  if (numero <= 7) {
    const temas = ['Greetings and introductions', 'The verb to be', 'Numbers and dates', 'Present simple: routines', 'Family and friends', 'Daily activities', 'Food and drinks']
    return { ...base, estado_registro: 'registrada', tema: temas[i], presentes: numero === 4 ? 5 : 6, ausentes: numero === 4 ? 1 : 0, tardanzas: numero === 6 ? 1 : 0 }
  }
  if (numero <= 9) return { ...base, estado_registro: 'pendiente' }
  return { ...base, estado_registro: 'proxima' }
})
const marcas = clases.filter((c) => c.estado_registro === 'registrada').map((c) => ({ sesion_id: c.sesion_id, entrada: `${c.fecha}T${pad(19 - 0)}:57:00-05:00`, salida: `${c.fecha}T20:32:00-05:00`, ajustada: false }))

// ---------- Matriz de notas ----------
const fmt2 = (n) => Math.round(n * 100) / 100
const EV = (mod, tipo, nombre, peso, extra = {}) => ({ id: `${mod}-${tipo}`, nombre, tipo, peso, unidades: [], con_rubrica: false, peso_participacion: null, ...extra })
const evaluaciones = (m) => [
  EV(m, 'test', 'Test', 28),
  EV(m, 'writing', 'Writing Assessment', 24, { unidades: ['Task 1', 'Task 2'], con_rubrica: true }),
  EV(m, 'project', 'Project Assessment', 28, { con_rubrica: true }),
  EV(m, 'formative', 'Formative Assessment', 20, { unidades: ['Unit 1', 'Unit 2', 'Unit 3'], con_rubrica: true, peso_participacion: 20 }),
]
const MODULOS = [
  { id: 'm1', nombre: 'Module 1', orden: 1, ciclo: 1, version_id: 'v1', plantilla: 'Grade Chart Universa', version: 3, escala: 100, evaluaciones: evaluaciones('m1') },
  { id: 'm2', nombre: 'Module 2', orden: 2, ciclo: 1, version_id: 'v1', plantilla: 'Grade Chart Universa', version: 3, escala: 100, evaluaciones: evaluaciones('m2') },
]
const NOTAS = {
  m1: { test: [85, 68, 92, 74, 88, 79], writing: [78, 64, 88, 70, 91, 75], project: [82, 71, 90, 66, 86, 80], formative: [80, 65, 90, 72, 87, 78] },
  m2: { test: [88, 72, null, 69, null, 81], writing: [78, null, null, null, null, null], project: [null, null, null, null, null, null], formative: [74, 61, 80, 58, 85, 70] },
}
// Estados del módulo 2: Ana tiene borrador de Writing; Rosa y Camila no tienen Test; el resto sin nota.
const ESTADO2 = { test: ['publicada', 'publicada', 'sin_nota', 'publicada', 'sin_nota', 'publicada'], writing: ['borrador', 'sin_nota', 'sin_nota', 'sin_nota', 'sin_nota', 'sin_nota'], project: ['sin_nota', 'sin_nota', 'sin_nota', 'sin_nota', 'sin_nota', 'sin_nota'] }
const celda = (tipo, peso, estado, puntaje, i) => {
  if (tipo === 'formative') {
    const completo = estado === 'publicada'
    return {
      tipo, estado, puntaje, aporte: completo ? fmt2((peso * puntaje) / 100) : null, provisional: !completo, peso_participacion: 20,
      unidades: [], unidades_total: 3, unidades_registradas: completo ? 3 : 2, unidades_publicadas: completo ? 3 : 1, promedio_unidades: puntaje,
      participacion: { total: 8, hechas: completo ? 8 : 4, registradas: completo ? 8 : 4, cumplidas: completo ? 7 : 3, puntaje, publicada: completo, aplica: true },
    }
  }
  const sin = estado === 'sin_nota'
  return { tipo, estado, puntaje: sin ? null : puntaje, aporte: sin ? null : fmt2((peso * puntaje) / 100), unidades_total: tipo === 'writing' ? 2 : 1, unidades_registradas: sin ? 0 : tipo === 'writing' ? 2 : 1, unidades_publicadas: estado === 'publicada' ? (tipo === 'writing' ? 2 : 1) : 0 }
}
const filaAlumno = (a, i) => {
  const celdas = {}
  const pts = { m1: 0, m2: 0 }
  const evalu = { m1: 0, m2: 0 }
  for (const m of ['m1', 'm2']) {
    for (const ev of MODULOS.find((x) => x.id === m).evaluaciones) {
      const p = NOTAS[m][ev.tipo][i]
      const estado = m === 'm1' ? 'publicada' : ev.tipo === 'formative' ? 'en_curso' : ESTADO2[ev.tipo][i]
      const c = celda(ev.tipo, ev.peso, estado, p ?? 0, i)
      celdas[ev.id] = c
      if (estado === 'publicada' && c.aporte != null) {
        pts[m] += c.aporte
        evalu[m] += ev.peso
      }
    }
  }
  const mod = (id, nombre) => ({ modulo_id: id, nombre, puntos: fmt2(pts[id]), peso_total: 100, peso_evaluado: evalu[id], nota: evalu[id] ? fmt2((pts[id] / evalu[id]) * 100) : null, parcial: evalu[id] < 100, remedial: false, sin_plantilla: false, faltan: [] })
  const total = pts.m1 + pts.m2
  const ev2 = evalu.m1 + evalu.m2
  return {
    ...a,
    celdas,
    resumen: { modulos: [mod('m1', 'Module 1'), mod('m2', 'Module 2')], ciclos: [{ ciclo: 1, puntos: fmt2(total), escala: 200, escala_evaluada: ev2, parcial: ev2 < 200, remedial: false }], acumulado: { puntos: fmt2(total), escala: 200, escala_evaluada: ev2, parcial: ev2 < 200 } },
    nivel: { definido: false },
  }
}
const matriz = () => ({
  salon: { id: 's1', nombre: SALONES[0].nombre, nivel: 'Basic A1' },
  consolidacion: { metodo: 'sin_definir', confirmada: false },
  modulos: MODULOS,
  alumnos: ALUMNOS.map(filaAlumno),
})

// ---------- Rúbricas ----------
const BANDAS = [
  [0, 'No evidence of the skill at this level.'],
  [1, 'Very limited control; the message is often unclear.'],
  [2, 'Basic control; frequent errors that sometimes affect understanding.'],
  [3, 'Developing: the message is mostly clear with some errors.'],
  [4, 'Achieved: clear and effective, with only minor errors.'],
  [5, 'Outstanding: consistently accurate and well controlled for the level.'],
].map(([nivel, descripcion]) => ({ nivel, descripcion }))
const crit = (id, nombre, descripcion, max) => ({ id, nombre, descripcion, max_puntaje: max, bandas: BANDAS, niveles_mcer: null })
const RUBRICA_WRITING = {
  id: 'rw', nombre: 'Writing', tipo: 'writing',
  criterios: [
    crit('w1', 'Task 1 · Content & Task Achievement', 'Relevant, sufficient and well-developed information for the level and genre.', 14),
    crit('w2', 'Task 1 · Organisation & Coherence', 'Organisation of the text and connection of ideas.', 7),
    crit('w3', 'Task 1 · Language Resource', 'Grammar and vocabulary of the level: accuracy, range and control.', 11),
    crit('w4', 'Task 1 · Mechanics', 'Spelling, punctuation and capital letters.', 3),
    crit('w5', 'Task 2 · Content & Task Achievement', 'Relevant, sufficient and well-developed information for the level and genre.', 23),
    crit('w6', 'Task 2 · Organisation & Coherence', 'Organisation of the text and connection of ideas.', 13),
    crit('w7', 'Task 2 · Language Resource', 'Grammar and vocabulary of the level: accuracy, range and control.', 23),
    crit('w8', 'Task 2 · Mechanics', 'Spelling, punctuation and capital letters.', 6),
  ],
}
const RUBRICA_PROJECT = {
  id: 'rp', nombre: 'Project', tipo: 'project',
  criterios: [
    crit('p1', 'Task', 'The project fulfils the task.', 25),
    crit('p2', 'Grammar', 'Grammatical accuracy and range.', 12.5),
    crit('p3', 'Vocabulary', 'Vocabulary range and precision.', 12.5),
    crit('p4', 'Fluency & Coherence', 'Continuity of speech and connection of ideas.', 15),
    crit('p5', 'Pronunciation & Intelligibility', 'Intelligibility of the message. A native accent is not required.', 20),
    crit('p6', 'Interaction', 'Responds to the questions.', 10),
    crit('p7', 'Visual Support', 'Slides support the presentation.', 5),
  ],
}
const detalleEvaluacion = (id) => {
  const tipo = id.split('-')[1]
  const rub = tipo === 'writing' ? RUBRICA_WRITING : tipo === 'project' ? RUBRICA_PROJECT : null
  const ev = MODULOS.flatMap((m) => m.evaluaciones).find((e) => e.id === id)
  return {
    evaluacion: { id, nombre: ev.nombre, unidades: ev.unidades, salon_id: 's1', modulo_id: id.split('-')[0], modulo: id.startsWith('m1') ? 'Module 1' : 'Module 2', componente: ev.nombre, tipo, peso: ev.peso, por_tareas: tipo === 'writing', mcer_objetivo: 'A1' },
    rubrica: rub,
    alumnos: ALUMNOS.map((a) => ({ alumno_id: a.alumno_id, nombre: a.nombre, filas: [] })),
  }
}

// ---------- Participación ----------
const participacion = (id) => ({
  evaluacion: { id, nombre: 'Formative Assessment', modulo: 'Module 2', modulo_id: 'm2', peso: 20, tipo: 'formative', salon_id: 's1' },
  sesiones: clases.slice(7, 13).map((c) => ({ id: c.sesion_id, numero: c.numero, fecha: c.fecha, hora_inicio: c.hora_inicio, hecha: c.estado_registro !== 'proxima' })),
  alumnos: ALUMNOS.map((a, i) => ({ ...a, marcas: i === 0 ? { c8: true, c9: true } : i === 1 ? { c8: true, c9: false } : {}, resumen: {}, excluidas: {}, publicada: false, puntaje: null, corregida: false })),
})

// ---------- Registro de una clase ----------
const sesionRegistro = (id) => {
  const c = clases.find((x) => x.sesion_id === id) ?? clases[7]
  return { sesion: { id: c.sesion_id, numero: c.numero, fecha: c.fecha, registrada: c.estado_registro === 'registrada', futura: c.estado_registro === 'proxima' }, alumnos: ALUMNOS.map((a) => ({ ...a, estado: c.estado_registro === 'registrada' ? 'presente' : null })), tema: c.tema ?? '', observaciones: '', materiales: [] }
}

const contenido = [
  { seccion_id: 'sec1', seccion_titulo: 'Unit 1 · Greetings', seccion_orden: 1, seccion_oculta: false, leccion_id: 'l1', leccion_titulo: 'Class 1 · Recording', tipo: 'grabacion', proveedor: 'youtube', url: 'https://youtube.com/watch?v=demo1', leccion_orden: 1, leccion_oculta: false, sesion_id: 'c1', sesion_fecha: clases[0].fecha },
  { seccion_id: 'sec1', seccion_titulo: 'Unit 1 · Greetings', seccion_orden: 1, seccion_oculta: false, leccion_id: 'l2', leccion_titulo: 'Unit 1 · Vocabulary list (PDF)', tipo: 'documento', proveedor: 'drive', url: 'https://drive.google.com/file/d/demo2/view', leccion_orden: 2, leccion_oculta: false },
  { seccion_id: 'sec2', seccion_titulo: 'Unit 2 · The verb to be', seccion_orden: 2, seccion_oculta: false, leccion_id: 'l3', leccion_titulo: 'Class 2 · Recording', tipo: 'grabacion', proveedor: 'youtube', url: 'https://youtube.com/watch?v=demo3', leccion_orden: 1, leccion_oculta: false, sesion_id: 'c2', sesion_fecha: clases[1].fecha },
]

const consultas = [
  { id: 'q1', titulo: 'A student cannot join the Tuesday class', area: 'academico', tipo: 'solicitud', prioridad: 'alta', estado: 'en_progreso', con_aviso: true, created_at: new Date(Date.now() - 86400000).toISOString(), updated_at: new Date().toISOString(), descripcion: 'Camila (Basic A2) cannot open the Zoom link.' },
  { id: 'q2', titulo: 'Change the Saturday schedule next week', area: 'academico', tipo: 'solicitud', prioridad: 'media', estado: 'resuelto', con_aviso: false, created_at: new Date(Date.now() - 5 * 86400000).toISOString(), updated_at: new Date(Date.now() - 3 * 86400000).toISOString(), descripcion: '' },
]

// ---------- RPC ----------
const sinFixture = new Set()
function rpc(nombre, a = {}) {
  switch (nombre) {
    case 'portal_mis_salones': return SALONES
    case 'portal_proximas_clases': return clases.filter((c) => c.estado_registro === 'proxima').slice(0, 5).map((c) => ({ id: c.sesion_id, origen: 'grupal', rol: 'docente', salon_id: 's1', titulo: SALONES[0].nombre, fecha: c.fecha, hora_inicio: c.hora_inicio, hora_fin: c.hora_fin }))
    case 'portal_estudiantes_salon': return ALUMNOS.map((x, i) => ({ ...x, desde: iso(suma(hoy, -100 + i)) }))
    case 'progreso_salon': return { total: 24, realizadas: 7, programadas: 17, por_registrar: 2, restantes: 17, ciclos: [{ ciclo: 1, sesiones: 24, realizadas: 7 }] }
    case 'portal_clases_salon': return clases
    case 'clases_con_grabacion': return clases.slice(0, 6).map((c) => ({ sesion_id: c.sesion_id }))
    case 'marcas_salon': return marcas
    case 'asistencia_resumen_salon': return ALUMNOS.map((x, i) => ({ ...x, presentes: i === 1 ? 4 : 6, ausentes: i === 1 ? 2 : i === 3 ? 1 : 0, tardanzas: i === 2 ? 1 : 0, justificados: 0, matriculado: true }))
    case 'sesion_registro': return sesionRegistro(a.p_sesion)
    case 'portal_contenido': return contenido
    case 'eval_matriz_salon': return matriz()
    case 'eval_matriz_alumno': return filaAlumno(ALUMNOS.find((x) => x.alumno_id === a.p_alumno) ?? ALUMNOS[0], ALUMNOS.findIndex((x) => x.alumno_id === a.p_alumno))
    case 'eval_evaluacion_detalle': return detalleEvaluacion(a.p_evaluacion)
    case 'eval_participacion_detalle': return participacion(a.p_evaluacion)
    case 'consultas_docente_sin_leer': return 1
    case 'consultas_docente_mias': return consultas
    case 'consulta_docente_personal': return [{ user_id: 'u1', nombre: 'Academic coordination' }, { user_id: 'u2', nombre: 'Administration' }]
    case 'consulta_docente_mensajes': return [{ id: 'm1', autor: 'Academic coordination', es_mio: false, texto: 'Thanks for letting us know. We resent the Zoom link to Camila.', created_at: new Date().toISOString() }]
    case 'eval_remediales_salon': return []
    case 'ejercicios_salon': return []
    default:
      if (!sinFixture.has(nombre)) {
        sinFixture.add(nombre)
        console.warn('[mock] rpc sin fixture:', nombre)
      }
      return null
  }
}

const TABLAS = {
  niveles: [{ mcer: 'A1' }],
  docente_registros: [{ nombres: 'Carla', apellidos: 'Demo', celular: '999 123 456', direccion: 'Av. Ejemplo 123, Lima', foto_url: '' }],
  docente_disponibilidad: [1, 2, 3, 4, 5].flatMap((dia) => [18, 19, 20].map((hora) => ({ dia, hora }))),
  zona_documentos: [],
}
function tabla(nombre) {
  const filas = TABLAS[nombre] ?? []
  const q = {
    select: () => q, eq: () => q, neq: () => q, in: () => q, order: () => q, limit: () => q, range: () => q, not: () => q, is: () => q, gte: () => q, lte: () => q, ilike: () => q, or: () => q,
    maybeSingle: () => Promise.resolve({ data: filas[0] ?? null, error: null }),
    single: () => Promise.resolve({ data: filas[0] ?? null, error: null }),
    then: (ok, ko) => Promise.resolve({ data: filas, error: null }).then(ok, ko),
  }
  return q
}

export const supabase = {
  rpc: (nombre, args) => new Promise((r) => setTimeout(() => r({ data: rpc(nombre, args), error: null }), 20)),
  from: tabla,
  auth: {
    getSession: async () => ({ data: { session: { user: { id: 'u-demo', email: 'teacher.demo@universa.test' } } } }),
    getUser: async () => ({ data: { user: { id: 'u-demo', email: 'teacher.demo@universa.test' } } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  },
  storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }), createSignedUrl: async () => ({ data: null, error: null }) }) },
}
