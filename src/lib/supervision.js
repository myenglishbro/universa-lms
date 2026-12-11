// Supervisión de clases: rúbrica de observación y utilidades de lectura. Lo oficial (puntaje, evidencia de cada clase) lo calcula SQL
// (admin_guardar_observacion, sup_clases); aquí solo se prepara lo que se envía y la vista previa.

export const PLAZO_GRABACION_HORAS = 24

// Niveles 1–4 de cada criterio. El puntaje 0–100 sale del promedio: nivel 1 = 0, nivel 4 = 100.
export const NIVELES_OBS = [
  { nivel: 1, etiqueta: 'Needs improvement' },
  { nivel: 2, etiqueta: 'Developing' },
  { nivel: 3, etiqueta: 'Meets expectations' },
  { nivel: 4, etiqueta: 'Excellent' },
]

export const CRITERIOS_OBS = [
  { id: 'planificacion', nombre: 'Planning and course advance', mira: 'The class follows the course advance for that session, with a clear objective, and the topic is the planned one.' },
  { id: 'metodologia', nombre: 'Methodology and activities', mira: 'Varied, purposeful activities; students practise more than they listen; the lesson has a logical sequence.' },
  { id: 'ingles', nombre: 'Use of English and clarity', mira: 'The teacher uses English at the right level, gives clear instructions, and corrects errors in a useful way.' },
  { id: 'participacion', nombre: 'Student participation', mira: 'All students take part; the teacher checks understanding and gives everyone speaking time.' },
  { id: 'tiempo', nombre: 'Time management', mira: 'Starts and ends on time, and the pace fits the content and the group.' },
  { id: 'recursos', nombre: 'Materials and platform use', mira: 'Materials are ready and shared, tools work, and what is needed is uploaded to Resources.' },
  { id: 'profesionalismo', nombre: 'Professionalism and classroom climate', mira: 'Respectful, motivating tone; follows the academy’s procedures; handles problems calmly.' },
]
export const MIN_CRITERIOS = 5

// Puntaje 0–100 a partir de { criterio: 1..4 }; null si hay menos de MIN_CRITERIOS calificados.
export function puntajeObservacion(valores = {}) {
  const v = Object.values(valores).map(Number).filter((n) => n >= 1 && n <= 4)
  if (v.length < MIN_CRITERIOS) return null
  const prom = v.reduce((s, n) => s + n, 0) / v.length
  return Math.round(((prom - 1) / 3) * 10000) / 100
}

// Lectura del puntaje: 75+ cumple o supera lo esperado; 50–74 en desarrollo; menos, necesita mejora.
export function lecturaPuntaje(p) {
  if (p == null) return { clave: 'sin', texto: '—' }
  if (p >= 75) return { clave: 'bien', texto: 'Meets or exceeds expectations' }
  if (p >= 50) return { clave: 'medio', texto: 'Developing' }
  return { clave: 'bajo', texto: 'Needs improvement' }
}

// Estado de la grabación de una clase (viene de SQL) en palabras.
export function textoGrabacion(estado, horas) {
  if (estado === 'ok') return { clave: 'ok', texto: horas != null ? `On time (${horas} h after class)` : 'On time' }
  if (estado === 'tarde') return { clave: 'tarde', texto: `Late (${horas != null ? `${horas} h` : 'over 24 h'} after class)` }
  if (estado === 'falta') return { clave: 'falta', texto: `Missing (over ${PLAZO_GRABACION_HORAS} h)` }
  return { clave: 'plazo', texto: `Pending (still within ${PLAZO_GRABACION_HORAS} h)` }
}

// Qué le falta a una clase para tener su evidencia completa. Vacío = completa (o aún en plazo de grabación).
export function faltantes(c) {
  const f = []
  if (!c.asistencia) f.push('attendance')
  if (!c.tema) f.push('topic')
  if (c.grabacion === 'falta') f.push('recording')
  else if (c.grabacion === 'tarde') f.push('recording on time')
  return f
}

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null)

// Resumen por docente (fila de `docentes` de admin_supervision_clases).
export const resumenDocente = (d) => ({
  completas: pct(d.completas, d.grab_evaluables),
  grabacion: pct(d.grab_a_tiempo, d.grab_evaluables),
})

// Estado del seguimiento de una observación: 'sin' (no lo tiene) | 'hecho' | 'vencido' | 'pendiente'.
export function estadoSeguimiento(o, hoy) {
  if (!o.seguimiento_fecha) return 'sin'
  if (o.seguimiento_hecho_at) return 'hecho'
  return o.seguimiento_fecha <= hoy ? 'vencido' : 'pendiente'
}
