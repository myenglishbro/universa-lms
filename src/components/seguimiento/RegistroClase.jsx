import { useCallback, useMemo, useRef, useState } from 'react'
import Button from '../ui/Button'
import { inputClass } from '../ui/Field'
import Modal from '../ui/Modal'
import useCarga from '../../hooks/useCarga'
import { ESTADOS_ASISTENCIA } from '../../lib/asistencia'
import { agruparContenido } from '../../lib/recursos'
import { formatFecha } from '../../lib/salones'
import * as asistenciaReal from '../../services/asistencia'
import * as portalReal from '../../services/portal'
import * as evaluacionesReal from '../../services/evaluaciones'

const colorActivo = { presente: 'bg-brand-600 text-white', ausente: 'bg-rose-600 text-white', tardanza: 'bg-peach-500 text-white', justificado: 'bg-slate-600 text-white' }

// Participación de esta clase (si el módulo la evalúa): pendiente → cumplió → no cumplió → pendiente. Pendiente nunca cuenta como «no cumplió».
const cicloMarca = (v) => (v === null ? true : v === true ? false : null)

function Formulario({ detalle, lecciones, participacion, sesionId, onGuardar, onClose }) {
  const { sesion } = detalle
  const [estados, setEstados] = useState(() => Object.fromEntries(detalle.alumnos.map((a) => [a.alumno_id, a.estado ?? 'presente'])))
  const [tema, setTema] = useState(detalle.tema ?? '')
  const [obs, setObs] = useState(detalle.observaciones ?? '')
  const [materiales, setMateriales] = useState(() => new Set(detalle.materiales))
  const filaPart = (id) => participacion?.alumnos.find((x) => x.alumno_id === id)
  const [marcas, setMarcas] = useState(() => Object.fromEntries(detalle.alumnos.map((a) => [a.alumno_id, filaPart(a.alumno_id)?.marcas?.[sesionId] ?? null])))
  // Editable: la participación del estudiante no está publicada y no estuvo justificado en esta clase.
  const editaPart = (a) => !!participacion && !filaPart(a.alumno_id)?.publicada && estados[a.alumno_id] !== 'justificado'
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const enCurso = useRef(false)
  const editando = sesion.registrada

  const marcarTodos = () => setEstados(Object.fromEntries(detalle.alumnos.map((a) => [a.alumno_id, 'presente'])))
  const todosParticiparon = () =>
    setMarcas((prev) => Object.fromEntries(detalle.alumnos.map((a) => [a.alumno_id, editaPart(a) && prev[a.alumno_id] === null && estados[a.alumno_id] !== 'ausente' ? true : prev[a.alumno_id]])))
  const alternar = (id) =>
    setMateriales((prev) => {
      const nuevo = new Set(prev)
      if (nuevo.has(id)) nuevo.delete(id)
      else nuevo.add(id)
      return nuevo
    })

  const enviar = async (e) => {
    e.preventDefault()
    if (enCurso.current) return
    enCurso.current = true
    setGuardando(true)
    setError('')
    try {
      await onGuardar({
        alumnos: detalle.alumnos.map((a) => ({ alumnoId: a.alumno_id, estado: estados[a.alumno_id] })),
        tema: tema.trim(),
        observaciones: obs.trim(),
        materiales: [...materiales],
        participacion: participacion
          ? {
              evaluacionId: participacion.evaluacion.id,
              filas: detalle.alumnos
                .filter((a) => editaPart(a) && marcas[a.alumno_id] !== (filaPart(a.alumno_id)?.marcas?.[sesionId] ?? null))
                .map((a) => ({ alumnoId: a.alumno_id, sesionId, cumplio: marcas[a.alumno_id] })),
            }
          : null,
      })
    } catch (err) {
      setError(err.message)
      enCurso.current = false
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-5">
      {sesion.futura && (
        <p className="rounded-lg bg-peach-50 px-3 py-2 text-sm text-peach-700">
          This class is on {formatFecha(sesion.fecha)}: you are recording it in advance. It will stay as scheduled until its date arrives.
        </p>
      )}
      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Attendance</h3>
          {detalle.alumnos.length > 0 && (
            <div className="flex flex-wrap gap-1">
              <Button type="button" variant="ghost" className="px-2 py-1 text-xs" onClick={marcarTodos}>
                Mark all present
              </Button>
              {participacion && (
                <Button type="button" variant="ghost" className="px-2 py-1 text-xs" onClick={todosParticiparon}>
                  Everyone present participated
                </Button>
              )}
            </div>
          )}
        </div>
        {detalle.alumnos.length === 0 ? (
          <p className="rounded-lg bg-slate-50 px-3 py-3 text-sm text-slate-500">There are no students enrolled in this classroom for the date of the class.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {detalle.alumnos.map((a) => (
              <li key={a.alumno_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="text-sm font-medium text-slate-900">{a.nombre}</span>
                <div className="flex gap-1" role="group" aria-label={`Attendance of ${a.nombre}`}>
                  {ESTADOS_ASISTENCIA.map((o) => {
                    const activo = estados[a.alumno_id] === o.value
                    return (
                      <button
                        key={o.value}
                        type="button"
                        aria-pressed={activo}
                        aria-label={`${o.label}: ${a.nombre}`}
                        title={o.label}
                        onClick={() => setEstados((prev) => ({ ...prev, [a.alumno_id]: o.value }))}
                        className={`min-w-9 rounded-md border px-2 py-1.5 text-xs font-medium ${activo ? `${colorActivo[o.value]} border-transparent` : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}
                      >
                        <span className="sm:hidden">{o.corto}</span>
                        <span className="hidden sm:inline">{o.label}</span>
                      </button>
                    )
                  })}
                </div>
                {participacion && (
                  <button
                    type="button"
                    disabled={!editaPart(a)}
                    onClick={() => setMarcas((prev) => ({ ...prev, [a.alumno_id]: cicloMarca(prev[a.alumno_id]) }))}
                    aria-label={`Participation of ${a.nombre}: ${marcas[a.alumno_id] === true ? 'met' : marcas[a.alumno_id] === false ? 'did not meet' : 'pending'}`}
                    title={filaPart(a.alumno_id)?.publicada ? 'Participation already published: correct it from Assessments' : estados[a.alumno_id] === 'justificado' ? 'Excused: this class does not count' : 'Participation in this class (tap to change)'}
                    className={`min-w-[5.5rem] rounded-md border px-2 py-1.5 text-xs font-medium disabled:opacity-40 ${marcas[a.alumno_id] === true ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : marcas[a.alumno_id] === false ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-slate-300 bg-white text-slate-500 hover:bg-slate-50'}`}
                  >
                    Particip. {marcas[a.alumno_id] === true ? '✓' : marcas[a.alumno_id] === false ? '✗' : '?'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Class development</h3>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Topic covered</span>
          <input className={inputClass} value={tema} maxLength={300} onChange={(e) => setTema(e.target.value)} placeholder="E.g.: Present simple, daily routines" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Notes (only teachers and administration can see them)</span>
          <textarea className={inputClass} rows={2} value={obs} maxLength={3000} onChange={(e) => setObs(e.target.value)} />
        </label>
      </section>

      <section>
        <h3 className="mb-1 text-sm font-semibold text-slate-900">Recordings and materials for this class</h3>
        {lecciones.length === 0 ? (
          <p className="text-xs text-slate-500">There are no resources published in the course yet. Publish them in “Course resources” and link them here.</p>
        ) : (
          <ul className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
            {lecciones.map((l) => (
              <li key={l.id}>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={materiales.has(l.id)} onChange={() => alternar(l.id)} />
                  <span className="truncate">{l.titulo}</span>
                  {l.oculta && <span className="text-xs text-slate-400">(hidden)</span>}
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={guardando}>
          {guardando ? 'Saving…' : editando ? 'Save changes' : 'Save record'}
        </Button>
      </div>
    </form>
  )
}

// Registro rápido de una clase: asistencia (todos presentes por defecto), tema y materiales ya publicados.
export default function RegistroClase({ sesionId, salonId, titulo, onClose, onGuardado, servicio = asistenciaReal, portal = portalReal, evaluaciones = evaluacionesReal }) {
  const cargar = useCallback(() => servicio.sesionRegistro(sesionId), [servicio, sesionId])
  const cargarMateriales = useCallback(() => portal.contenidoDelCurso(salonId).then(agruparContenido), [portal, salonId])
  const detalle = useCarga(cargar, null)
  // Participación de esta clase: si algún componente del salón la evalúa y cubre esta sesión. Es un extra: si no se puede consultar, simplemente no aparece.
  const cargarParticipacion = useCallback(async () => {
    try {
      const m = await evaluaciones.matrizSalon(salonId)
      const candidatas = m.modulos.flatMap((mod) => mod.evaluaciones).filter((e) => e.tipo === 'participacion' || (e.tipo === 'formative' && Number(e.peso_participacion) > 0))
      const detalles = await Promise.all(candidatas.map((e) => evaluaciones.participacionDetalle(e.id).catch(() => null)))
      return detalles.find((d) => d && d.sesiones.some((x) => x.id === sesionId)) ?? null
    } catch {
      return null
    }
  }, [evaluaciones, salonId, sesionId])
  const participacion = useCarga(cargarParticipacion, null)
  const contenido = useCarga(cargarMateriales, [])
  const lecciones = useMemo(() => contenido.datos.flatMap((s) => s.lecciones), [contenido.datos])
  const listo = detalle.datos && !contenido.cargando && !participacion.cargando

  return (
    <Modal title={titulo} onClose={onClose} wide>
      {detalle.error ? (
        <p className="text-sm text-red-600">Could not open the class: {detalle.error}</p>
      ) : !listo ? (
        <p className="py-6 text-center text-sm text-slate-500">Loading…</p>
      ) : (
        <>
          {contenido.error && <p className="mb-3 text-xs text-red-600">Could not load the materials: {contenido.error}</p>}
          <Formulario
            detalle={detalle.datos}
            lecciones={lecciones}
            participacion={participacion.datos}
            sesionId={sesionId}
            onClose={onClose}
            onGuardar={async (v) => {
              await servicio.registrarClase(sesionId, v)
              if (v.participacion?.filas.length) {
                try {
                  await evaluaciones.guardarParticipacion(v.participacion.evaluacionId, v.participacion.filas)
                } catch (e) {
                  throw new Error(`Attendance was saved, but participation was not: ${e.message}`)
                }
              }
              await onGuardado?.()
              onClose()
            }}
          />
        </>
      )}
    </Modal>
  )
}
