import { useCallback, useEffect, useMemo } from 'react'
import useCarga from './useCarga'
import { courseAdvanceDeSalon } from '../lib/courseAdvance'
import { aplicarCambios } from '../lib/courseAdvanceCambios'
import { CAMBIO_COURSE_ADVANCE, cambiosCourseAdvance, parametrosCourseAdvance } from '../services/courseAdvance'

// Course Advance del aula, con los cambios de administración (o null si no aplica o no se pudo leer). Nunca rompe la pantalla que lo usa.
export default function useCourseAdvance(salonId) {
  const cargar = useCallback(
    () => Promise.all([parametrosCourseAdvance(salonId), cambiosCourseAdvance(salonId)]).then(([p, cambios]) => ({ p, cambios })).catch(() => null),
    [salonId],
  )
  const { datos, recargar } = useCarga(cargar, null)
  // Al guardar un cambio, todas las pantallas que muestran el temario se vuelven a cargar.
  useEffect(() => {
    window.addEventListener(CAMBIO_COURSE_ADVANCE, recargar)
    return () => window.removeEventListener(CAMBIO_COURSE_ADVANCE, recargar)
  }, [recargar])
  return useMemo(() => (datos?.p ? aplicarCambios(courseAdvanceDeSalon(datos.p), datos.cambios) : null), [datos])
}
