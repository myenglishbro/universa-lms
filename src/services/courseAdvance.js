import { supabase } from '../lib/supabase'
import { datos } from './util'

const minutosDe = (h) => {
  const [a, b] = [h.hora_inicio, h.hora_fin].map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)))
  return b - a
}

// Datos del aula que necesita el Course Advance: nivel, minutos por clase, tipo de alumno y capacidad.
// Lo leen igual el docente y la administración. Si no se puede leer, devuelve null y las pantallas funcionan sin él.
export async function parametrosCourseAdvance(salonId) {
  const r = datos(
    await supabase
      .from('salones')
      .select('capacidad, ciclo_desde, ciclo_hasta, niveles!salones_nivel_fk(codigo), planes_academicos(minutos_clase, tipo_alumno), frecuencias(minutos_por_clase), salon_horarios(hora_inicio, hora_fin)')
      .eq('id', salonId)
      .maybeSingle(),
  )
  if (!r) return null
  const porFrecuencia = Array.isArray(r.frecuencias?.minutos_por_clase) ? r.frecuencias.minutos_por_clase[0] : null
  return {
    nivelCodigo: r.niveles?.codigo ?? '',
    minutos: r.planes_academicos?.minutos_clase ?? porFrecuencia ?? (r.salon_horarios?.[0] ? minutosDe(r.salon_horarios[0]) : 0),
    tipoAlumno: r.planes_academicos?.tipo_alumno ?? 'nuevo',
    capacidad: r.capacidad,
    cicloDesde: r.ciclo_desde ?? null,
    cicloHasta: r.ciclo_hasta ?? null,
  }
}
