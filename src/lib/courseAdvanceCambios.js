// Aplica sobre el Course Advance generado los cambios hechos por administración. Manda el del salón sobre el del temario base.

// Identifica una clase por su contenido original: así un cambio del temario base llega a todos los salones que la tienen igual.
export const firmaDe = (clase) => [clase.titulo, ...clase.lines.map((l) => l.t)].join('|')

// Identifica el temario generado completo (nivel, duración, ciclo, tipo de alumno): una distribución guardada solo vale para él.
export function firmaCurso(ca) {
  let h = 2166136261
  for (const ch of ca.clases.map(firmaDe).join('\n')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return `${ca.clases.length}-${(h >>> 0).toString(36)}`
}

// Cada clase con el bloque (unidad, evaluación…) al que pertenece: es lo que viaja al reordenar.
export function contenidoDeClases(clases) {
  let bloque = null
  return clases.map((c) => {
    if (c.section) bloque = c.section
    return { titulo: c.titulo, kind: c.kind, lines: c.lines, seccion: bloque, ...(c.completo ? { completo: true, note: c.note ?? '', week: c.week, month: c.month } : {}) }
  })
}

// Un temario completo importado (por ejemplo, desde un PDF) trae su propia cantidad de clases y sus avisos.
// De cada puesto generado solo se toman el mes, la semana y la duración.
function reemplazar(ca, orden) {
  const puestos = []
  let mes = null
  for (const f of ca.filas) {
    if (f.tipo === 'mes') mes = f
    else if (f.tipo === 'clase') puestos.push({ fila: f, mes })
  }
  const porSemana = puestos.filter((p) => p.fila.semana === puestos[0].fila.semana).length || 1
  const filas = []
  let anterior = null
  let mesAnterior = null
  const clases = orden.map((item, i) => {
    const { seccion, ...contenido } = item
    const puesto = puestos[i] ?? puestos.at(-1)
    const empieza = seccion && seccion.title !== anterior
    anterior = seccion?.title ?? anterior
    const clase = { ...ca.clases[Math.min(i, ca.clases.length - 1)], ...contenido, section: empieza ? seccion : null, noteSub: '' }
    // La semana y el mes del archivo mandan; si no vienen, los del puesto.
    const nombreMes = clase.month ? `MONTH ${String(clase.month).padStart(2, '0')}` : puesto.mes?.text
    if (nombreMes && nombreMes !== mesAnterior) filas.push({ tipo: 'mes', text: (mesAnterior = nombreMes) })
    const semana = clase.week || (puestos[i] ? puesto.fila.semana : Math.ceil((i + 1) / porSemana))
    if (clase.section) filas.push({ tipo: 'seccion', ...clase.section })
    filas.push({ ...puesto.fila, numero: i + 1, semana, kind: clase.kind, lines: clase.lines })
    if (clase.note) filas.push({ tipo: 'nota', text: clase.note, sub: '' })
    return clase
  })
  const horas = Math.round((Number(ca.horas) * clases.length * 10) / ca.clases.length) / 10
  const semanas = Math.max(...filas.filter((f) => f.tipo === 'clase').map((f) => f.semana))
  return { ...ca, clases, filas, horas, semanas }
}

// Pone las clases en el orden guardado. La fecha, la semana, la duración y los avisos son del puesto, no del contenido.
function redistribuir(ca, orden) {
  let anterior = null
  const clases = ca.clases.map((puesto, i) => {
    const { seccion, ...contenido } = orden[i]
    const empieza = seccion && seccion.title !== anterior
    anterior = seccion?.title ?? anterior
    return { ...puesto, ...contenido, section: empieza ? seccion : null }
  })
  const filas = []
  for (const f of ca.filas) {
    if (f.tipo === 'seccion') continue
    if (f.tipo !== 'clase') {
      filas.push(f)
      continue
    }
    const c = clases[f.numero - 1]
    if (c.section) filas.push({ tipo: 'seccion', ...c.section })
    filas.push({ ...f, kind: c.kind, lines: c.lines })
  }
  return { ...ca, clases, filas }
}

export function aplicarCambios(generado, cambios) {
  if (!generado) return generado
  const firmaGenerado = firmaCurso(generado)
  const ordenes = (cambios ?? []).filter((c) => c.orden && c.firma_curso === firmaGenerado && (c.orden[0]?.completo || c.orden.length === generado.clases.length))
  const orden = ordenes.find((o) => o.de_salon) ?? ordenes[0]
  const ca = !orden ? generado : orden.orden[0].completo ? reemplazar(generado, orden.orden) : redistribuir(generado, orden.orden)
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
  return { ...ca, clases, filas, totalGenerado: generado.clases.length, firmaCurso: firmaGenerado, ordenado: orden ? (orden.de_salon ? 'salon' : 'base') : null }
}
