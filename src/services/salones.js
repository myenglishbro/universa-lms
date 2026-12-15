import { supabase } from '../lib/supabase'
import { datos, fallo, todas } from './util'

const hora = (t) => t.slice(0, 5) // "18:00:00" -> "18:00"

// Forma que usa la interfaz (camelCase, sin nulos para que los inputs sean controlados).
function aSalon(r) {
  return {
    id: r.id,
    codigo: r.codigo,
    nombre: r.nombre,
    nivelId: r.nivel_id ?? '',
    nivel: r.niveles?.nombre ?? '',
    planId: r.plan_id ?? '',
    frecuenciaId: r.frecuencia_id ?? '',
    frecuencia: r.frecuencias
      ? { nombre: r.frecuencias.nombre, intensidad: r.frecuencias.intensidad ?? '', formato: r.frecuencias.formato, minutos: r.frecuencias.minutos_por_clase }
      : null,
    cicloDesde: r.ciclo_desde ?? '',
    cicloHasta: r.ciclo_hasta ?? '',
    plan: r.planes_academicos
      ? {
          nivel: r.planes_academicos.niveles.nombre,
          modalidad: r.planes_academicos.modalidades.nombre,
          minutos: r.planes_academicos.minutos_clase,
          sesionesSemana: r.planes_academicos.sesiones_semana,
          tipoAlumno: r.planes_academicos.tipo_alumno,
        }
      : null,
    curso: r.curso ?? '',
    docenteId: r.docente_id ?? '',
    docente: r.docentes?.nombre ?? '',
    fechaInicio: r.fecha_inicio,
    fechaFin: r.fecha_fin_estimada ?? '',
    capacidad: r.capacidad,
    totalSesiones: r.total_sesiones ?? '',
    estado: r.estado,
    archivadoAt: r.archivado_at ?? null,
    cicloArchivo: r.ciclo_archivo ?? '',
    observaciones: r.observaciones ?? '',
    enlaceRecursos: r.enlace_recursos ?? '',
    horarios: r.salon_horarios
      .map((h) => ({ dia: h.dia, horaInicio: hora(h.hora_inicio), horaFin: hora(h.hora_fin) }))
      .sort((a, b) => a.dia - b.dia || a.horaInicio.localeCompare(b.horaInicio)),
  }
}

export async function listarSalones() {
  const filas = await todas(() =>
    supabase
      .from('salones')
      .select(
        '*, niveles!salones_nivel_fk(nombre), docentes(nombre), salon_horarios(dia, hora_inicio, hora_fin), planes_academicos(minutos_clase, sesiones_semana, tipo_alumno, niveles(nombre), modalidades(nombre)), frecuencias(nombre, intensidad, formato, minutos_por_clase)',
      )
      .order('fecha_inicio', { ascending: false })
      .order('id'),
  )
  const paquetes = await paquetesPorSalon()
  return filas.map((r) => ({ ...aSalon(r), paquete: paquetes[r.id] ?? null }))
}

// Salones que pertenecen a un paquete de horas, con sus horas (en minutos), indexado por id de salón.
// Es un extra: si no se puede leer (permisos), los salones se muestran igual, sin marca de paquete.
async function paquetesPorSalon() {
  try {
    const filas = await todas(() => supabase.from('paquete_saldos').select('salon_id, compradas, ajustes, consumidas, disponibles, anulado').not('salon_id', 'is', null).order('id'))
    const por = {}
    for (const f of filas.filter((x) => !x.anulado)) {
      const a = (por[f.salon_id] ??= { contratadas: 0, consumidas: 0, disponibles: 0 })
      a.contratadas += f.compradas + f.ajustes
      a.consumidas += f.consumidas
      a.disponibles += f.disponibles
    }
    return por
  } catch {
    return {}
  }
}

// Estudiantes con matrícula activa por salón, indexado por id de salón. Es un extra: si no se puede leer, el dashboard avisa sin inventar cifras.
export async function contarEstudiantesActivos() {
  const filas = await todas(() => supabase.from('matriculas').select('salon_id').eq('estado', 'activa').order('id'))
  const por = {}
  for (const f of filas) por[f.salon_id] = (por[f.salon_id] ?? 0) + 1
  return por
}

