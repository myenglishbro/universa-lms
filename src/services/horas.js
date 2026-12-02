import { supabase } from '../lib/supabase'
import { datos } from './util'

const rpc = async (nombre, args) => datos(await supabase.rpc(nombre, args))

// Administración y RR. HH.: horas por periodo (p_desde y p_hasta incluidos, 'YYYY-MM-DD').
export const resumenHoras = (desde, hasta) => rpc('horas_resumen', { p_desde: desde, p_hasta: hasta })
export const detalleHoras = (desde, hasta, docenteId) => rpc('horas_detalle', { p_desde: desde, p_hasta: hasta, p_docente: docenteId })
// Administración: enlace de Zoom único y corrección de marcas. `entrada` null borra la marca.
export const zoomClase = () => rpc('zoom_clase')
export const guardarZoom = (url) => rpc('guardar_zoom', { p_url: url })
export const ajustarMarca = (sesionId, entrada, salida, nota) => rpc('ajustar_marca', { p_sesion: sesionId, p_entrada: entrada, p_salida: salida, p_nota: nota || null })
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
