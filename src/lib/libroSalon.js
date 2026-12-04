// Libro que usa un salón hoy: sale del ciclo del módulo actual (o del primer ciclo del salón) y del mapa del currículo.
import { contextoModulo } from './asistenteAsignar.js'
import { nivelDeCiclo } from './curriculo.js'

export function libroDe(destinos = [], nivelOrden, cicloDesde) {
  const actual = destinos.find((d) => d.actual) ?? null
  const ciclo = (actual ? contextoModulo(actual, nivelOrden).ciclo : null) ?? cicloDesde ?? null
  const nivel = nivelDeCiclo(ciclo)
  if (!nivel?.libro) return null
  const unidades = actual ? actual.unidades.join(' · ').replace(/ · Unit /g, ', ') : ''
  return { titulo: nivel.libro, nivel: nivel.nombre, unidades }
}
