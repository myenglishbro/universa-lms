import { cubreHorarios } from './disponibilidad.js'

// Reparte a los docentes, para UNA franja concreta, según puedan tomarla:
//   libres        = sin clase en esa franja y con la disponibilidad semanal que la cubre
//   sinDatos      = sin clase, pero no registraron su disponibilidad (confirmar con el docente)
//   noDisponibles = sin clase, pero marcaron que NO están disponibles
//   ocupados      = ya tienen una clase o reserva que se cruza (con el motivo)
// `ocupados`: Map docenteId -> [textos]. `disp`: Map docenteId -> Set de franjas. `franja`: lista de { dia, horaInicio, horaFin }.
// `incluir(d)` descarta docentes (inactivos, filtros de perfil…). `carga`: Map docenteId -> n.º de salones, para ordenar (menos carga primero).
export function clasificarDocentes({ docentes, ocupados, disp, franja, incluir = () => true, carga = new Map() }) {
  const g = { libres: [], sinDatos: [], noDisponibles: [], ocupados: [] }
  for (const d of docentes) {
    if (!incluir(d)) continue
    const n = carga.get(d.id) ?? 0
    if (ocupados.has(d.id)) {
      g.ocupados.push({ d, n, motivo: ocupados.get(d.id).join(', ') })
      continue
    }
    const franjas = disp.get(d.id)
    if (!franjas) g.sinDatos.push({ d, n })
    else if (cubreHorarios(franjas, franja)) g.libres.push({ d, n })
    else g.noDisponibles.push({ d, n })
  }
  const orden = (a, b) => a.n - b.n || a.d.nombre.localeCompare(b.d.nombre)
  for (const k of Object.keys(g)) g[k].sort(orden)
  return g
}

// Sesiones sueltas del buscador: { fecha, inicio, fin }. Clave estable para detectar repetidas.
export const claveSesion = (s) => `${s.fecha}|${s.inicio}|${s.fin}`
export const sesionValida = (s) => Boolean(s.fecha && s.inicio && s.fin && s.fin > s.inicio)

// Suma sesiones nuevas a la lista sin repetir ninguna y sin pasar del máximo; las devuelve ordenadas por fecha y hora.
export function sumarSesiones(actuales, nuevas, max = 60) {
  const vistas = new Set()
  const out = []
  for (const s of [...actuales, ...nuevas]) {
    const k = claveSesion(s)
    if (vistas.has(k)) continue
    vistas.add(k)
    out.push(s)
  }
  return out.slice(0, max).sort((a, b) => claveSesion(a).localeCompare(claveSesion(b)))
}

// ---------------------------------------------------------------------------------------------------------------------
// Mensaje para compartir (WhatsApp, correo…) con los docentes libres, ANTES de reservar.
// ---------------------------------------------------------------------------------------------------------------------

// «mié 3 dic» (en español, sin depender de la zona horaria del navegador).
export const etiquetaFecha = (fecha) =>
  new Intl.DateTimeFormat('es-PE', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${fecha}T00:00:00Z`)).replace(/[.,]/g, '')

// «mié 3 dic · 18:00–19:00»
export const etiquetaSesion = (fecha, inicio, fin) => `${etiquetaFecha(fecha)} · ${String(inicio).slice(0, 5)}–${String(fin).slice(0, 5)}`

// bloques: [{ etiqueta, libres: [nombres], confirmar: [nombres] }]. `confirmar` = sin disponibilidad registrada (solo si incluirConfirmar).
export function mensajeDisponibilidad(bloques, { titulo = '', incluirConfirmar = false } = {}) {
  const lineas = [`Docentes libres${titulo ? ` para ${titulo}` : ''}:`]
  for (const b of bloques) {
    lineas.push('', `*${b.etiqueta}*`)
    const libres = b.libres ?? []
    const confirmar = incluirConfirmar ? (b.confirmar ?? []) : []
    if (libres.length === 0 && confirmar.length === 0) lineas.push('Sin docentes libres.')
    for (const n of libres) lineas.push(`• ${n}`)
    for (const n of confirmar) lineas.push(`• ${n} (por confirmar)`)
  }
  lineas.push('', 'Todavía no están reservados: avísame a quién reservo.')
  return lineas.join('\n')
}
