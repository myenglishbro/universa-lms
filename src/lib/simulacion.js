// Simulador de notas («what if»): recalcula subtotales y nota del nivel con notas hipotéticas, sin guardar nada.
// Espeja el cálculo de SQL (eval_calc_modulo / eval_resumen_alumno / eval_calc_nivel): un componente cuenta con su peso completo
// y la nota del módulo es puntos ÷ peso evaluado × 100. El valor oficial siempre lo da el servidor; esto es solo una vista previa.
import { clasificarNota } from './evaluaciones.js'

const r2 = (n) => Math.round(n * 100) / 100
export const claveSim = (alumnoId, evId) => `${alumnoId}|${evId}`

const hayEscrita = (v) => v != null && v !== '' && Number.isFinite(Number(v))
const publicadaEnCero = (celda) => celda?.estado === 'publicada' && Number(celda.puntaje) === 0

// ¿Se puede escribir una nota de prueba aquí? Sí en lo vacío y en lo que quedó en 0 (aunque esté publicado).
// No en lo publicado con nota (es oficial) ni donde el estudiante no tiene clases.
export const editableSim = (celda) => (celda?.estado === 'publicada' ? publicadaEnCero(celda) : celda?.estado !== 'sin_clases')

// Nota (0–100) que cuenta la celda en la simulación: lo escrito a mano manda; si no, la publicada; si no, el borrador guardado.
export function notaSim(celda, escrita) {
  if (editableSim(celda) && hayEscrita(escrita)) return Math.min(100, Math.max(0, Number(escrita)))
  if (celda?.estado === 'publicada') return celda.puntaje != null ? Number(celda.puntaje) : null
  if ((celda?.estado === 'borrador' || celda?.estado === 'listo') && celda.puntaje != null) return Number(celda.puntaje)
  return null
}

// De dónde sale la nota de una celda en la simulación: 'real' | 'escrita' | 'borrador' | null.
export function origenSim(celda, escrita) {
  if (editableSim(celda) && hayEscrita(escrita)) return 'escrita'
  if (celda?.estado === 'publicada') return celda.puntaje != null ? 'real' : null
  if ((celda?.estado === 'borrador' || celda?.estado === 'listo') && celda.puntaje != null) return 'borrador'
  return null
}

const subtotal = (items) => {
  const ev = items.reduce((s, m) => s + m.peso_evaluado, 0)
  const p = items.reduce((s, m) => s + m.puntos_exactos, 0)
  return { ev, p }
}

// Resultado simulado de un estudiante. `escritas` = { [evId]: nota }. Devuelve la misma forma que `resumen` y `nivel` del servidor.
export function simularAlumno(datos, alumno, escritas = {}) {
  const modulos = []
  for (const m of datos.modulos) {
    const real = alumno.resumen.modulos.find((x) => x.modulo_id === m.id)
    // Sin plantilla o con remedial aplicado, rige lo del servidor: no hay nada que simular.
    if (!real || real.sin_plantilla || real.remedial) {
      modulos.push({ ...(real ?? { modulo_id: m.id, sin_plantilla: true }), ciclo: m.ciclo, puntos_exactos: Number(real?.puntos_exactos ?? real?.puntos ?? 0), aporte: 1 })
      continue
    }
    let puntos = 0
    let evaluado = 0
    for (const ev of m.evaluaciones) {
      const n = notaSim(alumno.celdas[ev.id], escritas[ev.id])
      if (n == null) continue
      puntos += (Number(ev.peso) * n) / 100
      evaluado += Number(ev.peso)
    }
    const total = Number(real.peso_total) || m.evaluaciones.reduce((s, ev) => s + Number(ev.peso), 0)
    modulos.push({
      modulo_id: m.id, ciclo: m.ciclo, sin_plantilla: false, remedial: false,
      puntos: r2(puntos), puntos_exactos: puntos, peso_total: total, peso_evaluado: evaluado,
      nota: evaluado > 0 ? r2((puntos / evaluado) * 100) : null, nota_exacta: evaluado > 0 ? (puntos / evaluado) * 100 : null,
      parcial: evaluado < total, aporte: 1,
    })
  }
  const conPlantilla = modulos.filter((m) => !m.sin_plantilla)
  const agregado = (items, extra = {}) => {
    const { ev, p } = subtotal(items)
    return { puntos: ev > 0 ? r2((p / ev) * 100) : 0, escala: 100, escala_evaluada: ev > 0 ? 100 : 0, parcial: items.some((m) => m.parcial !== false), remedial: items.some((m) => m.remedial), ...extra }
  }
  const ciclos = [...new Set(modulos.map((m) => m.ciclo ?? null))]
    .sort((a, b) => (a ?? 1e9) - (b ?? 1e9))
    .map((c) => agregado(modulos.filter((m) => (m.ciclo ?? null) === c && !m.sin_plantilla), { ciclo: c }))
  const acumulado = agregado(conPlantilla)

  // Nota del nivel: la regla que confirmó Coordinación; si aún no hay regla, se usa la suma de puntos para poder probar.
  const metodo = datos.consolidacion?.metodo
  const { ev, p } = subtotal(conPlantilla)
  let exacta = null
  if (metodo === 'promedio_modulos') {
    const con = conPlantilla.filter((m) => m.peso_evaluado > 0)
    exacta = con.length ? con.reduce((s, m) => s + (m.nota_exacta ?? Number(m.nota)), 0) / con.length : null
  } else exacta = ev > 0 ? (p / ev) * 100 : null
  const cl = clasificarNota(exacta)
  const nivel = { nota: exacta == null ? null : r2(exacta), nota_exacta: exacta, parcial: conPlantilla.some((m) => m.parcial !== false) || conPlantilla.length === 0, resultado: cl?.resultado ?? null, oficial: cl?.oficial ?? null, etiqueta: cl?.etiqueta ?? null, regla_pendiente: !(metodo === 'suma_puntos' || metodo === 'promedio_modulos') }
  return { modulos, ciclos, acumulado, nivel }
}

// Nota que le falta sacar en lo que no tiene nota para llegar a `meta` (70) en el nivel completo, repartida por igual por peso.
// null si ya no hace falta nada o no hay nada pendiente; > 100 significa que ya no alcanza.
export function notaNecesaria(datos, alumno, escritas = {}, meta = 70) {
  let pesoTotal = 0
  let puntos = 0
  let pesoPend = 0
  for (const m of datos.modulos) {
    const real = alumno.resumen.modulos.find((x) => x.modulo_id === m.id)
    if (!real || real.sin_plantilla || real.remedial) continue
    for (const ev of m.evaluaciones) {
      const celda = alumno.celdas[ev.id]
      if (celda?.estado === 'sin_clases') continue
      const peso = Number(ev.peso)
      pesoTotal += peso
      const n = notaSim(celda, escritas[ev.id])
      if (n == null) pesoPend += peso
      else puntos += (peso * n) / 100
    }
  }
  if (pesoPend === 0 || pesoTotal === 0) return null
  const falta = (meta / 100) * pesoTotal - puntos
  if (falta <= 0) return 0
  return r2((falta / pesoPend) * 100)
}
