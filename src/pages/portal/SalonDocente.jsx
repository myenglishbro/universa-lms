import { useCallback, useState } from 'react'
import GestionContenido from '../../components/portal/GestionContenido'
import VentanaGrabacion from '../../components/portal/VentanaGrabacion'
import EnlaceRecursos from '../../components/portal/EnlaceRecursos'
import BotonCourseAdvance from '../../components/courseAdvance/BotonCourseAdvance'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Icon from '../../components/ui/Icon'
import Tabs from '../../components/ui/Tabs'
import { Indicador } from '../../components/salones/Cabecera'
import BannerSalon, { Pastilla } from '../../components/salones/BannerSalon'
import EvaluacionesPanel from '../../components/evaluaciones/EvaluacionesPanel'
import EjerciciosSalon from '../../components/ejercicios/EjerciciosSalon'
import EstudiantesSalon from '../../components/seguimiento/EstudiantesSalon'
import SeguimientoSalon from '../../components/seguimiento/SeguimientoSalon'
import useCarga from '../../hooks/useCarga'
import { porcentajeAvance } from '../../lib/asistencia'
import { minutosTexto } from '../../lib/paquetes'
import { horariosTexto } from '../../lib/recursos'
import { formatFecha } from '../../lib/salones'
import { clasesSinGrabacion, fechaCorta } from '../../lib/subidaRapida'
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
  const cargarGrabadas = useCallback(() => (asistencia.clasesConGrabacion ? asistencia.clasesConGrabacion(salon.salon_id).then((x) => new Set(x)).catch(() => null) : Promise.resolve(null)), [asistencia, salon.salon_id])
  const grabadas = useCarga(cargarGrabadas, null)
  const [rapida, setRapida] = useState(null)
  const [version, setVersion] = useState(0) // tras publicar desde los botones rápidos, la pestaña abierta se vuelve a leer
  const pendientes = clasesSinGrabacion(clases.datos ?? [], grabadas.datos, hoy)
  const publicado = () => {
    setVersion((v) => v + 1)
    return grabadas.recargar()
  }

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
    { id: 'recursos', label: 'Videos & Materials', icon: 'play' },
    { id: 'evaluaciones', label: 'Grades', icon: 'chart' },
    { id: 'ejercicios', label: 'Activities', icon: 'pen' },
    { id: 'estudiantes', label: 'Students', icon: 'users', conteo: salon.estudiantes },
  ]

  return (
    <>
      <button onClick={onVolver} className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
        <Icon name="back" className="h-4 w-4" /> My classrooms
      </button>

      <BannerSalon titulo={salon.nombre}>
        <Pastilla>{salon.nivel || 'No level'}</Pastilla>
        <Pastilla>
          <Icon name="clock" className="h-4 w-4" /> {horariosTexto(salon.horarios)}
        </Pastilla>
      </BannerSalon>

      {rapida && <VentanaGrabacion salonId={salon.salon_id} pendientes={pendientes} sesionInicial={rapida} servicio={servicio} onClose={() => setRapida(null)} onCambio={publicado} />}
      <Tabs grande tabs={tabs} activa={pestana} onCambiar={setPestana} etiqueta="Classroom sections" />

      {/* El resumen acompaña solo a «Classes»: en las demás pestañas el contenido queda a la vista sin desplazarse. */}
      {pestana === 'clases' && (
        <div className="pt-4">
          <div className={`mb-4 grid gap-4 empty:hidden ${pendientes.length > 0 && libro ? 'lg:grid-cols-[1.7fr_1fr]' : ''}`}>
            {pendientes.length > 0 && (
              <section className="vidrio overflow-hidden rounded-3xl">
                <h2 className="border-b border-white/80 px-6 py-4 text-lg font-bold text-ink">Classes without recording ({pendientes.length})</h2>
                <ul className="divide-y divide-white/70">
                  {pendientes.slice(0, 3).map((c) => (
                    <li key={c.sesion_id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                      <span className="text-lg font-bold text-ink">
                        Class {c.numero} · {fechaCorta(c.fecha)} <span className="font-normal text-slate-600">{hora(c.hora_inicio)}</span>
                      </span>
                      <Button className="min-h-12 w-full text-base sm:w-auto" onClick={() => setRapida(c.sesion_id)}>
                        <Icon name="camera" className="h-5 w-5" /> Upload recording
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {libro && (
              <div className="vidrio flex items-center rounded-3xl p-6">
                <Libro libro={libro} grande />
              </div>
            )}
          </div>

          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Indicador grande icono="calendar" titulo="Next class" valor={<span className="text-2xl">{cuando}</span>} onClick={() => irA('clases')} />
            <Indicador grande icono={porRegistrar > 0 ? 'alert' : 'check'} tono={porRegistrar > 0 ? 'peach' : 'verde'} titulo="To record" valor={p ? porRegistrar : '—'} detalle={porRegistrar > 0 ? 'Tap to record attendance' : 'All up to date'} onClick={() => irA('clases')} />
            <Indicador grande icono="clock" titulo="Progress" valor={<span className="text-2xl">{!p ? '—' : horas ? `${minutosTexto(horas.consumidas)} of ${minutosTexto(horas.contratadas)}` : p.total ? `${p.realizadas} of ${p.total} classes` : `${p.realizadas} classes held`}</span>} pct={pct} />
            <Indicador grande icono="users" titulo="Students" valor={`${salon.estudiantes} of ${salon.capacidad}`} onClick={() => irA('estudiantes')} />
          </div>

          <div className="mb-4 flex flex-wrap items-center gap-3 empty:hidden">
            <EnlaceRecursos salonId={salon.salon_id} tarjeta />
            <BotonCourseAdvance salonId={salon.salon_id} />
          </div>
        </div>
      )}

      {porRegistrar > 0 && pestana !== 'clases' && (
        <div role="status" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-peach-50 px-4 py-3 text-sm text-peach-800">
          <span>
            <strong>{porRegistrar}</strong> {porRegistrar === 1 ? 'class has' : 'classes have'} no attendance recorded yet.
          </span>
          <Button variant="secondary" className="min-h-11 text-base" onClick={() => irA('clases')}>
            Record now
          </Button>
        </div>
      )}

      <div key={version} role="tabpanel" id={`panel-${pestana}`} aria-labelledby={`tab-${pestana}`} className="salon-panel pt-4">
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