// Estudiantes activos con su contacto, por salón: { [salonId]: [{ id, nombre, telefono, correo }] }.
// Una sola consulta compartida (pedido de libros y resultados del ciclo la usan a la vez) y guardada 2 minutos.
let contactosCache = null
export function listarContactosActivos(forzar = false) {
  if (!forzar && contactosCache && Date.now() - contactosCache.t < 120000) return contactosCache.p
  const p = todas(() => supabase.from('matriculas').select('salon_id, alumno_id, alumnos(nombre, telefono, correo)').eq('estado', 'activa').order('id')).then((filas) => {
    const por = {}
    for (const f of filas) if (f.alumnos) (por[f.salon_id] ??= []).push({ id: f.alumno_id, nombre: f.alumnos.nombre, telefono: f.alumnos.telefono ?? '', correo: f.alumnos.correo ?? '' })
    return por
  })
  contactosCache = { t: Date.now(), p }
  p.catch(() => {
    if (contactosCache?.p === p) contactosCache = null
  })
  return p
}

// Nombres de los estudiantes activos por salón: { [salonId]: [nombre] } (para el pedido de libros).
export async function listarAlumnosActivos() {
  const c = await listarContactosActivos()
  return Object.fromEntries(Object.entries(c).map(([id, l]) => [id, l.map((x) => x.nombre)]))
}

// Progreso académico por salón (solo salones con total de sesiones), indexado por id.
export async function listarProgreso() {
  const filas = await todas(() => supabase.from('salon_progreso').select('*').order('salon_id'))
  return Object.fromEntries(
    filas.map((r) => [
      r.salon_id,
      {
        total: r.total_sesiones,
        sesiones: r.sesiones,
        realizadas: r.realizadas,
        programadas: r.programadas,
        canceladas: r.canceladas,
        porRegistrar: r.por_registrar,
        restantes: r.restantes,
        sinProgramar: r.sin_programar,
        proximaFecha: r.proxima_fecha,
      },
    ]),
  )
}

// Clases pasadas sin registro o sin grabación por salón (indexado por id). Es un extra: si falla, la lista de salones sigue funcionando.
export async function listarPendientes() {
  const filas = datos(await supabase.rpc('pendientes_salones'))
  return Object.fromEntries(filas.map((r) => [r.salon_id, { sinRegistro: r.sin_registro, sinGrabacion: r.sin_grabacion, desde: r.primera_fecha }]))
}

// Niveles académicos oficiales (clasificación única de los salones).
export async function listarNiveles() {
  return datos(await supabase.from('niveles').select('id, codigo, nombre, orden').order('orden'))
}

export async function listarDocentes() {
  return datos(await supabase.from('docentes').select('id, nombre, correo, activo').order('nombre'))
}

// Crea (id null) o edita un salón junto con sus horarios en una sola transacción (función guardar_salon).
export async function guardarSalon(id, s) {
  const salonId = datos(
    await supabase.rpc('guardar_salon', {
      p_id: id,
      p_salon: {
        nombre: s.nombre,
        nivel_id: s.nivelId,
        docente_id: s.docenteId,
        fecha_inicio: s.fechaInicio,
        capacidad: s.capacidad,
        total_sesiones: s.totalSesiones,
        estado: s.estado,
        observaciones: s.observaciones,
        plan_id: s.planId,
        frecuencia_id: s.frecuenciaId,
        ciclo_desde: s.planId ? s.cicloDesde : '',
        ciclo_hasta: s.planId ? s.cicloHasta : '',
      },
      p_horarios: s.horarios.map((h) => ({ dia: h.dia, hora_inicio: h.horaInicio, hora_fin: h.horaFin })),
    }),
  )
  // Enlace opcional a los recursos (Drive): se guarda aparte; al editar solo se toca si cambió.
  const enlace = (s.enlaceRecursos ?? '').trim()
  if (id === null || id === undefined ? enlace : enlace !== (s.enlaceRecursosOriginal ?? enlace)) {
    datos(await supabase.rpc('guardar_enlace_recursos', { p_salon: id ?? salonId, p_url: enlace }))
  }
}

