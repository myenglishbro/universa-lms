import { useCallback, useMemo, useState } from 'react'
import useCarga from '../../hooks/useCarga'
import * as asistenciaReal from '../../services/asistencia'
import { minutosTexto } from '../../lib/paquetes'
import Button from '../ui/Button'
import Icon from '../ui/Icon'
import Tabs from '../ui/Tabs'
import CalendarioSalon from '../calendario/CalendarioSalon'
import EjerciciosSalon from '../ejercicios/EjerciciosSalon'
import GestionContenido from '../portal/GestionContenido'
import VistaEstudianteSalon from './VistaEstudianteSalon'
import EvaluacionesPanel from '../evaluaciones/EvaluacionesPanel'
import ModulosAdmin from '../evaluaciones/ModulosAdmin'
import SeguimientoSalon from '../seguimiento/SeguimientoSalon'
import BotonCompendio from './BotonCompendio'
import EnlaceRecursos from '../portal/EnlaceRecursos'
import BotonCourseAdvance from '../courseAdvance/BotonCourseAdvance'
import EstadoBadge from './EstadoBadge'
import MatriculasSalon from './MatriculasSalon'
import MatriculasSalonAuto from './MatriculasSalonAuto'
import DetallesCurso, { PorAtender } from './ResumenAdmin'
import PortadaSalon from './PortadaSalon'
import { alertasSalon } from '../../lib/alertasSalon'
import { mensajeAviso } from '../../lib/pendientesClase'
import { porcentajeAvance } from '../../lib/asistencia'
import { cuposSalon } from '../../lib/matriculas'
import { estados, fechaFinSalon } from '../../lib/salones'
import { resumenHorario } from '../../lib/resumenHorario'

