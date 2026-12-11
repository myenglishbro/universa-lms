import { useCallback, useMemo } from 'react'
import useCarga from './useCarga'
import { courseAdvanceDeSalon } from '../lib/courseAdvance'
import { parametrosCourseAdvance } from '../services/courseAdvance'

// Course Advance del aula (o null si no aplica o no se pudo leer). Nunca rompe la pantalla que lo usa.
export default function useCourseAdvance(salonId) {
  const cargar = useCallback(() => parametrosCourseAdvance(salonId).catch(() => null), [salonId])
  const { datos } = useCarga(cargar, null)
  return useMemo(() => (datos ? courseAdvanceDeSalon(datos) : null), [datos])
}
