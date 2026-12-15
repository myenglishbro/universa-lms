import { PROGRAMA, nivelDeCiclo } from './curriculo.js'
import { hoyLima } from './salones.js'

// Cambio de libro: al terminar un ciclo PAR (2, 4, 6…) el estudiante pasa a un libro nuevo, y hay que pedirlo con tiempo.
// Cuenta, por ciclo par, los estudiantes activos de los salones en curso cuyo último ciclo es ese (el libro cambia cuando el salón termina).
// Cada estudiante cae en un solo tramo según los días que faltan para el fin de su salón. `estudiantes` null = no se pudo leer la matrícula.
export const esCicloPar = (c) => Number.isInteger(Number(c)) && c !== '' && c != null && Number(c) > 0 && Number(c) % 2 === 0

export function resumenCambioLibro(filas) {
  const por = new Map()
  for (const { salon, a } of filas) {
    if (salon.estado !== 'en_curso' || !esCicloPar(salon.cicloHasta)) continue
    const ciclo = Number(salon.cicloHasta)
    const r = por.get(ciclo) ?? { ciclo, salones: 0, estudiantes: 0, ya: 0, d30: 0, d60: 0, mas: 0, sinFecha: 0, sinDatoEstudiantes: false }
    const n = salon.estudiantes
    if (n == null) r.sinDatoEstudiantes = true
    const k = n ?? 0
    r.salones++
    r.estudiantes += k
    if (a.dias === null) r.sinFecha += k
    else if (a.dias < 0) r.ya += k
    else if (a.dias <= 30) r.d30 += k
    else if (a.dias <= 60) r.d60 += k
    else r.mas += k
    por.set(ciclo, r)
  }
  const ciclos = [...por.values()].sort((x, y) => x.ciclo - y.ciclo)
  const suma = (k) => ciclos.reduce((s, c) => s + c[k], 0)
  return { ciclos, urgentes: suma('ya') + suma('d30'), proximos: suma('d60'), total: suma('estudiantes'), salones: suma('salones') }
}

// Salones que alimentan un ciclo par (para el detalle al tocar el aviso), del que termina primero al último.
export const salonesDeCicloPar = (filas, ciclo) =>
  filas
    .filter(({ salon }) => salon.estado === 'en_curso' && Number(salon.cicloHasta) === Number(ciclo))
    .sort((x, y) => (x.a.fin ?? '9999').localeCompare(y.a.fin ?? '9999') || x.salon.codigo.localeCompare(y.salon.codigo))

// ---- Pedido de libros: qué libro necesita cada estudiante y cuándo ----
// Al terminar un ciclo par el estudiante sube de nivel, así que el libro que hay que pedir es el del nivel SIGUIENTE.
export function libroSiguiente(cicloHasta) {
  const actual = nivelDeCiclo(cicloHasta)
  const siguiente = nivelDeCiclo(Number(cicloHasta) + 1)
  if (!actual || !siguiente || siguiente === actual) return null
  return { nivelId: siguiente.id, nivel: siguiente.nombre, libro: siguiente.libro, desde: actual.nombre }
}

// Estudiantes por libro a pedir. `alumnos`: { [salonId]: [nombre] }. `dias`: solo lo que ocurre dentro de ese plazo (null = todo).
// Hay dos motivos: 'sube' (salón en curso que termina un ciclo par: pasa al libro del nivel siguiente) e
// 'inicia' (salón que arranca un nivel: necesita el libro de ese nivel). 'inicia' cubre los salones planificados y los que
// empezaron hace poco (DIAS_RECIEN). Un salón planificado sin estudiantes aparece igual en `porAbrir`, para ir pidiendo el libro.
// Cada grupo: { clave, libro, nivel, desde, estudiantes: [{ nombre, motivo, salonId, codigo, salon, fecha, dias }], porAbrir: [{ salonId, codigo, salon, fecha, dias, capacidad }] }.
const diasHasta = (iso) => (iso ? Math.round((new Date(`${iso}T00:00:00`) - new Date(`${hoyLima()}T00:00:00`)) / 86400000) : null)
// Sin fecha no se puede saber si cae dentro del plazo: se muestra siempre, con la etiqueta «No date».
const dentro = (d, plazo) => plazo == null || d === null || d <= plazo
export const DIAS_RECIEN = 21

const sinTildes = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const POR_NOMBRE = { funcional: 'functional', basico: 'basic', intermedio: 'intermediate', 'intermedio alto': 'upper', avanzado: 'advanced', proficiente: 'proficient', proficiency: 'proficient', master: 'master' }
// Nivel del salón para el libro: por su ciclo inicial y, si no lo tiene, por el nombre de su nivel.
function nivelDeSalon(salon) {
  if (salon.cicloDesde !== '' && salon.cicloDesde != null) return nivelDeCiclo(salon.cicloDesde)
  const n = sinTildes(salon.nivel)
  return PROGRAMA.find((x) => x.id === (POR_NOMBRE[n] ?? n) || sinTildes(x.nombre) === n) ?? null
}

