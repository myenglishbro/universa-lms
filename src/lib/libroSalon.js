// Libro que usa un salón hoy: el del nivel del salón. Si el salón no tiene nivel, el del ciclo del módulo actual (o su primer ciclo).
// El nivel manda porque un módulo puede haber quedado con un ciclo que no es el del salón (p. ej. ciclo 7 en un salón C5).
import { contextoModulo } from './asistenteAsignar.js'
import { nivelDeCiclo, PROGRAMA } from './curriculo.js'

export function libroDe(destinos = [], nivelOrden, cicloDesde) {
  const actual = destinos.find((d) => d.actual) ?? null
  const ciclo = (actual ? contextoModulo(actual, nivelOrden).ciclo : null) ?? cicloDesde ?? null
  const nivel = PROGRAMA[nivelOrden - 1] ?? nivelDeCiclo(ciclo)
  if (!nivel?.libro) return null
  const unidades = actual ? actual.unidades.join(' · ').replace(/ · Unit /g, ', ') : ''
  return { titulo: nivel.libro, nivel: nivel.nombre, unidades }
}
