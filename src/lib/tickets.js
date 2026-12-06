// Task Board: constantes y reglas puras (sin red) para que se puedan probar.
export const ESTADOS = [
  { value: 'pendiente', label: 'Pending' },
  { value: 'en_proceso', label: 'In progress' },
  { value: 'en_espera', label: 'On hold' },
  { value: 'realizado', label: 'Done' },
]
export const PRIORIDADES = [
  { value: 'baja', label: 'Low' },
  { value: 'media', label: 'Medium' },
  { value: 'alta', label: 'High' },
  { value: 'urgente', label: 'Urgent' },
]
export const TIPOS = [
  { value: 'tarea', label: 'Task' },
  { value: 'solicitud', label: 'Request' },
  { value: 'incidencia', label: 'Incident' },
  { value: 'informe', label: 'Report' },
]
// Guía para elegir: icono, color y cuándo usar cada prioridad / tipo (se muestra siempre, sin tener que abrir el selector).
export const GUIA_PRIORIDAD = {
  urgente: { icono: 'alert', color: 'text-rose-600 bg-rose-50', cuando: 'Blocks something or affects students or classes today. Needs attention right now.' },
  alta: { icono: 'upup', color: 'text-peach-700 bg-peach-100', cuando: 'Important and with a close date, but nothing is blocked today.' },
  media: { icono: 'equal', color: 'text-brand-700 bg-brand-100', cuando: 'Normal day-to-day work.' },
  baja: { icono: 'down', color: 'text-slate-500 bg-slate-100', cuando: 'Can wait: no date and no impact.' },
}
export const GUIA_TIPO = {
  tarea: { icono: 'checksquare', cuando: 'Work that has to be done' },
  solicitud: { icono: 'inbox', cuando: 'Something someone asks for' },
  incidencia: { icono: 'wrench', cuando: 'A problem that needs fixing' },
  informe: { icono: 'doc', cuando: 'Just to inform or report' },
}
// Cómo se elige la prioridad: no se pide «¿qué tan urgente?» sino «¿qué pasa si espera hasta mañana?». Cada respuesta corresponde a una prioridad.
// Solo la primera es urgente, y exige un motivo; cada persona puede tener MAX_URGENTES abiertos (un administrador puede superar el tope).
export const IMPACTOS = [
  { value: 'urgente', label: 'A class or students are affected today', corto: 'Urgent', icono: 'alert', color: 'text-rose-600 bg-rose-50', activo: 'border-rose-500 bg-rose-50/60 ring-rose-500' },
  { value: 'alta', label: 'Someone is blocked or a deadline is at risk', corto: 'High', icono: 'upup', color: 'text-peach-700 bg-peach-100', activo: 'border-peach-500 bg-peach-50 ring-peach-500' },
  { value: 'media', label: 'Normal work', corto: 'Normal', icono: 'equal', color: 'text-brand-700 bg-brand-100', activo: 'border-brand-500 bg-brand-50/60 ring-brand-500' },
  { value: 'baja', label: 'It can wait', corto: 'Low', icono: 'down', color: 'text-slate-500 bg-slate-100', activo: 'border-slate-400 bg-slate-50 ring-slate-400' },
]
export const MAX_URGENTES = 3
// Urgentes abiertos creados por una persona (los que cuentan para el tope).
export const urgentesAbiertos = (tickets, uid) => tickets.filter((t) => t.creado_por === uid && t.prioridad === 'urgente' && t.estado !== 'realizado' && !t.archivado && t.origen !== 'docente').length

