import { courseAdvanceDeSalon } from '../lib/courseAdvance'
import { aplicarCambios } from '../lib/courseAdvanceCambios'
import { temarioDeSalon } from '../lib/revisionPagos'
import { supabase } from '../lib/supabase'
import { cambiosCourseAdvance, parametrosCourseAdvance, sesionesCourseAdvance } from './courseAdvance'
import { datos } from './util'

const rpc = async (nombre, args) => datos(await supabase.rpc(nombre, args))

// Administración y RR. HH.: horas por periodo (p_desde y p_hasta incluidos, 'YYYY-MM-DD').
export const resumenHoras = (desde, hasta) => rpc('horas_resumen', { p_desde: desde, p_hasta: hasta })
export const detalleHoras = (desde, hasta, docenteId) => rpc('horas_detalle', { p_desde: desde, p_hasta: hasta, p_docente: docenteId })
// Administración: enlace de Zoom único y corrección de marcas. `entrada` null borra la marca.
export const zoomClase = () => rpc('zoom_clase')
export const guardarZoom = (url) => rpc('guardar_zoom', { p_url: url })
export const ajustarMarca = (sesionId, entrada, salida, nota) => rpc('ajustar_marca', { p_sesion: sesionId, p_entrada: entrada, p_salida: salida, p_nota: nota || null })
export const marcarClasesDictadas = (docenteId, sesiones, motivo) => rpc('marcar_clases_dictadas', { p_docente: docenteId, p_sesiones: sesiones, p_motivo: motivo })
// Pago: tarifas por servicio, servicio de cada salón y marca de docente nativo (solo administración cambia).
export const tarifasPago = () => rpc('tarifas_pago')
export const asignarServicioSalon = (salonId, servicio) => rpc('asignar_servicio_salon', { p_salon: salonId, p_servicio: servicio })
export const marcarNativo = (docenteId, nativo) => rpc('marcar_docente_nativo', { p_docente: docenteId, p_nativo: nativo })
// Administración: minutos que se pagan de una clase (null = los programados) y tarifa por hora de un docente en un salón o paquete durante un periodo (null = la estándar).
export const ajustarMinutosClase = (claseId, origen, minutos, motivo) => rpc('ajustar_minutos_clase', { p_clase: claseId, p_origen: origen, p_minutos: minutos, p_motivo: motivo || null })
export const fijarTarifaGrupo = (docenteId, grupoId, desde, precio, motivo) => rpc('fijar_tarifa_grupo', { p_docente: docenteId, p_grupo: grupoId, p_desde: desde, p_precio: precio, p_motivo: motivo || null })
// Administración: marcar (o reabrir) el periodo de un docente como pagado. pagosPeriodo lista los docentes ya pagados de un periodo.
export const marcarPeriodoPagado = (docenteId, desde, hasta, pagado, nota) => rpc('marcar_periodo_pagado', { p_docente: docenteId, p_desde: desde, p_hasta: hasta, p_pagado: pagado, p_nota: nota || null })
export const pagosPeriodo = (desde) => rpc('pagos_periodo', { p_desde: desde })
// Administración: sacar una clase del pago (con motivo) o devolverla. origen: 'salon' | 'paquete'.
export const excluirClasePago = (claseId, origen, excluir, motivo) => rpc('excluir_clase_pago', { p_clase: claseId, p_origen: origen, p_excluir: excluir, p_motivo: motivo || null })
// Horas adicionales (fuera de clase): el docente registra, administración revisa. `propias` fuerza solo las del docente que entra.
export const horasAdicionales = (desde, hasta, propias = false) => rpc('horas_adicionales_lista', { p_desde: desde, p_hasta: hasta, p_propias: propias })
export const misHorasInfo = (desde) => rpc('mis_horas_info', { p_desde: desde })
export const registrarHoraAdicional = ({ tipo, fecha, hora, minutos, descripcion }) => rpc('registrar_hora_adicional', { p_tipo: tipo, p_fecha: fecha, p_hora: hora, p_minutos: minutos, p_descripcion: descripcion })
export const eliminarHoraAdicional = (id) => rpc('eliminar_hora_adicional', { p_id: id })
export const revisarHoraAdicional = (id, decision, minutos, motivo) => rpc('revisar_hora_adicional', { p_id: id, p_decision: decision, p_minutos: minutos ?? null, p_motivo: motivo || null })
export const eliminarHoraAdicionalAdmin = (id) => rpc('admin_eliminar_hora_adicional', { p_id: id })
export const tiposAdicionales = () => rpc('tipos_adicionales_lista')
export const crearTipoAdicional = (nombre, precio) => rpc('crear_tipo_adicional', { p_nombre: nombre, p_precio: precio })
export const agregarHoraAdicionalAdmin = ({ docente, tipo, fecha, hora, minutos, descripcion }) => rpc('agregar_hora_adicional_admin', { p_docente: docente, p_tipo: tipo, p_fecha: fecha, p_hora: hora, p_minutos: minutos, p_descripcion: descripcion })
export const asignarDocenteClases = (salonId, docenteId, hasta) => rpc('asignar_docente_clases', { p_salon: salonId, p_docente: docenteId, p_hasta: hasta })
// Administración: revisión previa al pago (pendientes por docente y curso, observaciones, plazos y descuento).
export const revisionPagos = (desde, hasta) => rpc('revision_pagos', { p_desde: desde, p_hasta: hasta })
export const guardarRevisionCurso = (docenteId, desde, grupoId, observaciones, materiales, notas) => rpc('guardar_revision_curso', { p_docente: docenteId, p_desde: desde, p_grupo: grupoId, p_observaciones: observaciones || null, p_materiales: materiales, p_notas: notas })
export const guardarRevisionPago = (docenteId, desde, solicitado, limite, nueva, descuento) => rpc('guardar_revision_pago', { p_docente: docenteId, p_desde: desde, p_solicitado: solicitado, p_limite: limite, p_nueva: nueva, p_descuento: descuento })
// Clases del salón con lo que toca en cada una (Course Advance con los cambios de administración).
export async function temarioSalon(salonId) {
  const [p, cambios, sesiones] = await Promise.all([parametrosCourseAdvance(salonId), cambiosCourseAdvance(salonId), sesionesCourseAdvance(salonId)])
  return p ? temarioDeSalon(aplicarCambios(courseAdvanceDeSalon(p), cambios), sesiones) : null
}
export const guardarComentarioPago = (docenteId, desde, comentario) => rpc('guardar_revision_comentario', { p_docente: docenteId, p_desde: desde, p_comentario: comentario || null })
