import { useCallback, useMemo } from 'react'
import CalendarioClases from './CalendarioClases'
import useCarga from '../../hooks/useCarga'
import useCourseAdvance from '../../hooks/useCourseAdvance'
import { contenidoPorSesion } from '../../lib/courseAdvance'
import { sesionesCourseAdvance } from '../../services/courseAdvance'

// Calendario del curso del estudiante: todas sus clases y, en cada una, qué toca según el Course Advance.
// Si no se pueden leer las clases completas, quedan las próximas que ya se tenían (sin temario).
export default function CalendarioCurso({ curso, proximas }) {
  const cargar = useCallback(() => sesionesCourseAdvance(curso.salon_id).catch(() => []), [curso.salon_id])
  const { datos: sesiones } = useCarga(cargar, [])
  const courseAdvance = useCourseAdvance(curso.salon_id)
  const contenido = useMemo(
    () => contenidoPorSesion(courseAdvance, sesiones.map((s) => ({ id: s.id, fecha: s.fecha, hora: s.hora_inicio, tipo: s.tipo, cancelada: false }))),
    [courseAdvance, sesiones],
  )
  const clases = sesiones.length
    ? sesiones.map((s) => {
        const numero = contenido.get(s.id)?.numero
        return { id: s.id, origen: 'grupal', fecha: s.fecha, hora_inicio: s.hora_inicio, hora_fin: s.hora_fin, titulo: numero ? `Class ${numero}` : s.tipo === 'extra' ? 'Extra class' : curso.nombre, docente: curso.docente }
      })
    : proximas
  return <CalendarioClases clases={clases} titulo="Calendar of this course" contenido={contenido} />
}
