import { supabase } from '../lib/supabase'
import { datos } from './util'

const rpc = async (nombre, args) => datos(await supabase.rpc(nombre, args))

// Docente asignado o administración
export const clasesDelSalon = (salonId) => rpc('portal_clases_salon', { p_salon: salonId })
// Ids de las sesiones del salón que ya tienen grabación subida
export const clasesConGrabacion = async (salonId) => (await rpc('clases_con_grabacion', { p_salon: salonId })).map((r) => r.sesion_id)
export const sesionRegistro = (sesionId) => rpc('sesion_registro', { p_sesion: sesionId })
export const resumenDelSalon = (salonId) => rpc('asistencia_resumen_salon', { p_salon: salonId })
// Guarda asistencia + tema + materiales de una vez (primera vez o corrección). `alumnos`: [{ alumnoId, estado }]
export const registrarClase = (sesionId, { alumnos, tema, observaciones, materiales }) =>
  rpc('registrar_clase', {
    p_sesion: sesionId,
    p_asistencia: alumnos.map((a) => ({ alumno_id: a.alumnoId, estado: a.estado })),
    p_tema: tema || null,
    p_observaciones: observaciones || null,
    p_materiales: materiales ?? null,
  })
// Avance por sesiones (administración, docente del salón, estudiantes matriculados)
export const progresoDelSalon = (salonId) => rpc('progreso_salon', { p_salon: salonId })
// Estudiante: solo su propio historial
export const miAsistencia = (salonId) => rpc('portal_mi_asistencia', { p_salon: salonId })
// Ficha del estudiante (personal)
export const resumenDelAlumno = (alumnoId) => rpc('asistencia_resumen_alumno', { p_alumno: alumnoId })

// Entrada y salida del docente en cada clase (la hora la pone el servidor). marcarEntrada devuelve { entrada, salida, zoom }.
export const marcasDelSalon = (salonId) => rpc('marcas_salon', { p_salon: salonId })
// Clases del salón que ya se pagaron al docente (se muestran como «Paid» en el calendario).
export const clasesPagadasDelSalon = (salonId) => rpc('clases_pagadas_salon', { p_salon: salonId })
// Reemplazos: { yo, titular, docentes (solo administración), filas }.
export const reemplazosDelSalon = (salonId) => rpc('reemplazos_salon', { p_salon: salonId })
export const asignarReemplazo = (sesionId, docenteId, hasta, nota) => rpc('asignar_reemplazo', { p_sesion: sesionId, p_docente: docenteId, p_hasta: hasta, p_nota: nota || null })
export const quitarReemplazo = (sesionId) => rpc('quitar_reemplazo', { p_sesion: sesionId })
export const marcarEntrada = (sesionId) => rpc('marcar_entrada', { p_sesion: sesionId })
export const marcarSalida = (sesionId) => rpc('marcar_salida', { p_sesion: sesionId })
export const zoomClase = () => rpc('zoom_clase')
