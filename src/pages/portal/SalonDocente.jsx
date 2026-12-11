import { useCallback, useState } from 'react'
import GestionContenido from '../../components/portal/GestionContenido'
import EnlaceRecursos from '../../components/portal/EnlaceRecursos'
import BotonCourseAdvance from '../../components/courseAdvance/BotonCourseAdvance'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Icon from '../../components/ui/Icon'
import Tabs from '../../components/ui/Tabs'
import { Cabecera, Indicador } from '../../components/salones/Cabecera'
import EvaluacionesPanel from '../../components/evaluaciones/EvaluacionesPanel'
import EjerciciosSalon from '../../components/ejercicios/EjerciciosSalon'
import EstudiantesSalon from '../../components/seguimiento/EstudiantesSalon'
import SeguimientoSalon from '../../components/seguimiento/SeguimientoSalon'
import useCarga from '../../hooks/useCarga'
import { porcentajeAvance } from '../../lib/asistencia'
import { minutosTexto } from '../../lib/paquetes'
import { horariosTexto } from '../../lib/recursos'
import { formatFecha } from '../../lib/salones'
import * as asistenciaReal from '../../services/asistencia'
import * as evaluacionesReal from '../../services/evaluaciones'
import * as ejerciciosReal from '../../services/ejercicios'
import Libro from '../../components/salones/Libro'
import { libroDe } from '../../lib/libroSalon'
import * as servicioReal from '../../services/portal'

const hora = (h) => (h ?? '').slice(0, 5)

// Salón del docente: cabecera corta, aviso de lo que toca hacer y pestañas (clases, evaluaciones, ejercicios, recursos, estudiantes).
export default function SalonDocente({ salon, onVolver, servicio = servicioReal, asistencia = asistenciaReal, evaluaciones = evaluacionesReal, ejercicios = ejerciciosReal }) {
  const [pestana, setPestana] = useState('clases')
  const [hoy] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' }))
  const cargarEstudiantes = useCallback(() => servicio.estudiantesDelSalon(salon.salon_id), [servicio, salon.salon_id])
  const estudiantes = useCarga(cargarEstudiantes, [])
  // Avance y próxima clase de la cabecera: extras; si no se pueden consultar, la cabecera sigue mostrando lo básico.
  const cargarProgreso = useCallback(() => asistencia.progresoDelSalon(salon.salon_id).catch(() => null), [asistencia, salon.salon_id])
  const cargarClases = useCallback(() => asistencia.clasesDelSalon(salon.salon_id).catch(() => null), [asistencia, salon.salon_id])
  const progreso = useCarga(cargarProgreso, null)
  const cargarOpciones = useCallback(() => ejercicios.opcionesFormative(salon.salon_id).catch(() => null), [ejercicios, salon.salon_id])
  const opciones = useCarga(cargarOpciones, null)
  const libro = libroDe(opciones.datos?.destinos, opciones.datos?.nivel_orden)
  const clases = useCarga(cargarClases, null)

  const p = progreso.datos
  const horas = p?.horas ?? null
  const pct = horas ? porcentajeAvance(horas.consumidas, horas.contratadas) : p ? porcentajeAvance(p.realizadas, p.total) : null
  const porRegistrar = p?.por_registrar ?? 0
  const proxima = (clases.datos ?? []).filter((c) => c.estado_registro === 'proxima').sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora_inicio.localeCompare(b.hora_inicio))[0]
  const cuando = proxima ? `${proxima.fecha === hoy ? 'Today' : formatFecha(proxima.fecha)} · ${hora(proxima.hora_inicio)}` : '—'
  const irA = (id) => {
    setPestana(id)
    window.scrollTo?.({ top: 0, behavior: 'smooth' })
  }
  const actualizar = () => Promise.all([progreso.recargar(), clases.recargar()])

  // Mismos nombres que ve administración.
  const tabs = [
    { id: 'clases', label: 'Classes', icon: 'calendar', conteo: porRegistrar || null, alerta: true },
    { id: 'evaluaciones', label: 'Grades', icon: 'chart' },
    { id: 'ejercicios', label: 'Activities', icon: 'pen' },
    { id: 'recursos', label: 'Resources', icon: 'book' },
    { id: 'estudiantes', label: 'Students', icon: 'users', conteo: salon.estudiantes },
  ]

  return (
    <>
      <button onClick={onVolver} className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
        <Icon name="back" className="h-4 w-4" /> My classrooms
      </button>

      <Cabecera titulo={salon.nombre} subtitulo={`${salon.nivel || 'No level'} · ${horariosTexto(salon.horarios)}`} />

      <Libro libro={libro} className="vidrio mb-3 rounded-2xl px-5 py-3" />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador icono="calendar" titulo="Next class" valor={<span className="text-lg">{cuando}</span>} onClick={() => irA('clases')} />
        <Indicador icono={porRegistrar > 0 ? 'alert' : 'check'} tono={porRegistrar > 0 ? 'peach' : 'verde'} titulo="To record" valor={p ? porRegistrar : '—'} detalle={porRegistrar > 0 ? 'Tap to record attendance' : 'All up to date'} onClick={() => irA('clases')} />
        <Indicador icono="clock" titulo="Progress" valor={<span className="text-lg">{!p ? '—' : horas ? `${minutosTexto(horas.consumidas)} of ${minutosTexto(horas.contratadas)}` : `${p.realizadas} of ${p.total} classes`}</span>} pct={pct} />
        <Indicador icono="users" titulo="Students" valor={`${salon.estudiantes} of ${salon.capacidad}`} onClick={() => irA('estudiantes')} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3 empty:hidden">
        <EnlaceRecursos salonId={salon.salon_id} tarjeta />
        <BotonCourseAdvance salonId={salon.salon_id} />
      </div>

      {porRegistrar > 0 && pestana !== 'clases' && (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-peach-50 px-4 py-3 text-sm text-peach-800">
          <span>
            <strong>{porRegistrar}</strong> {porRegistrar === 1 ? 'class has' : 'classes have'} no attendance recorded yet.
          </span>
          <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={() => irA('clases')}>
            Record now
          </Button>
        </div>
      )}

      <Tabs tabs={tabs} activa={pestana} onCambiar={setPestana} etiqueta="Classroom sections" />

      <div role="tabpanel" id={`panel-${pestana}`} aria-labelledby={`tab-${pestana}`} className="pt-5">
        {pestana === 'clases' ? (
          <SeguimientoSalon salonId={salon.salon_id} servicio={asistencia} portal={servicio} puedeMarcar compacto onCambio={actualizar} />
        ) : pestana === 'ejercicios' ? (
          <EjerciciosSalon salonId={salon.salon_id} />
        ) : pestana === 'evaluaciones' ? (
          <EvaluacionesPanel salonId={salon.salon_id} servicio={evaluaciones} />
        ) : pestana === 'estudiantes' ? (
          estudiantes.error ? (
            <Card>
              <p className="px-4 py-6 text-sm text-red-600">Could not load the list: {estudiantes.error}</p>
            </Card>
          ) : estudiantes.cargando ? (
            <Card>
              <p className="px-4 py-6 text-center text-sm text-slate-500">Loading…</p>
            </Card>
          ) : (
            <EstudiantesSalon salonId={salon.salon_id} estudiantes={estudiantes.datos} asistencia={asistencia} evaluaciones={evaluaciones} />
          )
        ) : (
          <GestionContenido salonId={salon.salon_id} servicio={servicio} />
        )}
      </div>
    </>
  )
}