// Áreas a las que puede ir dirigido un ticket: icono, color y para qué sirve (siempre visibles al elegir).
export const AREAS = [
  { value: 'academica', label: 'Academic', icono: 'book', cuando: 'Teachers, classes, levels, grades', chip: 'bg-brand-50 text-brand-700 ring-brand-100', punto: 'bg-brand-500' },
  { value: 'administracion', label: 'Administration', icono: 'building', cuando: 'Enrollments, documents, schedules', chip: 'bg-slate-100 text-slate-700 ring-slate-200', punto: 'bg-slate-500' },
  { value: 'finanzas', label: 'Finance', icono: 'chart', cuando: 'Payments, invoices, refunds', chip: 'bg-emerald-50 text-emerald-700 ring-emerald-100', punto: 'bg-emerald-500' },
  { value: 'admisiones', label: 'Admissions & sales', icono: 'userplus', cuando: 'New students, leads, promotions', chip: 'bg-peach-100 text-peach-700 ring-peach-200', punto: 'bg-peach-500' },
  { value: 'soporte', label: 'Student support', icono: 'users', cuando: 'Questions and complaints from students', chip: 'bg-sky-50 text-sky-700 ring-sky-100', punto: 'bg-sky-500' },
  { value: 'tecnologia', label: 'Technology', icono: 'wrench', cuando: 'Platform, accounts, tools', chip: 'bg-indigo-50 text-indigo-700 ring-indigo-100', punto: 'bg-indigo-500' },
  { value: 'direccion', label: 'Management', icono: 'flag', cuando: 'Decisions, approvals, strategy', chip: 'bg-rose-50 text-rose-700 ring-rose-100', punto: 'bg-rose-500' },
]
// Cómo ve el docente el estado de su consulta.
export const ESTADO_CONSULTA = {
  pendiente: { label: 'Received', color: 'slate' },
  en_proceso: { label: 'In progress', color: 'brand' },
  en_espera: { label: 'Waiting', color: 'peach' },
  realizado: { label: 'Resolved', color: 'brand' },
}
export const areaDe = (v) => AREAS.find((a) => a.value === v) ?? null

export const COLOR_PRIORIDAD = { baja: 'slate', media: 'brand', alta: 'peach', urgente: 'rose' }

