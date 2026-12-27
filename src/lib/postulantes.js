// Selección de docentes: etapas, situaciones y los mensajes de WhatsApp (en español, para el postulante).

export const ETAPAS = [
  { id: 'postulacion', label: 'Application' },
  { id: 'validacion', label: 'CV & demo review' },
  { id: 'entrevista', label: 'Interview' },
  { id: 'contrato', label: 'Contract' },
  { id: 'capacitacion', label: 'Training' },
  { id: 'listo', label: 'Ready to teach' },
]
export const SITUACIONES = { stand_by: 'Stand by', no_continua: 'Not continuing' }
export const NIVELES_INGLES = ['B2', 'C1', 'C2', 'Native']

export const nombreEtapa = (id) => ETAPAS.find((e) => e.id === id)?.label ?? id
export const siguienteEtapa = (id) => ETAPAS[ETAPAS.findIndex((e) => e.id === id) + 1] ?? null

// Vista de la bandeja en la que cae un postulante: su etapa mientras está en proceso; si no, su situación.
export const vistaDe = (p) => (p.situacion === 'en_proceso' ? p.etapa : p.situacion)

export const diasEsperando = (p, ahora = new Date()) => Math.max(0, Math.floor((ahora - new Date(p.desde)) / 86400000))

// «2027-01-05T16:00» (hora de Lima, sin zona) → «05/01 a las 4:00 p. m.»
export function fechaHora(valor) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(valor ?? '')
  if (!m) return ''
  const hora = Number(m[4])
  return `${m[3]}/${m[2]} a las ${hora % 12 || 12}:${m[5]} ${hora < 12 ? 'a. m.' : 'p. m.'}`
}

// Dirección pública de la web para los enlaces que se envían; en la computadora de desarrollo (localhost) se usa `respaldo` o ninguna.
export const origenPublico = (origen, respaldo = '') => (/\/\/(localhost|127\.|192\.168\.)/.test(origen) ? respaldo : origen).replace(/\/+$/, '')

// Lo que aún no ha entregado (los mensajes solo piden esto).
export function faltantes(p) {
  return [
    !p.cv_url && !p.cv_path && 'tu CV',
    !p.demo_url && 'el video de tu clase modelo',
    !p.foto_path && 'tu foto',
    !p.disponibilidad?.length && 'tus horarios',
  ].filter(Boolean)
}
const lista = (x) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} y ${x.at(-1)}` : x[0])

// «2027-01-05T16:00» de ahora en Lima, comparable con las fechas guardadas.
export const ahoraLima = (d = new Date()) => d.toLocaleString('sv-SE', { timeZone: 'America/Lima' }).replace(' ', 'T').slice(0, 16)

// Qué toca hacer con cada persona. `mio`: le toca al equipo; si no, se está esperando algo.
export function tarea(p, ahora = ahoraLima()) {
  const t = (mio, texto) => ({ mio, texto })
  if (p.situacion === 'no_continua') return t(false, 'Closed')
  if (p.situacion === 'stand_by') return t(false, 'On hold for a matching course')
  if (p.etapa === 'postulacion') return faltantes(p).length ? t(false, 'Waiting for their documents') : t(true, 'Review CV and demo')
  if (p.etapa === 'validacion') return t(true, 'Review CV and demo')
  if (p.etapa === 'entrevista') {
    if (!p.entrevista_at) return t(true, 'Schedule the interview')
    return p.entrevista_at.slice(0, 16) > ahora ? t(false, 'Interview scheduled') : t(true, 'Record the interview result')
  }
  if (p.etapa === 'contrato') return p.contrato_recibido ? t(true, 'Move to training') : t(false, 'Waiting for the signed contract')
  if (p.etapa === 'capacitacion') {
    if (p.capacitacion_completada) return t(true, 'Approve as ready')
    if (!p.capacitacion_at) return t(true, 'Schedule the training')
    return p.capacitacion_at.slice(0, 16) > ahora ? t(false, 'Training scheduled') : t(true, 'Mark training as completed')
  }
  return p.es_docente ? t(false, 'Active teacher') : p.user_id ? t(true, 'Activate as teacher') : t(false, 'Waiting for their account')
}

// Lo que impide pasar a la siguiente etapa ('' = se puede).
export function bloqueo(p) {
  if (p.etapa === 'entrevista' && !p.entrevista_at) return 'Save the interview date first.'
  if (p.etapa === 'contrato' && !p.contrato_recibido) return 'Save the date the signed contract arrived first.'
  if (p.etapa === 'capacitacion' && !p.capacitacion_completada) return 'Save the training completion date first.'
  return ''
}

// Mensaje según dónde va. Nunca incluye el motivo interno. Vacío = no hay nada que avisar.
export function mensajeDe(p, origen = '') {
  if (p.no_recontactar) return ''
  const hola = `Hola ${p.nombre.trim().split(/\s+/)[0]}, te saluda UNIVERSA.`
  // Si aún faltan la foto o los horarios (p. ej. cargados del Excel), el enlace es el de completar el perfil.
  const falta = !p.foto_path || !p.disponibilidad?.length
  const completar = falta && (p.situacion === 'stand_by' || p.etapa === 'postulacion' || p.etapa === 'validacion')
  const avance = p.user_id ? `${origen}/ingresar` : `${origen}/application/${p.token}`
  const seguir = !origen || !p.token ? '' : completar ? ` Completa tu perfil aquí: ${origen}/apply/${p.token}` : ` Sigue tu proceso aquí: ${avance}`
  if (p.situacion === 'stand_by') return `${hola} Tu perfil queda en espera: te avisaremos cuando tengamos un curso para tu horario.${seguir}`
  if (p.situacion === 'no_continua') return `${hola} Gracias por postular. Por ahora no continuaremos con tu proceso. ¡Te deseamos muchos éxitos!`
  const cuerpo = {
    postulacion: faltantes(p).length
      ? `Para avanzar con tu postulación nos falta ${lista(faltantes(p))}.`
      : 'Recibimos tu postulación completa y pronto la revisaremos.',
    validacion: 'Recibimos tu postulación y estamos revisando tu CV y tu clase modelo.',
    entrevista: p.entrevista_at
      ? `Pasaste a la entrevista. Te esperamos el ${fechaHora(p.entrevista_at)} (hora de Perú). ¿Nos confirmas?`
      : 'Pasaste a la entrevista. ¿Qué día y hora te acomoda?',
    contrato: 'Pasaste a la firma de contrato. Cuando lo recibas, envíanoslo firmado por este medio.',
    capacitacion: p.capacitacion_at
      ? `Tu capacitación es el ${fechaHora(p.capacitacion_at)} (hora de Perú)${p.capacitacion_responsable ? ` con ${p.capacitacion_responsable}` : ''}.`
      : 'Sigue tu capacitación. ¿Qué día y hora te acomoda?',
    listo: '¡Bienvenido al equipo! Ya estás listo para que te asignemos clases.',
  }[p.etapa]
  const comentario = p.feedback ? ' Te dejamos un comentario en tu postulación.' : ''
  return `${hola} ${cuerpo}${comentario}${seguir}`
}

export function enlaceWhatsapp(celular, texto) {
  const d = (celular ?? '').replace(/\D/g, '')
  if (d.length < 9) return null
  return `https://wa.me/${d.length === 9 ? `51${d}` : d}?text=${encodeURIComponent(texto)}`
}
