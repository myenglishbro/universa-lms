import { supabase } from '../lib/supabase'
import { datos } from './util'

const rpc = async (nombre, args) => datos(await supabase.rpc(nombre, args))

// Lecturas: las filtra RLS (solo personal activo). Las escrituras pasan únicamente por funciones SQL.
export const listarTickets = async () => datos(await supabase.from('tickets').select('*').order('updated_at', { ascending: false }).limit(1000))
export const personalTickets = () => rpc('ticket_personal')
export const comentariosDe = async (id) => datos(await supabase.from('ticket_comentarios').select('*').eq('ticket_id', id).order('created_at'))
export const historialDe = async (id) => datos(await supabase.from('ticket_historial').select('*').eq('ticket_id', id).order('created_at', { ascending: false }))
export const misNotificaciones = async () =>
  datos(await supabase.from('ticket_notificaciones').select('*').order('created_at', { ascending: false }).limit(30))

export const crearTicket = (t) =>
  rpc('ticket_crear', {
    p_titulo: t.titulo,
    p_descripcion: t.descripcion || null,
    p_tipo: t.tipo,
    p_prioridad: t.prioridad,
    p_responsables: t.responsables ?? [],
    p_fecha_limite: t.fecha_limite || null,
    p_area: t.area || null,
    p_motivo_urgencia: t.motivo_urgencia || null,
    p_proximo_paso: t.proximo_paso || null,
    p_equipo: t.equipo || null,
  })
// cambios: solo las claves a modificar (titulo, descripcion, tipo, prioridad, estado, area, equipo, tomado_por, responsables [lista de usuarios], fecha_limite, proximo_paso, motivo_urgencia).
// Al bajar la urgencia se puede enviar `nota` (queda como comentario).
export const actualizarTicket = (id, cambios) => rpc('ticket_actualizar', { p_id: id, p_cambios: cambios })
// `visibleDocente`: en una consulta de docente, el mensaje lo ve también el docente (si no, es un comentario interno).
export const comentarTicket = (id, texto, visibleDocente = false) => rpc('ticket_comentar', { p_id: id, p_texto: texto, p_visible_docente: visibleDocente })
// Guarda la lista completa de pasos [{ id, texto, hecho }] y devuelve la lista normalizada.
export const guardarChecklist = (id, items) => rpc('ticket_checklist_guardar', { p_id: id, p_items: items })
// Avisa a los responsables que alguien espera novedades (máximo una vez al día por ticket).
export const pedirNovedades = (id) => rpc('ticket_pedir_novedades', { p_id: id })
// Equipos (las áreas): [{ area, personas: nombres detrás de la cuenta, miembros: [user_id] }]. Solo un administrador los guarda.
export const equiposTickets = () => rpc('ticket_equipos_listar')
export const guardarEquipo = (area, personas, miembros) => rpc('ticket_equipo_guardar', { p_area: area, p_personas: personas, p_miembros: miembros })
export const archivarTicket = (id, archivar = true) => rpc('ticket_archivar', { p_id: id, p_archivar: archivar })
export const marcarLeidas = (ids = null) => rpc('ticket_marcar_leidas', { p_ids: ids })
// Novedades de mis tickets: [{ ticket_id, sin_leer, nuevo, visto_at }] (comentarios de otros sin leer y asignados sin abrir). Dejar el ticket como visto al abrirlo y al cerrarlo.
export const misNovedades = () => rpc('ticket_novedades')
export const marcarVisto = (id) => rpc('ticket_marcar_visto', { p_id: id })

// Cambios en vivo: llama a `alCambiar` cuando alguien modifica tickets, comentarios o historial. Devuelve la función para cancelar.
// `filtro` (opcional, p. ej. «user_id=eq.<id>») limita los eventos a las filas que importan.
export function suscribirTickets(tablas, alCambiar, filtro) {
  const canal = supabase.channel(`tickets-${tablas.join('-')}-${Math.random().toString(36).slice(2)}`)
  tablas.forEach((tabla) => canal.on('postgres_changes', { event: '*', schema: 'public', table: tabla, ...(filtro ? { filter: filtro } : {}) }, alCambiar))
  canal.subscribe()
  return () => supabase.removeChannel(canal)
}

// Consultas del docente (portal): solo ve las suyas y los mensajes dirigidos a él.
export const crearConsulta = (c) => rpc('consulta_docente_crear', { p_titulo: c.titulo, p_descripcion: c.descripcion, p_area: c.area, p_tipo: c.tipo, p_prioridad: c.prioridad, p_fecha_limite: c.fecha_limite || null, p_responsables: c.responsables ?? [] })
export const personalConsultas = () => rpc('consulta_docente_personal')
export const misConsultas = () => rpc('consultas_docente_mias')
export const mensajesConsulta = (id) => rpc('consulta_docente_mensajes', { p_id: id })
export const responderConsulta = (id, texto) => rpc('consulta_docente_comentar', { p_id: id, p_texto: texto })
export const consultasSinLeer = () => rpc('consultas_docente_sin_leer')
