import { supabase } from '../lib/supabase'
import { datos } from './util'

const rpc = async (nombre, args) => datos(await supabase.rpc(nombre, args))

// Administración: evidencia de las clases dictadas (asistencia, tema, grabación a 24 h), por docente y por salón.
export const supervisionClases = (desde, hasta) => rpc('admin_supervision_clases', { p_desde: desde, p_hasta: hasta })
// Muestra aleatoria de clases grabadas para revisar.
export const muestraGrabaciones = (desde, hasta, porDocente = 2) => rpc('admin_muestra_grabaciones', { p_desde: desde, p_hasta: hasta, p_por_docente: porDocente })
// Observaciones de clases.
export const observaciones = (docenteId = null, limite = 100) => rpc('admin_observaciones', { p_docente: docenteId, p_limite: limite })
export const guardarObservacion = (d) => rpc('admin_guardar_observacion', { p_datos: d })
export const cerrarSeguimiento = (id) => rpc('admin_cerrar_seguimiento', { p_id: id })
