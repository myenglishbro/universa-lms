import { useCallback, useState } from 'react'
import GestionContenido from '../../components/portal/GestionContenido'
import EnlaceRecursos from '../../components/portal/EnlaceRecursos'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Icon from '../../components/ui/Icon'
import Tabs from '../../components/ui/Tabs'
import { Anillo } from '../../components/ui/Anillo'
import EvaluacionesPanel from '../../components/evaluaciones/EvaluacionesPanel'
import EjerciciosSalon from '../../components/ejercicios/EjerciciosSalon'
import EstudiantesSalon from '../../components/seguimiento/EstudiantesSalon'
import SeguimientoSalon from '../../components/seguimiento/SeguimientoSalon'
import useCarga from '../../hooks/useCarga'
import { porcentajeAvance } from '../../lib/asistencia'
import { minutosTexto } from '../../lib/paquetes'
import { horariosTexto, portadaDe } from '../../lib/recursos'
import { formatFecha } from '../../lib/salones'
import * as asistenciaReal from '../../services/asistencia'
import * as evaluacionesReal from '../../services/evaluaciones'
import * as servicioReal from '../../services/portal'

// Indicador de la franja inferior de la cabecera; con `onClick` es un acceso directo.
function Dato({ icono, valor, etiqueta, alerta = false, onClick }) {
  const Raiz = onClick ? 'button' : 'div'
  return (
    <Raiz type={onClick ? 'button' : undefined} onClick={onClick} className={`flex items-center gap-3 px-4 py-3 text-left ${onClick ? 'transition hover:bg-white/10' : ''}`}>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${alerta ? 'bg-peach-200 text-peach-800' : 'bg-white/20 text-white'}`}>
        <Icon name={icono} className="h-4 w-4" />
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-lg font-bold">{valor}</span>
        <span className="block truncate text-xs text-white/80">{etiqueta}</span>
      </span>
    </Raiz>
  )
}

const hora = (h) => (h ?? '').slice(0, 5)

// Salón del docente: cabecera con indicadores, aviso de lo que toca hacer y pestañas (clases, evaluaciones, ejercicios, recursos, estudiantes).
export default function SalonDocente({ salon, onVolver, servicio = servicioReal, asistencia = asistenciaReal, evaluaciones = evaluacionesReal }) {
  const [pestana, setPestana] = useState('clases')
  const [hoy] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' }))
  const cargarEstudiantes = useCallback(() => servicio.estudiantesDelSalon(salon.salon_id), [servicio, salon.salon_id])
  const estudiantes = useCarga(cargarEstudiantes, [])
  // Avance y próxima clase de la cabecera: extras; si no se pueden consultar, la cabecera sigue mostrando lo básico.
  const cargarProgreso = useCallback(() => asistencia.progresoDelSalon(salon.salon_id).catch(() => null), [asistencia, salon.salon_id])
  const cargarClases = useCallback(() => asistencia.clasesDelSalon(salon.salon_id).catch(() => null), [asistencia, salon.salon_id])
  const progreso = useCarga(cargarProgreso, null)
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

  const tabs = [
    { id: 'clases', label: 'Classes and attendance', conteo: porRegistrar || null },
    { id: 'evaluaciones', label: 'Assessments' },
    { id: 'ejercicios', label: 'Exercises' },
    { id: 'recursos', label: 'Course resources' },
    { id: 'estudiantes', label: 'Students', conteo: salon.estudiantes },
  ]

  return (
    <>
      <button onClick={onVolver} className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
        <Icon name="back" className="h-4 w-4" /> My classrooms
      </button>

      <div className={`relative mb-4 overflow-hidden rounded-3xl bg-gradient-to-br text-white shadow-md ${portadaDe(salon.nombre)}`}>
        <span className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-4 p-6 pb-5 sm:p-7 sm:pb-5">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-white/80">{salon.nivel || 'No level assigned'}</p>
            <h1 className="mt-1 text-2xl font-bold leading-tight sm:text-3xl">{salon.nombre}</h1>
            <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-white/90">
              <Icon name="clock" className="h-4 w-4" /> {horariosTexto(salon.horarios)}
            </p>
          </div>
          {pct != null && (
            <div className="flex items-center gap-3 rounded-2xl bg-white/95 p-3 pr-5 text-slate-900 shadow-lg">
              <Anillo valor={pct} size={64} grosor={7} etiqueta="Classroom progress" />
              <div>
                <p className="text-xs text-slate-500">Classroom progress</p>
                <p className="text-sm font-semibold text-brand-800">{horas ? `${minutosTexto(horas.consumidas)} of ${minutosTexto(horas.contratadas)} used` : `${p.realizadas} of ${p.total} classes`}</p>
              </div>
            </div>
          )}
        </div>
        <div className="relative grid grid-cols-2 divide-x divide-white/15 border-t border-white/20 bg-black/10 backdrop-blur-sm sm:grid-cols-4">
          <Dato icono="users" valor={`${salon.estudiantes}/${salon.capacidad}`} etiqueta="Students" onClick={() => irA('estudiantes')} />
          <Dato icono="check" valor={p ? p.realizadas : '—'} etiqueta="Classes held" onClick={() => irA('clases')} />
          <Dato icono="alert" valor={p ? porRegistrar : '—'} etiqueta="To record" alerta={porRegistrar > 0} onClick={() => irA('clases')} />
          <Dato icono="calendar" valor={cuando} etiqueta="Next class" onClick={() => irA('clases')} />
        </div>
      </div>

      <div className="mb-4 empty:hidden">
        <EnlaceRecursos salonId={salon.salon_id} tarjeta />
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
