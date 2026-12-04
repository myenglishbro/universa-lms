// Qué ejercicios del banco le tocan a un salón, sin que el docente filtre: el módulo del salón da el ciclo y las unidades.
import { PROGRAMA, moduloDeUnidad, ubicar } from './curriculo.js'

export const numeroUnidad = (nombre) => Number(String(nombre).match(/\d+/)?.[0]) || null

// destino = un módulo de formative_opciones. Devuelve { ciclo, modulo } del currículo (null si no se puede saber).
export function contextoModulo(destino, nivelOrden) {
  const unidad = numeroUnidad(destino?.unidades?.[0])
  const modulo = unidad ? moduloDeUnidad(unidad) : (destino?.orden ?? null)
  const ciclo = destino?.ciclo ?? ubicar(PROGRAMA[nivelOrden - 1]?.id, unidad)?.ciclo ?? null
  return { ciclo, modulo }
}

const esExamen = (e) => e.datos?.modo === 'assessment'

// que: 'formative' | 'assessment' | 'practica'. En assessment no se pregunta la unidad.
export function ejerciciosPara(lista, { que, ciclo, modulo, unidad }) {
  if (ciclo === null || ciclo === undefined) return []
  const delCiclo = lista.filter((e) => e.ciclo !== null && e.ciclo !== undefined && Number(e.ciclo) === Number(ciclo))
  if (que === 'assessment') return delCiclo.filter((e) => esExamen(e) && Number(e.modulo) === Number(modulo))
  return delCiclo.filter((e) => !esExamen(e) && Number(e.unidad) === Number(unidad) && (que === 'practica' || e.uso !== 'assessment'))
}
