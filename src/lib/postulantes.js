// Selección de docentes: etapas, situaciones y los mensajes de WhatsApp (en español, para el postulante).

export const ETAPAS = [
  { id: 'postulacion', label: 'Application' },
  { id: 'validacion', label: 'CV & demo review' },
  { id: 'entrevista', label: 'Interview' },
  { id: 'contrato', label: 'Contract' },
  { id: 'capacitacion', label: 'Training' },
  { id: 'listo', label: 'Ready to teach' },
]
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
    postulacion: 'Para avanzar con tu postulación, envíanos tu CV y el video de tu clase modelo.',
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
  return `${hola} ${cuerpo}${seguir}`
}

export function enlaceWhatsapp(celular, texto) {
  const d = (celular ?? '').replace(/\D/g, '')
  if (d.length < 9) return null
  return `https://wa.me/${d.length === 9 ? `51${d}` : d}?text=${encodeURIComponent(texto)}`
}
