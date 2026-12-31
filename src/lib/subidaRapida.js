// Reglas del botón «Upload recording» de las clases sin grabación.
// Clases ya dictadas y sin grabación, de la más reciente a la más antigua. `grabadas`: ids de sesión que ya la tienen.
export function clasesSinGrabacion(clases = [], grabadas, hoy) {
  if (!grabadas) return []
  return clases
    .filter((c) => (c.fecha < hoy || (c.fecha === hoy && c.estado_registro === 'registrada')) && !grabadas.has(c.sesion_id))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.hora_inicio.localeCompare(a.hora_inicio))
}

export const fechaCorta = (fecha) => new Date(`${fecha}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
export const tituloDeClase = (c) => `Class ${c.numero} · ${fechaCorta(c.fecha)}`

// Dónde guardar: la sección visible con la grabación de clase más reciente; si no hay ninguna, la última sección visible.
export function seccionSugerida(secciones = []) {
  const visibles = secciones.filter((s) => !s.oculta)
  let mejor = null
  let fecha = ''
  for (const s of visibles)
    for (const l of s.lecciones)
      if (l.tipo === 'grabacion' && (l.sesionFecha ?? '') >= fecha) {
        mejor = s
        fecha = l.sesionFecha ?? ''
      }
  return (mejor ?? visibles.at(-1))?.id ?? ''
}
