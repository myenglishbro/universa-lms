// Rango de fechas del buscador de docente libre: lista de días (AAAA-MM-DD) entre dos fechas, solo los días de la semana elegidos.
export const MAX_DIAS_RANGO = 62
export const DIAS_SEMANA = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 7, label: 'Sun' },
]

const esFecha = (f) => /^\d{4}-\d{2}-\d{2}$/.test(f ?? '') && !Number.isNaN(Date.parse(`${f}T00:00:00Z`))

// Día de la semana ISO (lunes = 1 … domingo = 7) de una fecha AAAA-MM-DD, sin depender de la zona horaria.
export const diaIsoDe = (fecha) => new Date(`${fecha}T00:00:00Z`).getUTCDay() || 7

// Todas las fechas de `desde` a `hasta` (inclusive) cuyo día de la semana está en `dias`. Vacío si el rango no es válido.
// Se corta en MAX_DIAS_RANGO + 1 días para que quien llama detecte un rango demasiado largo sin recorrer años.
export function fechasRango(desde, hasta, dias = [1, 2, 3, 4, 5, 6, 7]) {
  if (!esFecha(desde) || !esFecha(hasta) || hasta < desde) return []
  const out = []
  const d = new Date(`${desde}T00:00:00Z`)
  const fin = new Date(`${hasta}T00:00:00Z`)
  let recorridos = 0
  while (d <= fin && recorridos <= MAX_DIAS_RANGO) {
    const iso = d.toISOString().slice(0, 10)
    if (dias.includes(diaIsoDe(iso))) out.push(iso)
    d.setUTCDate(d.getUTCDate() + 1)
    recorridos += 1
  }
  return out
}

// Días de la semana distintos (ordenados) que aparecen en una lista de fechas.
export const diasDeLasFechas = (fechas) => [...new Set(fechas.map(diaIsoDe))].sort((a, b) => a - b)
