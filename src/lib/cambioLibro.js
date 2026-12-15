import { nivelDeCiclo } from './curriculo.js'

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

// Estudiantes por libro a pedir. `alumnos`: { [salonId]: [nombre] }. `dias`: solo los salones que terminan dentro de ese plazo (null = todos).
// Cada grupo: { clave, libro, nivel, desde, estudiantes: [{ nombre, salonId, codigo, salon, fin, dias }] }; los salones sin fecha de fin entran solo con «todos».
export function pedidoLibros(filas, alumnos, dias = null) {
  const grupos = new Map()
  for (const { salon, a } of filas) {
    if (salon.estado !== 'en_curso' || !esCicloPar(salon.cicloHasta)) continue
    if (dias != null && (a.dias === null || a.dias > dias)) continue
    const sig = libroSiguiente(salon.cicloHasta)
    if (!sig) continue
    const g = grupos.get(sig.nivelId) ?? { clave: sig.nivelId, libro: sig.libro, nivel: sig.nivel, desde: sig.desde, estudiantes: [] }
    for (const nombre of alumnos?.[salon.id] ?? []) g.estudiantes.push({ nombre, salonId: salon.id, codigo: salon.codigo, salon: salon.nombre, fin: a.fin ?? null, dias: a.dias })
    grupos.set(sig.nivelId, g)
  }
  const orden = (x) => x.fin ?? '9999'
  return [...grupos.values()]
    .filter((g) => g.estudiantes.length > 0)
    .map((g) => ({ ...g, estudiantes: g.estudiantes.sort((x, y) => orden(x).localeCompare(orden(y)) || x.nombre.localeCompare(y.nombre)) }))
    .sort((x, y) => (x.estudiantes[0].fin ?? '9999').localeCompare(y.estudiantes[0].fin ?? '9999') || x.nivel.localeCompare(y.nivel))
}

const fechaCorta = (iso) => (iso ? iso.split('-').reverse().join('/') : 'sin fecha')

// Texto del correo de solicitud (asunto + cuerpo en texto plano).
export function correoPedido(grupos, { plazo = null, firma = '' } = {}) {
  const total = grupos.reduce((n, g) => n + g.estudiantes.length, 0)
  const asunto = `Solicitud de libros — ${total} ${total === 1 ? 'estudiante' : 'estudiantes'}`
  const cuando = plazo ? ` que terminan su ciclo en los próximos ${plazo} días` : ' que terminan su ciclo actual'
  const bloques = grupos.map((g) => {
    const titulo = g.libro ?? `(libro de ${g.nivel} por definir)`
    const lineas = g.estudiantes.map((e) => `  • ${e.nombre} — salón ${e.codigo}, termina ${fechaCorta(e.fin)}`)
    return [`${titulo}  (${g.nivel}) — ${g.estudiantes.length} ${g.estudiantes.length === 1 ? 'ejemplar' : 'ejemplares'}`, ...lineas].join('\n')
  })
  const resumen = grupos.map((g) => `  - ${g.libro ?? g.nivel}: ${g.estudiantes.length}`).join('\n')
  const cuerpo = [
    'Hola,',
    '',
    `Te escribo para solicitar los libros de los estudiantes${cuando}, quienes pasan al siguiente nivel.`,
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
