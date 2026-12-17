import { supabase } from '../lib/supabase'
import { datos } from './util'

const minutosDe = (h) => {
  const [a, b] = [h.hora_inicio, h.hora_fin].map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)))
  return b - a
}

// Datos del aula que necesita el Course Advance: nivel, minutos por clase, tipo de alumno y capacidad.
// Lo leen igual el docente y la administración. Si no se puede leer, devuelve null y las pantallas funcionan sin él.
export async function parametrosCourseAdvance(salonId) {
  // La función de la base sirve a todos (también al estudiante). Si aún no existe, se lee directo como antes.
  const porFuncion = await supabase.rpc('course_advance_parametros', { p_salon: salonId })
  if (!porFuncion.error) {
    const d = porFuncion.data
    if (!d) return null
    return {
      nivelCodigo: d.nivel_codigo ?? '',
      minutos: d.minutos_plan ?? d.minutos_frecuencia ?? d.minutos_horario ?? 0,
      tipoAlumno: d.tipo_alumno ?? 'nuevo',
      capacidad: d.capacidad,
      nombre: d.nombre ?? '',
      paquete: d.paquete,
      modalidadCodigo: d.modalidad_codigo ?? '',
      formato: d.formato ?? '',
      cicloDesde: d.ciclo_desde ?? null,
      cicloHasta: d.ciclo_hasta ?? null,
    }
  }
  const [consulta, paquete] = await Promise.all([
    supabase
      .from('salones')
      .select('nombre, capacidad, ciclo_desde, ciclo_hasta, niveles!salones_nivel_fk(codigo), planes_academicos(minutos_clase, tipo_alumno, modalidades(codigo)), frecuencias(minutos_por_clase, formato), salon_horarios(hora_inicio, hora_fin)')
      .eq('id', salonId)
      .maybeSingle(),
    // Si la función aún no existe o no responde, se deduce por capacidad, modalidad, frecuencia y nombre.
    supabase.rpc('salon_es_privado', { p_salon: salonId }).then((x) => (x.error ? null : x.data === true), () => null),
  ])
  const r = datos(consulta)
  if (!r) return null
  const porFrecuencia = Array.isArray(r.frecuencias?.minutos_por_clase) ? r.frecuencias.minutos_por_clase[0] : null
  return {
    nivelCodigo: r.niveles?.codigo ?? '',
    minutos: r.planes_academicos?.minutos_clase ?? porFrecuencia ?? (r.salon_horarios?.[0] ? minutosDe(r.salon_horarios[0]) : 0),
    tipoAlumno: r.planes_academicos?.tipo_alumno ?? 'nuevo',
    capacidad: r.capacidad,
    nombre: r.nombre ?? '',
    paquete,
    modalidadCodigo: r.planes_academicos?.modalidades?.codigo ?? '',
    formato: r.frecuencias?.formato ?? '',
    cicloDesde: r.ciclo_desde ?? null,
    cicloHasta: r.ciclo_hasta ?? null,
  }
}

export const CAMBIO_COURSE_ADVANCE = 'universa:course-advance'

// Cambios de administración sobre el temario. Sin la función en la base, el temario se muestra sin cambios.
export async function cambiosCourseAdvance(salonId) {
  const { data, error } = await supabase.rpc('course_advance_cambios_salon', { p_salon: salonId })
  return error ? [] : (data ?? [])
}

// Distribución de las clases: `clases` null = volver al orden original. `base` = para todos los salones con el mismo temario.
export async function guardarOrdenCourseAdvance({ salonId, firma, base, clases }) {
  const { error } = await supabase.rpc('guardar_course_advance_orden', { p_salon: salonId, p_firma: firma, p_base: base, p_clases: clases })
  if (error) throw new Error(error.code === 'PGRST202' ? 'The database is not ready yet: run 20270114100000_course_advance_orden.sql in Supabase.' : error.message)
  window.dispatchEvent(new Event(CAMBIO_COURSE_ADVANCE))
}

// `firma` = cambiar el temario base del nivel; sin firma, solo esa clase de este salón. `lineas` null = quitar el cambio.
export async function guardarCambioCourseAdvance({ salonId, clase = null, firma = null, lineas }) {
  const { error } = await supabase.rpc('guardar_course_advance', { p_salon: salonId, p_clase: firma ? null : clase, p_firma: firma, p_lineas: lineas })
  if (error) throw new Error(error.code === 'PGRST202' ? 'The database is not ready yet: run 20270112100000_course_advance_cambios.sql in Supabase.' : error.message)
  window.dispatchEvent(new Event(CAMBIO_COURSE_ADVANCE))
}

// Todas las clases del salón (pasadas y futuras) para numerarlas en el calendario del estudiante. Sin la función, lista vacía.
export async function sesionesCourseAdvance(salonId) {
  const { data, error } = await supabase.rpc('course_advance_sesiones', { p_salon: salonId })
  return error ? [] : (data ?? [])
}

// Calendario del salón frente a las clases del temario. Sin `aplicar` solo simula y devuelve cómo quedaría.
export async function ajustarCalendario(salonId, total, aplicar = false) {
  const { data, error } = await supabase.rpc('ajustar_total_clases', { p_salon: salonId, p_total: total, p_aplicar: aplicar })
  if (error) throw new Error(error.code === 'PGRST202' ? 'The database is not ready yet: run 20270115100000_ajustar_total_clases.sql in Supabase.' : error.message)
  return data
}