// Enlace de recursos del curso para administración, docente o estudiante del salón ('' si no hay).
export async function enlaceRecursos(salonId) {
  return datos(await supabase.rpc('portal_enlace_recursos', { p_salon: salonId })) ?? ''
}

// Elimina un salón creado por error (libera horario y docente). La base lo rechaza si ya tiene estudiantes, ejercicios o archivo.
export async function eliminarSalon(id) {
  datos(await supabase.rpc('eliminar_salon', { p_id: id }))
}

// Pasa a «En curso» los salones planificados cuya fecha de inicio ya llegó. No cierra nada: «Finalizado» es siempre manual.
export async function sincronizarEstados() {
  return datos(await supabase.rpc('sincronizar_estados_salones'))
}

export async function cambiarEstado(id, estado) {
  const filas = datos(await supabase.from('salones').update({ estado }).eq('id', id).select('id'))
  // RLS no devuelve error cuando bloquea un UPDATE: simplemente no afecta filas.
  if (filas.length === 0) throw fallo({ code: '42501', message: '' })
}

export async function crearDocente({ nombre, correo, activo }) {
  return datos(
    await supabase
      .from('docentes')
      .insert({ nombre: nombre.trim(), correo: correo.trim() || null, activo })
      .select('id, nombre, correo, activo')
      .single(),
  )
}

// Archivo de ciclos: cierra los salones finalizados bajo un nombre de ciclo (ver migración archivo_ciclos).
export async function archivarSalones(ids, ciclo) {
  return datos(await supabase.rpc('archivar_salones', { p_salones: ids, p_ciclo: ciclo }))
}

// Copia fija de cada estudiante por salón archivado (solo administración; incluye el informe de notas).
export async function listarArchivoAlumnos() {
  return datos(
    await supabase
      .from('archivo_alumnos')
      .select('id, salon_id, alumno_id, alumno_nombre, ciclo, matricula_estado, fecha_inicio, fecha_fin, motivo_retiro, informe')
      .order('alumno_nombre'),
  )
}

// Choques de un horario semanal (con su rango de fechas) contra lo que ya ocupa a los docentes: otros salones y clases
// particulares programadas. Devuelve Map docenteId -> ["Inglés B1 (Lun 18:00–20:00)", ...]. Un cruce de horas exige además
// que los rangos de fechas se solapen; los horarios contiguos (18–20 y 20–22) no chocan.
// Si el salón aún no tiene calendario, fechaFin va vacía y totalSesiones permite proyectar el fin en la base de datos.
export async function choquesHorarioSalon(horarios, fechaInicio, fechaFin, excluirSalonId, totalSesiones) {
  const filas = datos(
    await supabase.rpc('choques_horario_salon', {
      p_horarios: horarios.map((h) => ({ dia: h.dia, hora_inicio: h.horaInicio, hora_fin: h.horaFin })),
      p_inicio: fechaInicio || null,
      p_fin: fechaFin || null,
      p_total: totalSesiones || null,
      p_docente: null,
      p_excluir: excluirSalonId || null,
    }),
  )
  const dias = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
  const porDocente = new Map()
  for (const f of filas) {
    const cuando = f.fecha ? `${f.fecha.split('-').reverse().join('/')} ` : ''
    const texto = `${f.titulo} (${cuando}${dias[f.dia - 1]} ${hora(f.hora_inicio)}–${hora(f.hora_fin)})`
    porDocente.set(f.docente_id, [...new Set([...(porDocente.get(f.docente_id) ?? []), texto])])
  }
  return porDocente
}

// Docentes ocupados en una fecha y franja concretas (clases particulares y salones). Devuelve Map docenteId -> ["Inglés B1 (18:00–20:00)", ...].
export async function docentesOcupadosFranja(fecha, horaInicio, horaFin) {
  const filas = datos(await supabase.rpc('docentes_ocupados_franja', { p_fecha: fecha, p_inicio: horaInicio, p_fin: horaFin }))
  const porDocente = new Map()
  for (const f of filas) {
    const texto = `${f.titulo} (${hora(f.hora_inicio)}–${hora(f.hora_fin)})`
    porDocente.set(f.docente_id, [...new Set([...(porDocente.get(f.docente_id) ?? []), texto])])
  }
  return porDocente
}
