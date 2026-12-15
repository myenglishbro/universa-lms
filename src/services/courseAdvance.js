import { supabase } from '../lib/supabase'
import { datos } from './util'

const minutosDe = (h) => {
  const [a, b] = [h.hora_inicio, h.hora_fin].map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)))
  return b - a
}

// Datos del aula que necesita el Course Advance: nivel, minutos por clase, tipo de alumno y capacidad.
// Lo leen igual el docente y la administración. Si no se puede leer, devuelve null y las pantallas funcionan sin él.
export async function parametrosCourseAdvance(salonId) {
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
