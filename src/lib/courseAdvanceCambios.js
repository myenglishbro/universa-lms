// Aplica sobre el Course Advance generado los cambios hechos por administración. Manda el del salón sobre el del temario base.

// Identifica una clase por su contenido original: así un cambio del temario base llega a todos los salones que la tienen igual.
export const firmaDe = (clase) => [clase.titulo, ...clase.lines.map((l) => l.t)].join('|')

export function aplicarCambios(ca, cambios) {
  if (!ca) return ca
  const delSalon = new Map((cambios ?? []).filter((c) => c.clase != null).map((c) => [c.clase, c.lineas]))
  const delNivel = new Map((cambios ?? []).filter((c) => c.firma != null).map((c) => [c.firma, c.lineas]))
  const clases = ca.clases.map((clase, i) => {
    const firma = firmaDe(clase)
    const salon = delSalon.get(i + 1)
    const base = delNivel.get(firma)
    const lineas = salon ?? base
    return { ...clase, firma, lines: lineas ?? clase.lines, editado: salon ? 'salon' : base ? 'base' : null, hayBase: Boolean(base) }
  })
  const filas = ca.filas.map((f) => (f.tipo === 'clase' ? { ...f, lines: clases[f.numero - 1].lines, editado: clases[f.numero - 1].editado } : f))
  return { ...ca, clases, filas }
}