export function pedidoLibros(filas, alumnos, dias = null) {
  const grupos = new Map()
  const grupo = (info) => {
    const g = grupos.get(info.nivelId) ?? { clave: info.nivelId, libro: info.libro, nivel: info.nivel, desde: info.desde ?? null, estudiantes: [], porAbrir: [] }
    grupos.set(info.nivelId, g)
    return g
  }
  const meter = (info, salon, motivo, fecha, d) => {
    const g = grupo(info)
    if (motivo === 'sube') g.desde = info.desde
    const nombres = alumnos?.[salon.id] ?? []
    for (const nombre of nombres) g.estudiantes.push({ nombre, motivo, salonId: salon.id, codigo: salon.codigo, salon: salon.nombre, fecha, fin: fecha, dias: d })
    if (nombres.length === 0 && salon.estado === 'pendiente') g.porAbrir.push({ salonId: salon.id, codigo: salon.codigo, salon: salon.nombre, fecha, dias: d, capacidad: salon.capacidad ?? null })
  }
  for (const { salon, a } of filas) {
    if (salon.estado === 'en_curso' && esCicloPar(salon.cicloHasta)) {
      const sig = libroSiguiente(salon.cicloHasta)
      if (sig && (dias == null || (a.dias !== null && a.dias <= dias))) meter(sig, salon, 'sube', a.fin ?? null, a.dias)
    }
    const d = diasHasta(salon.fechaInicio)
    const arranca = salon.estado === 'pendiente' || (salon.estado === 'en_curso' && d !== null && d >= -DIAS_RECIEN && d <= 0)
    if (arranca) {
      const n = nivelDeSalon(salon)
      if (n && dentro(d, dias)) meter({ nivelId: n.id, nivel: n.nombre, libro: n.libro }, salon, 'inicia', salon.fechaInicio ?? null, d)
    }
  }
  const orden = (x) => x.fecha ?? '9999'
  return [...grupos.values()]
    .filter((g) => g.estudiantes.length > 0 || g.porAbrir.length > 0)
    .map((g) => ({
      ...g,
      estudiantes: g.estudiantes.sort((x, y) => orden(x).localeCompare(orden(y)) || x.nombre.localeCompare(y.nombre)),
      porAbrir: g.porAbrir.sort((x, y) => orden(x).localeCompare(orden(y)) || x.codigo.localeCompare(y.codigo)),
    }))
    .sort((x, y) => orden(x.estudiantes[0] ?? x.porAbrir[0]).localeCompare(orden(y.estudiantes[0] ?? y.porAbrir[0])) || x.nivel.localeCompare(y.nivel))
}

const fechaCorta = (iso) => (iso ? iso.split('-').reverse().join('/') : 'sin fecha')

// Texto del correo de solicitud (asunto + cuerpo en texto plano).
export function correoPedido(grupos, { plazo = null, firma = '' } = {}) {
  const total = grupos.reduce((n, g) => n + g.estudiantes.length, 0)
  const asunto = `Solicitud de libros — ${total} ${total === 1 ? 'estudiante' : 'estudiantes'}`
  const cuando = plazo ? ` que terminan su ciclo o inician clases en los próximos ${plazo} días` : ' que terminan su ciclo o inician clases'
  const bloques = grupos.map((g) => {
    const titulo = g.libro ?? `(libro de ${g.nivel} por definir)`
    const lineas = g.estudiantes.map((e) => `  • ${e.nombre} — salón ${e.codigo}, ${e.motivo === 'inicia' ? 'inicia' : 'termina'} ${fechaCorta(e.fecha)}`)
    const abrir = (g.porAbrir ?? []).map((x) => `  • Salón ${x.codigo} por abrir (inicia ${fechaCorta(x.fecha)}), aún sin estudiantes matriculados${x.capacidad ? ` — capacidad ${x.capacidad}` : ''}`)
    return [`${titulo}  (${g.nivel}) — ${g.estudiantes.length} ${g.estudiantes.length === 1 ? 'ejemplar' : 'ejemplares'}`, ...lineas, ...abrir].join('\n')
  })
  const resumen = grupos.map((g) => `  - ${g.libro ?? g.nivel}: ${g.estudiantes.length}`).join('\n')
  const cuerpo = [
    'Hola,',
    '',
    `Te escribo para solicitar los libros de los estudiantes${cuando}, quienes pasan al siguiente nivel o inician en un salón nuevo.`,
    '',
    'RESUMEN',
    resumen,
    '',
    'DETALLE',
    bloques.join('\n\n'),
    '',
    'Quedo atento(a) a tu confirmación y a la fecha de entrega.',
    '',
    'Gracias.',
    firma ? `\n${firma}` : '',
  ].join('\n')
  return { asunto, cuerpo: cuerpo.trimEnd() }
}