// Detalle de un salón para la administración: cabecera corta, avisos «Por atender» y pestañas por tema (cada dato aparece una sola vez).
export default function SalonDetalle({ salon, salones = [], estudiantes, puedeEditar, onVolver, onEditar, onCambiarEstado, onEliminar, onRecargar, onVerEstudiante, onVerDocente }) {
  const [error, setError] = useState('')

  const eliminar = async () => {
    if (!window.confirm(`Delete classroom “${salon.nombre}”?

Its schedule and calendar will be deleted and the teacher will be freed up.${horas ? ' Its hour package and history will also be deleted.' : ''} This cannot be undone.`)) return
    setError('')
    try {
      await onEliminar(salon.id)
    } catch (err) {
      setError(err.message)
    }
  }
  const [cambiando, setCambiando] = useState(false)
  const [menu, setMenu] = useState(false)
  const [tab, setTab] = useState('resumen')

  const cambiarEstado = async (e) => {
    setCambiando(true)
    setError('')
    try {
      await onCambiarEstado(salon.id, e.target.value)
    } catch (err) {
      setError(err.message)
    } finally {
      setCambiando(false)
    }
  }

  const p = salon.progreso
  // Salón de un paquete de horas: el progreso se mide en horas (la base lo devuelve solo si el salón tiene paquete).
  const cargarHoras = useCallback(() => asistenciaReal.progresoDelSalon(salon.id).then((r) => r.horas ?? null), [salon.id])
  const { datos: horas } = useCarga(cargarHoras, null, puedeEditar)
  const pct = horas ? porcentajeAvance(horas.consumidas, horas.contratadas) : p ? porcentajeAvance(p.realizadas, p.total) : null
  const cupos = estudiantes && !estudiantes.cargando ? cuposSalon(salon, estudiantes.matriculas) : null
  const alertas = useMemo(() => alertasSalon(salon, estudiantes, puedeEditar), [salon, estudiantes, puedeEditar])

  // Pestañas de uso diario a la vista; lo que se usa poco va en «More» y la vista del estudiante, en la cabecera.
  // Las clases sin registrar ya tienen botón y lista propios: la franja queda para el resto de avisos.
  const otras = alertas.filter((a) => a.ir !== 'asistencia')
  const principales = [
    { id: 'resumen', label: 'Summary', icon: 'home' },
    { id: 'estudiantes', label: 'Students', icon: 'users' },
    { id: 'clases', label: 'Classes', icon: 'calendar', conteo: (puedeEditar && p?.porRegistrar) || null, alerta: true },
    ...(puedeEditar
      ? [
          { id: 'recursos', label: 'Videos & Materials', icon: 'play' },
          { id: 'evaluaciones', label: 'Grades', icon: 'chart' },
          { id: 'ejercicios', label: 'Activities', icon: 'pen' },
        ]
      : []),
  ]
  const mas = puedeEditar
    ? [
        { id: 'modulos', label: 'Module setup' },
      ]
    : []
  const tabs = [...principales, ...mas, ...(puedeEditar ? [{ id: 'vista' }] : [])]

  const [subclases, setSubclases] = useState(puedeEditar ? 'asistencia' : 'calendario')
  const ir = (id) => {
    const deClases = id === 'calendario' || id === 'asistencia'
    if (deClases) setSubclases(puedeEditar ? id : 'calendario')
    const destino = deClases ? 'clases' : id
    setTab(tabs.some((t) => t.id === destino) ? destino : 'resumen')
    window.scrollTo?.({ top: 0, behavior: 'smooth' })
  }

  return (
    <>
      <button onClick={onVolver} className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
        <Icon name="back" className="h-4 w-4" /> Back to classrooms
      </button>

      <header className="mb-3 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-1 basis-80">
          <p className="text-xs font-medium text-slate-400">
            {salon.codigo}
            {horas ? ' · Hour package' : ''}
          </p>
          <h1 className="text-xl font-bold leading-tight tracking-tight text-ink">{salon.nombre}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
            <EstadoBadge estado={salon.estado} />
            {!salon.docente ? (
              <span className="text-peach-700">No teacher assigned</span>
            ) : onVerDocente && salon.docenteId ? (
              <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => onVerDocente(salon.docenteId)}>
                {salon.docente}
              </button>
            ) : (
              <span className="font-semibold text-ink">{salon.docente}</span>
            )}
            <span>{resumenHorario(salon.horarios).join(' / ') || 'No schedule'}</span>
          </p>
        </div>
        {puedeEditar && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setMenu(false)}>
              <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} className="flex min-h-10 items-center justify-center gap-2 rounded-full border border-brand-100 bg-white px-4 text-sm font-semibold text-brand-700 hover:bg-brand-50">
                <span aria-hidden="true" className="text-lg font-bold leading-none">⋯</span> Options
              </button>
              {/* Se oculta sin desmontarse: la descarga del Excel conserva su estado. */}
              <div className={`absolute left-0 top-full z-30 mt-2 w-60 flex-col items-stretch gap-1 rounded-2xl border border-brand-100 bg-white p-2 shadow-xl sm:left-auto sm:right-0 ${menu ? 'flex' : 'hidden'}`}>
                <label className="px-3 py-1 text-xs text-slate-500">
                  Status
                  <select value={salon.estado} onChange={cambiarEstado} disabled={cambiando} className="mt-1 block h-9 w-full rounded-xl border border-brand-100 bg-white px-2 text-sm font-semibold text-ink" aria-label="Change status">
                    {estados.map((e) => (
                      <option key={e.value} value={e.value}>
                        {e.label}
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setMenu(false)
                    ir('vista')
                  }}
                >
                  <Icon name="eye" className="h-4 w-4" /> View as student
                </Button>
                <BotonCompendio salon={salon} variant="ghost" />
                <EnlaceRecursos salonId={salon.id} url={salon.enlaceRecursos ?? ''} />
                <BotonCourseAdvance salonId={salon.id} puedeEditar={puedeEditar} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-brand-700 hover:bg-brand-50" />
                {onEliminar && (
                  <button type="button" onClick={eliminar} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-rose-600 hover:bg-rose-50">
                    <Icon name="trash" className="h-4 w-4" /> Delete classroom
                  </button>
                )}
              </div>
            </div>
            <Button variant="secondary" onClick={onEditar}>
              <Icon name="pencil" className="h-4 w-4" /> Edit
            </Button>
            {p?.porRegistrar > 0 && (
              <Button onClick={() => ir('asistencia')}>
                Record {p.porRegistrar} {p.porRegistrar === 1 ? 'class' : 'classes'}
              </Button>
            )}
          </div>
        )}
      </header>
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      {otras.length > 0 && <PorAtender alertas={otras} onIr={ir} aviso={puedeEditar ? mensajeAviso(salon) : ''} />}

      <Tabs grande tabs={principales} mas={mas} activa={tab} onCambiar={setTab} etiqueta="Classroom sections" />

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="min-w-0 pt-4">
        {tab === 'resumen' && (
          <>
            {puedeEditar && (
              <PortadaSalon
                puedeEditar={puedeEditar}
                key={salon.id}
                salon={salon}
                fin={fechaFinSalon(salon)}
                onIr={ir}
                avance={{ pct, texto: horas ? `${minutosTexto(horas.consumidas)} of ${minutosTexto(horas.contratadas)}` : p?.total ? `${p.realizadas} of ${p.total} classes` : 'No total defined' }}
              />
            )}
            <DetallesCurso salon={salon} />
          </>
        )}

        {/* Con datos compartidos desde la app se usan; si no llegan, la sección los carga por su cuenta (nunca queda vacía). */}
        {tab === 'estudiantes' &&
          (estudiantes ? (
            <MatriculasSalon
              salon={salon}
              salones={salones}
              data={estudiantes}
              puedeEditar={puedeEditar}
              onCambio={() => Promise.all([estudiantes.recargar?.(), onRecargar?.()])}
              onVerEstudiante={onVerEstudiante}
            />
          ) : (
            <MatriculasSalonAuto salon={salon} salones={salones} puedeEditar={puedeEditar} onCambio={onRecargar} onVerEstudiante={onVerEstudiante} />
          ))}

        {tab === 'clases' && (
          <>
            {puedeEditar && (
              <div className="mb-4 inline-flex gap-1 rounded-full bg-brand-50 p-1" role="group" aria-label="Classes view">
                {[
                  ['asistencia', 'Attendance'],
                  ['calendario', 'Calendar'],
                ].map(([id, texto]) => (
                  <button key={id} type="button" aria-pressed={subclases === id} onClick={() => setSubclases(id)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${subclases === id ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'}`}>
                    {texto}
                  </button>
                ))}
              </div>
            )}
            {subclases === 'calendario' ? <CalendarioSalon salon={salon} puedeEditar={puedeEditar} onCambio={onRecargar} /> : <SeguimientoSalon key={salon.id} salonId={salon.id} puedeAsignar={puedeEditar} onCambio={onRecargar} />}
          </>
        )}

        {tab === 'ejercicios' && puedeEditar && <EjerciciosSalon key={salon.id} salonId={salon.id} esAdmin />}

        {tab === 'vista' && puedeEditar && <VistaEstudianteSalon key={salon.id} salon={salon} />}

        {tab === 'recursos' && puedeEditar && <GestionContenido key={salon.id} salonId={salon.id} />}

        {tab === 'evaluaciones' && puedeEditar && <EvaluacionesPanel key={`e${salon.id}`} salonId={salon.id} esAdmin />}

        {tab === 'modulos' && puedeEditar && <ModulosAdmin key={`m${salon.id}`} salonId={salon.id} cicloDesde={salon.cicloDesde} cicloHasta={salon.cicloHasta} />}
      </div>
    </>
  )
}
