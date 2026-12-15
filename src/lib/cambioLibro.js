import { nivelDeCiclo } from './curriculo.js'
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
// 'inicia' (salón planificado: necesita el libro del nivel en el que arranca, sea cual sea su primer ciclo).
// Cada grupo: { clave, libro, nivel, desde, estudiantes: [{ nombre, motivo, salonId, codigo, salon, fecha, dias }] }.
const diasHasta = (iso) => (iso ? Math.round((new Date(`${iso}T00:00:00`) - new Date(`${hoyLima()}T00:00:00`)) / 86400000) : null)
const dentro = (d, plazo) => plazo == null || (d !== null && d <= plazo)

export function pedidoLibros(filas, alumnos, dias = null) {
  const grupos = new Map()
  const meter = (info, salon, motivo, fecha, d) => {
    const g = grupos.get(info.nivelId) ?? { clave: info.nivelId, libro: info.libro, nivel: info.nivel, desde: info.desde ?? null, estudiantes: [] }
    if (motivo === 'sube') g.desde = info.desde
    for (const nombre of alumnos?.[salon.id] ?? []) g.estudiantes.push({ nombre, motivo, salonId: salon.id, codigo: salon.codigo, salon: salon.nombre, fecha, fin: fecha, dias: d })
    grupos.set(info.nivelId, g)
  }
  for (const { salon, a } of filas) {
    if (salon.estado === 'en_curso' && esCicloPar(salon.cicloHasta)) {
      const sig = libroSiguiente(salon.cicloHasta)
      if (sig && dentro(a.dias, dias)) meter(sig, salon, 'sube', a.fin ?? null, a.dias)
    } else if (salon.estado === 'pendiente' && salon.cicloDesde !== '' && salon.cicloDesde != null) {
      const n = nivelDeCiclo(salon.cicloDesde)
      const d = diasHasta(salon.fechaInicio)
      if (n && dentro(d, dias)) meter({ nivelId: n.id, nivel: n.nombre, libro: n.libro }, salon, 'inicia', salon.fechaInicio ?? null, d)
    }
  }
  const orden = (x) => x.fecha ?? '9999'
  return [...grupos.values()]
    .filter((g) => g.estudiantes.length > 0)
    .map((g) => ({ ...g, estudiantes: g.estudiantes.sort((x, y) => orden(x).localeCompare(orden(y)) || x.nombre.localeCompare(y.nombre)) }))
    .sort((x, y) => orden(x.estudiantes[0]).localeCompare(orden(y.estudiantes[0])) || x.nivel.localeCompare(y.nivel))
}

// Salones planificados que ya tienen nivel y ciclo pero aún no tienen estudiantes: su libro se pedirá cuando se matriculen.
export const salonesSinAlumnos = (filas, alumnos) =>
  filas.filter(({ salon }) => salon.estado === 'pendiente' && salon.cicloDesde !== '' && salon.cicloDesde != null && !(alumnos?.[salon.id]?.length)).map(({ salon }) => salon)

const fechaCorta = (iso) => (iso ? iso.split('-').reverse().join('/') : 'sin fecha')

// Texto del correo de solicitud (asunto + cuerpo en texto plano).
export function correoPedido(grupos, { plazo = null, firma = '' } = {}) {
  const total = grupos.reduce((n, g) => n + g.estudiantes.length, 0)
  const asunto = `Solicitud de libros — ${total} ${total === 1 ? 'estudiante' : 'estudiantes'}`
  const cuando = plazo ? ` que terminan su ciclo o inician clases en los próximos ${plazo} días` : ' que terminan su ciclo o inician clases'
  const bloques = grupos.map((g) => {
    const titulo = g.libro ?? `(libro de ${g.nivel} por definir)`
    const lineas = g.estudiantes.map((e) => `  • ${e.nombre} — salón ${e.codigo}, ${e.motivo === 'inicia' ? 'inicia' : 'termina'} ${fechaCorta(e.fecha)}`)
    return [`${titulo}  (${g.nivel}) — ${g.estudiantes.length} ${g.estudiantes.length === 1 ? 'ejemplar' : 'ejemplares'}`, ...lineas].join('\n')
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