// Aspecto de cada prioridad: franja lateral, etiqueta con icono y fondo de la tarjeta. Urgente y alta saltan a la vista.
export const ESTILO_PRIORIDAD = {
  urgente: { franja: 'bg-rose-600', chip: 'bg-rose-600 text-white', fondo: 'bg-rose-50/60', icono: 'alert' },
  alta: { franja: 'bg-peach-500', chip: 'bg-peach-100 text-peach-700 ring-1 ring-inset ring-peach-200', fondo: 'bg-white', icono: 'up' },
  media: { franja: 'bg-brand-200', chip: 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100', fondo: 'bg-white', icono: 'flag' },
  baja: { franja: 'bg-slate-300', chip: 'bg-slate-100 text-slate-500', fondo: 'bg-white', icono: 'down' },
}
// Color de cada columna del tablero.
export const ESTILO_ESTADO = {
  pendiente: { punto: 'bg-slate-400', cab: 'text-slate-700', soltar: 'bg-slate-200/70 ring-slate-400' },
  en_proceso: { punto: 'bg-brand-500', cab: 'text-brand-800', soltar: 'bg-brand-100/80 ring-brand-400' },
  en_espera: { punto: 'bg-peach-500', cab: 'text-peach-700', soltar: 'bg-peach-100/80 ring-peach-500' },
  realizado: { punto: 'bg-brand-800', cab: 'text-brand-800', soltar: 'bg-brand-100/80 ring-brand-500' },
}
// Colores de avatar por persona (el mismo nombre siempre da el mismo color).
const AVATARES = ['bg-brand-100 text-brand-700', 'bg-peach-100 text-peach-700', 'bg-slate-200 text-slate-700', 'bg-brand-200 text-brand-800', 'bg-peach-200 text-peach-700', 'bg-slate-100 text-slate-600']
export const colorAvatar = (texto = '') => AVATARES[[...texto].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATARES.length]

const etiqueta = (lista) => (v) => lista.find((x) => x.value === v)?.label ?? v
export const etiquetaEstado = etiqueta(ESTADOS)
export const etiquetaPrioridad = etiqueta(PRIORIDADES)
export const etiquetaTipo = etiqueta(TIPOS)
export const etiquetaArea = (v) => areaDe(v)?.label ?? 'No area'

// Fecha de hoy en Lima (AAAA-MM-DD), como el resto del sistema.
export const hoyLima = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' })

// Responsables de un ticket: la lista nueva o, en tickets anteriores, el único responsable.
export const responsablesDe = (t) => (t.responsables?.length ? t.responsables : t.responsable_id ? [t.responsable_id] : [])

// Un ticket es «mío» si me lo asignaron a mí o a un equipo del que formo parte (`equipos`: las áreas de mis equipos).
export const esMio = (t, uid, equipos = []) => responsablesDe(t).includes(uid) || Boolean(t.equipo && equipos.includes(t.equipo))
// Equipos (áreas) a los que pertenece una cuenta, a partir de la lista de ticket_equipos_listar.
export const equiposDe = (lista, uid) => (lista ?? []).filter((e) => e.miembros?.includes(uid)).map((e) => e.area)

// Vencido = tiene fecha límite pasada y aún no está realizado.
export const vencido = (t, hoy = hoyLima()) => Boolean(t.fecha_limite) && t.estado !== 'realizado' && t.fecha_limite < hoy

// Suma días a una fecha AAAA-MM-DD.
export const sumarDias = (fecha, n) => {
  const d = new Date(`${fecha}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
// «today», «yesterday», «3 days ago»… para mostrar la última actualización.
export function haceCuanto(iso, ahora = Date.now()) {
  const min = Math.max(0, Math.floor((ahora - new Date(iso).getTime()) / 60000))
  if (min < 2) return 'just now'
  if (min < 60) return `${min} min ago`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.floor(h / 24)
  return d === 1 ? 'yesterday' : `${d} days ago`
}

const sinTildes = (s) => (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// vista: atencion | todos | docentes | mios | creados | urgentes | vencidos | estancados | archivados. Los archivados solo se ven en su vista.
// vista «atencion»: lo que me toca mirar (ver motivosAtencion); `motivo` la reduce a un solo motivo y `novedades` es el mapa { ticket_id: { sin_leer, nuevo } }.
export function filtrarTickets(tickets, { vista = 'todos', estado = '', prioridad = '', tipo = '', area = '', responsable = '', texto = '', novedades = {}, motivo = '', equipos = [] }, uid, hoy = hoyLima(), ahora = Date.now()) {
  const q = sinTildes(texto.trim())
  return tickets.filter((t) => {
    if (vista === 'archivados' ? !t.archivado : t.archivado) return false
    if (vista === 'docentes' && t.origen !== 'docente') return false
    if (vista === 'atencion') {
      const m = motivosAtencion(t, uid, novedades, hoy, ahora, equipos)
      if (!(motivo ? m.includes(motivo) : m.length > 0)) return false
    }
    if (vista === 'mios' && !esMio(t, uid, equipos)) return false
    if (vista === 'creados' && t.creado_por !== uid) return false
    if (vista === 'urgentes' && !(t.prioridad === 'urgente' && t.estado !== 'realizado')) return false
    if (vista === 'vencidos' && !vencido(t, hoy)) return false
    if (vista === 'estancados' && !estancado(t, ahora)) return false
    if (estado && t.estado !== estado) return false
    if (prioridad && t.prioridad !== prioridad) return false
    if (tipo && t.tipo !== tipo) return false
    if (area === 'sin' ? Boolean(t.area) : area && t.area !== area) return false
    if (responsable === 'sin' ? responsablesDe(t).length > 0 : responsable && !responsablesDe(t).includes(responsable)) return false
    if (q && !sinTildes(t.titulo).includes(q) && !sinTildes(t.codigo).includes(q)) return false
    return true
  })
}

// ---------------------------------------------------------------------------------------------------------------------
// «Necesita mi atención»: que ningún ticket se pase
// ---------------------------------------------------------------------------------------------------------------------

export const HORAS_POR_VENCER = 48
// Por vencer = fecha límite hoy o dentro de los próximos 2 días y aún no realizado (los vencidos van aparte).
export const porVencer = (t, hoy = hoyLima()) => Boolean(t.fecha_limite) && t.estado !== 'realizado' && t.fecha_limite >= hoy && t.fecha_limite <= sumarDias(hoy, HORAS_POR_VENCER / 24)

// Por qué un ticket pide mi atención: comentarios de otros sin leer (si participo), asignado y sin abrir, vencido, por vencer o estancado (si es mío).
// `novedades`: { [ticket_id]: { sin_leer, nuevo } }. Devuelve una lista de claves: comentarios | nuevos | vencidos | porVencer | estancados.
export function motivosAtencion(t, uid, novedades = {}, hoy = hoyLima(), ahora = Date.now(), equipos = []) {
  if (t.archivado) return []
  const n = novedades[t.id]
  const m = []
  if (n?.sin_leer > 0) m.push('comentarios')
  if (esMio(t, uid, equipos)) {
    if (n?.nuevo && t.estado !== 'realizado') m.push('nuevos')
    if (vencido(t, hoy)) m.push('vencidos')
    else if (porVencer(t, hoy)) m.push('porVencer')
    if (estancado(t, ahora)) m.push('estancados')
  }
  return m
}

// Cuántos tickets hay por motivo (para la franja de resumen). Un ticket puede contar en varios motivos.
export function resumenAtencion(tickets, uid, novedades = {}, hoy = hoyLima(), ahora = Date.now(), equipos = []) {
  const r = { comentarios: 0, nuevos: 0, vencidos: 0, porVencer: 0, estancados: 0 }
  for (const t of tickets) for (const m of motivosAtencion(t, uid, novedades, hoy, ahora, equipos)) r[m]++
  return r
}

// Avisos de la campana agrupados: los comentarios y cambios de estado del mismo ticket (sin leer o leídos) se juntan en una sola línea.
export function agruparNotificaciones(items) {
  const grupos = []
  const indice = new Map()
  for (const n of items) {
    const agrupable = n.tipo === 'comentario' || n.tipo === 'estado'
    const clave = agrupable ? `${n.ticket_id}|${n.tipo}|${n.leida}` : n.id
    let g = indice.get(clave)
    if (!g) {
      g = { clave, tipo: n.tipo, ticket_id: n.ticket_id, ids: [], leida: n.leida, created_at: n.created_at, mensaje: n.mensaje, creado_por: n.creado_por, cantidad: 0 }
      indice.set(clave, g)
      grupos.push(g)
    }
    g.ids.push(n.id)
    g.cantidad++
  }
  return grupos
}

// Texto de un aviso agrupado. `ticket` puede faltar (archivado o no cargado): entonces se usa el mensaje guardado.
export function textoNotificacion(g, ticket, nombre) {
  if (!ticket || (g.tipo !== 'comentario' && g.tipo !== 'estado')) return g.mensaje
  const quien = nombreCorto(nombre(g.creado_por), 'Someone')
  const que = `${ticket.codigo}: ${ticket.titulo}`
  if (g.tipo === 'comentario') return g.cantidad > 1 ? `${g.cantidad} new comments on ${que}` : `${quien} commented on ${que}`
  const ahora = etiquetaEstado(ticket.estado)
  return g.cantidad > 1 ? `${que} changed status ${g.cantidad} times (now ${ahora})` : `${quien} changed the status of ${que} (now ${ahora})`
}

const PESO = { urgente: 0, alta: 1, media: 2, baja: 3 }
// Orden dentro de una columna: prioridad, luego fecha límite más próxima, luego el más reciente.
export const ordenarTickets = (a, b) =>
  PESO[a.prioridad] - PESO[b.prioridad] ||
  (a.fecha_limite ?? '9999') .localeCompare(b.fecha_limite ?? '9999') ||
  (a.created_at ?? '').localeCompare(b.created_at ?? '') || // a igual prioridad y fecha, el más antiguo primero (cola)
  (a.codigo ?? '').localeCompare(b.codigo ?? '')

// «juan.perez@x.com» → «juan.perez»; sin dato → texto de reemplazo.
export const nombreCorto = (correo, vacio = 'Unassigned') => (correo ? correo.split('@')[0] : vacio)

export function textoHistorial(h, nombre) {
  const quien = nombre(h.usuario_id)
  if (h.accion === 'cambió') {
    const lista = (v) => (v ? v.split(',').map((id) => nombreCorto(nombre(id), 'someone')).join(', ') : 'nobody')
    const valor = (v) => (h.campo === 'responsables' ? lista(v) : h.campo === 'responsable' ? nombre(v, 'nobody') : h.campo === 'estado' ? etiquetaEstado(v) : h.campo === 'prioridad' ? etiquetaPrioridad(v) : h.campo === 'tipo' ? etiquetaTipo(v) : h.campo === 'area' || h.campo === 'equipo' ? (v ? etiquetaArea(v) : h.campo === 'equipo' ? 'no team' : 'no area') : v || '—')
    const campo = { titulo: 'the title', descripcion: 'the description', tipo: 'the type', area: 'the area', prioridad: 'the priority', estado: 'the status', responsable: 'the assignee', responsables: 'the assignees', fecha_limite: 'the due date', checklist: 'the checklist', proximo_paso: 'the next step', motivo_urgencia: 'the urgency reason', equipo: 'the team', tomado_por: 'who is on it' }[h.campo] ?? h.campo
    if (h.campo === 'descripcion') return `${quien} edited the description`
    return `${quien} changed ${campo}: ${valor(h.valor_anterior)} → ${valor(h.valor_nuevo)}`
  }
  const verbo = { 'creó': 'created', 'archivó': 'archived', 'restauró': 'restored' }[h.accion] ?? h.accion
  if (h.accion === 'respondió al docente') return `${quien} replied to the teacher`
  if (h.accion === 'pidió novedades') return `${quien} asked for an update`
  return h.accion === 'comentó' ? `${quien} commented` : `${quien} ${verbo} the ticket`
}

// ---------------------------------------------------------------------------------------------------------------------
// Checklist, «estancado», plantillas por tipo y calendario por fecha límite
// ---------------------------------------------------------------------------------------------------------------------

export const checklistDe = (t) => (Array.isArray(t.checklist) ? t.checklist : [])
// Avance del checklist: { hechos, total, completo }; total 0 = sin checklist.
export function progresoChecklist(t) {
  const items = checklistDe(t)
  const hechos = items.filter((i) => i.hecho).length
  return { hechos, total: items.length, completo: items.length > 0 && hechos === items.length }
}

// Estancado: en proceso o en espera sin ningún movimiento (cambio, comentario o checklist) desde hace DIAS_ESTANCADO días o más.
export const DIAS_ESTANCADO = 5
export const diasSinMovimiento = (t, ahora = Date.now()) => Math.max(0, Math.floor((ahora - new Date(t.updated_at).getTime()) / 86400000))
export const estancado = (t, ahora = Date.now()) => !t.archivado && (t.estado === 'en_proceso' || t.estado === 'en_espera') && diasSinMovimiento(t, ahora) >= DIAS_ESTANCADO

// Plantilla de descripción por tipo: se propone al crear el ticket (el equipo la completa en vez de escribir desde cero).
export const PLANTILLAS = {
  tarea: 'Goal:\n\nDetails / steps:\n\nDone when:\n',
  solicitud: 'What is requested:\n\nWho requests it and why:\n\nNeeded by (date):\n',
  incidencia: 'What happened:\n\nWho or what is affected (student, classroom, teacher):\n\nWhen it happened:\n\nImpact:\n\nWhat is needed to fix it:\n',
  informe: 'Summary:\n\nDetails:\n\nWho should know / next steps (if any):\n',
}

// Calendario mensual (semanas de lunes a domingo): matriz de semanas con fechas AAAA-MM-DD y si pertenecen al mes mostrado.
const iso = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
export function mesGrid(anio, mes) {
  const primero = new Date(Date.UTC(anio, mes, 1))
  const desfase = (primero.getUTCDay() + 6) % 7
  const inicio = new Date(Date.UTC(anio, mes, 1 - desfase))
  const dias = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate()
  const semanas = Math.ceil((desfase + dias) / 7)
  return Array.from({ length: semanas }, (_, s) =>
    Array.from({ length: 7 }, (_, d) => {
      const f = new Date(inicio.getTime() + (s * 7 + d) * 86400000)
      return { fecha: iso(f), delMes: f.getUTCMonth() === mes }
    }),
  )
}
// Tickets agrupados por fecha límite: Map(fecha → tickets). Los que no tienen fecha no aparecen.
export function ticketsPorFecha(tickets) {
  const m = new Map()
  for (const t of tickets) {
    if (!t.fecha_limite) continue
    if (!m.has(t.fecha_limite)) m.set(t.fecha_limite, [])
    m.get(t.fecha_limite).push(t)
  }
  for (const lista of m.values()) lista.sort(ordenarTickets)
  return m
}

// Carga de trabajo por persona (para los personajes del equipo): tickets abiertos asignados, por prioridad, y cuántos cerró en la última semana.
// Ánimo: libre (0) · tranquilo (1-3) · cargado (4-7) · agobiado (8 o más, o 3 o más vencidos).
export const DIAS_RECIENTE = 7
export function cargaPorPersona(tickets, personal, ahora = Date.now(), hoy = hoyLima()) {
  const corte = ahora - DIAS_RECIENTE * 86400000
  return personal.map((p) => {
    const suyos = tickets.filter((t) => !t.archivado && responsablesDe(t).includes(p.user_id))
    const abiertos = suyos.filter((t) => t.estado !== 'realizado')
    const porPrioridad = { urgente: 0, alta: 0, media: 0, baja: 0 }
    for (const t of abiertos) porPrioridad[t.prioridad] = (porPrioridad[t.prioridad] ?? 0) + 1
    const vencidos = abiertos.filter((t) => vencido(t, hoy)).length
    const hechosSemana = suyos.filter((t) => t.estado === 'realizado' && Date.parse(t.updated_at) >= corte).length
    const n = abiertos.length
    const animo = n === 0 ? 'libre' : n >= 8 || vencidos >= 3 ? 'agobiado' : n >= 4 ? 'cargado' : 'tranquilo'
    // Cajas en el orden en que se apilan: lo más pesado abajo.
    const cajas = abiertos.slice().sort(ordenarTickets).reverse().map((t) => t.prioridad)
    return { id: p.user_id, correo: p.correo, abiertos: n, porPrioridad, vencidos, hechosSemana, animo, cajas }
  })
}

// ---------------------------------------------------------------------------------------------------------------------
// Aviso por WhatsApp al docente (enlace wa.me con el mensaje ya escrito; lo envía una persona del equipo)
// ---------------------------------------------------------------------------------------------------------------------

// Solo dígitos con código de país. Un número de 9 dígitos se toma como peruano (+51). Devuelve '' si no parece un celular.
export function telefonoWhatsapp(celular) {
  const d = String(celular ?? '').replace(/\D/g, '').replace(/^00/, '')
  if (d.length === 9) return `51${d}`
  return d.length >= 10 && d.length <= 15 ? d : ''
}

export function mensajeUpdateConsulta(ticket, enlace) {
  const nombre = (ticket.docente_nombre ?? '').trim().split(/\s+/)[0]
  return `Hi${nombre ? ` ${nombre}` : ''}! Your question ${ticket.codigo} ("${ticket.titulo}") has an update. You can read it and reply here: ${enlace}`
}

export const enlaceWhatsapp = (celular, mensaje) => {
  const tel = telefonoWhatsapp(celular)
  return tel ? `https://wa.me/${tel}?text=${encodeURIComponent(mensaje)}` : ''
}
