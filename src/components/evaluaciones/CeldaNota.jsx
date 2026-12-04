import { useCallback, useContext, useRef, useState } from 'react'
import AyudaNota from './AyudaNota'
import Badge from '../ui/Badge'
import CriteriosRubrica, { NivelMcerContext } from './CriteriosRubrica'
import Button from '../ui/Button'
import { inputClass } from '../ui/Field'
import Modal from '../ui/Modal'
import useCarga from '../../hooks/useCarga'
import { claveNota, criteriosDeUnidad, fmtNota, notaRubrica, pesoUnidad, totalCriterios, totalPorTareas, valoresDeDetalleRubrica } from '../../lib/evaluaciones'
import { formatFecha } from '../../lib/salones'
import * as servicioReal from '../../services/evaluaciones'

// Valores de la rúbrica a partir de la copia guardada con la nota.
const valoresDe = (fila, criterios) => valoresDeDetalleRubrica(criterios, fila?.detalle)

const aporte = (peso, nota) => (nota == null ? null : Math.round(Number(peso) * Number(nota)) / 100)

// `navegar` (opcional): { posicion, total, ir(dir) } para pasar al estudiante anterior o siguiente en la misma evaluación.
function Formulario({ detalle, alumnoId, servicio, onCambio, onClose, mensaje, setMensaje, navegar }) {
  const { evaluacion, rubrica } = detalle
  // Nivel MCER objetivo del módulo (por su ciclo); sin él, el nivel del salón que provee la matriz; sin ninguno, se muestran los cinco niveles.
  const mcerSalon = useContext(NivelMcerContext)
  const mcer = evaluacion.mcer_objetivo ?? mcerSalon
  const alumno = detalle.alumnos.find((a) => a.alumno_id === alumnoId)
  const todos = rubrica?.criterios ?? []
  const unidades = evaluacion.unidades
  const lista = unidades.length ? unidades : ['']
  const [unidad, setUnidad] = useState(lista[0])
  // Writing por tareas: cada tarea (Task 1, Task 2) se califica solo con sus propios criterios.
  const porTareas = !!evaluacion.por_tareas
  const criteriosDe = (u) => criteriosDeUnidad(todos, u)
  const criterios = criteriosDe(unidad)
  const filaDe = (u) => alumno.filas.find((f) => f.unidad === u)
  const [edits, setEdits] = useState(() => {
    const e = {}
    for (const u of lista) {
      const f = filaDe(u)
      e[claveNota(alumnoId, u)] = { puntaje: f?.puntaje ?? '', comentario: f?.comentario ?? '', valores: valoresDe(f, todos), corrigiendo: false, motivo: '' }
    }
    return e
  })
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [historial, setHistorial] = useState(null)
  const enCurso = useRef(false)

  const clave = (u) => claveNota(alumnoId, u)
  const [sucio, setSucio] = useState(false) // hay algo escrito sin guardar: al cambiar de estudiante se pregunta antes de descartarlo
  const cambiar = (u, parche) => {
    setSucio(true)
    setEdits((p) => ({ ...p, [clave(u)]: { ...p[clave(u)], ...parche } }))
  }
  const ed = edits[clave(unidad)]
  const fila = filaDe(unidad)
  const publicada = fila?.estado === 'publicada'
  const editable = !publicada || ed.corrigiendo

  // Nota 0–100 de una unidad según lo que hay escrito (rúbrica: suma ÷ máximos × 100; si no, la nota directa).
  const notaDe = (u) => {
    const x = edits[clave(u)]
    if (todos.length) return notaRubrica(criteriosDe(u), x.valores)
    return x.puntaje === '' || x.puntaje == null || Number.isNaN(Number(x.puntaje)) ? null : Number(x.puntaje)
  }
  const notaActual = notaDe(unidad)
  const esFormative = evaluacion.tipo === 'formative'
  const total = totalCriterios(criterios, ed.valores)
  const notasUnidades = lista.map(notaDe).filter((n) => n != null)
  const promedio = notasUnidades.length ? Math.round((notasUnidades.reduce((s, n) => s + n, 0) / notasUnidades.length) * 100) / 100 : null
  const completa = notasUnidades.length === lista.length
  // Writing por tareas: total de Task 1 + Task 2 (vista previa; el total que cuenta lo calcula el servidor).
  const valoresTodos = Object.assign({}, ...lista.map((u) => edits[clave(u)]?.valores ?? {}))
  const totalTareas = porTareas ? totalPorTareas(todos, lista, valoresTodos) : null

  const payload = (u) => {
    const x = edits[clave(u)]
    const cu = criteriosDe(u)
    if (cu.length) {
      const algun = cu.some((c) => x.valores[c.id] !== '' && x.valores[c.id] != null)
      if (!algun) return { alumnoId, unidad: u, puntaje: '', comentario: x.comentario }
      if (notaRubrica(cu, x.valores) == null) throw new Error(`Complete all criteria of ${u || 'the rubric'}`)
      return { alumnoId, unidad: u, comentario: x.comentario, detalle: cu.map((c) => ({ criterio_id: c.id, puntaje: Number(x.valores[c.id]) })) }
    }
    return { alumnoId, unidad: u, puntaje: x.puntaje, comentario: x.comentario }
  }

  const ejecutar = async (fn, ok) => {
    if (enCurso.current) return
    enCurso.current = true
    setOcupado(true)
    setError('')
    setMensaje('')
    try {
      const r = await fn()
      setMensaje(typeof r === 'string' ? r : ok)
      setSucio(false)
      await onCambio()
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      enCurso.current = false
      setOcupado(false)
    }
  }

  // Borradores de las unidades que no están publicadas y tienen algo escrito.
  const guardar = async () => {
    const filas = []
    for (const u of lista) {
      const f = filaDe(u)
      if (f?.estado === 'publicada') continue
      const p = payload(u)
      const vacio = (p.puntaje === '' || p.puntaje == null) && !p.comentario && !p.detalle
      if (vacio && !f) continue
      filas.push(p)
    }
    if (filas.length) await servicio.guardarCalificaciones(evaluacion.id, filas)
    return filas.length
  }
  const corregir = () =>
    ejecutar(async () => {
      if (ed.motivo.trim().length < 3) throw new Error('Enter the reason for the correction')
      const p = payload(unidad)
      await servicio.corregirCalificacion(evaluacion.id, { alumnoId, unidad, puntaje: p.puntaje, comentario: p.comentario, detalle: p.detalle, motivo: ed.motivo })
    }, 'Correction saved. It is kept in the history.')
  const publicar = () =>
    ejecutar(async () => {
      await guardar()
      await servicio.publicarEvaluacion(evaluacion.id, [alumnoId])
      return 'Grade published: the student can now see it.'
    }, '')
  const irA = (dir) => {
    if (sucio && !window.confirm('You have unsaved changes for this student. Move on and discard them?')) return
    setMensaje('')
    navegar.ir(dir)
  }
  const verHistorial = async () => {
    try {
      const h = await servicio.historialEvaluacion(evaluacion.id)
      setHistorial(h.filter((x) => x.alumno === alumno.nombre))
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <div className="space-y-4">
      {/* El Formative ya muestra su guía en la ventana que lo contiene. */}
      {evaluacion.tipo !== 'formative' && <AyudaNota tipo={evaluacion.tipo} />}
      <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span className="rounded-full bg-brand-50 px-2.5 py-1 font-medium text-brand-700">Weight {fmtNota(evaluacion.peso)} pts</span>
        <span>The student only sees what is published.</span>
      </p>

      {unidades.length > 0 && (
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Units">
          {unidades.map((u) => (
            <button
              key={u}
              role="tab"
              aria-selected={unidad === u}
              onClick={() => setUnidad(u)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${unidad === u ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
            >
              {u}
              {porTareas && pesoUnidad(todos, u) != null && <span className="text-xs font-normal text-slate-400">{fmtNota(pesoUnidad(todos, u))} pts</span>}
              {filaDe(u)?.estado === 'publicada' && <span className="h-2 w-2 rounded-full bg-emerald-500" title="Published" />}
            </button>
          ))}
        </div>
      )}

      {criterios.length > 0 ? (
        <NivelMcerContext.Provider value={mcer}>
          <CriteriosRubrica
            criterios={criterios}
            valores={ed.valores}
            deshabilitado={!editable}
            sinDetalle={esFormative}
            titulo={esFormative ? '' : `${evaluacion.nombre} Assessment`}
            onCambiar={(id, v) => cambiar(unidad, { valores: { ...ed.valores, [id]: v } })}
          />
        </NivelMcerContext.Provider>
      ) : (
        <div className="flex items-center gap-3">
          <label htmlFor="nota-directa" className="text-sm font-medium text-slate-700">
            Grade obtained (0–100)
          </label>
          <input
            id="nota-directa"
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step="0.01"
            disabled={!editable}
            aria-label="Grade obtained"
            value={ed.puntaje}
            onChange={(e) => cambiar(unidad, { puntaje: e.target.value })}
            className={`${inputClass} w-28 text-right`}
            placeholder="0–100"
          />
        </div>
      )}

      <div className="grid items-stretch gap-3 lg:grid-cols-2">
      <div className="space-y-1 rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 to-white px-4 py-3 text-sm text-slate-700" role="status">
        {criterios.length > 0 && (
          <p>
            {esFormative ? `Total for ${unidad || 'the unit'}` : 'Rubric total'}:{' '}
            <strong>{notaActual == null ? `incomplete (${fmtNota(total.suma)} of ${fmtNota(total.max)} so far)` : `${fmtNota(total.suma)} of ${fmtNota(total.max)}${total.max === 100 ? '' : ` (${fmtNota(notaActual)}/100)`}`}</strong>
          </p>
        )}
        {esFormative ? (
          <p>
            Average of the graded units: <strong>{promedio == null ? '—' : fmtNota(promedio)}</strong> · {notasUnidades.length} of {lista.length} units. The Formative grade combines this average with class participation.
          </p>
        ) : porTareas ? null : (
          <p>
            Contribution to the module: <strong>{notaActual == null ? '—' : `${fmtNota(aporte(evaluacion.peso, notaActual))} of ${fmtNota(evaluacion.peso)} points`}</strong>
            {unidades.length > 0 && <span className="text-xs"> (with this unit alone)</span>}
          </p>
        )}
        {porTareas && totalTareas && (
          <>
            <p>
              {totalTareas.tareas.map((t) => (
                <span key={t.unidad} className="mr-4">
                  <strong>
                    {t.unidad} — {fmtNota(t.max)} points
                  </strong>
                  : {t.completo ? fmtNota(t.puntos) : `${fmtNota(t.parcial)} so far`} / {fmtNota(t.max)}
                </span>
              ))}
            </p>
            <p>
              <strong>Writing Total — {fmtNota(totalTareas.max)} points</strong>:{' '}
              {totalTareas.completo ? (
                <>
                  <strong>{fmtNota(totalTareas.puntos)}</strong> · contribution {fmtNota(aporte(evaluacion.peso, totalTareas.nota))} of {fmtNota(evaluacion.peso)} points
                </>
              ) : (
                <span>pending: both tasks must be complete before a Writing grade exists.</span>
              )}
            </p>
          </>
        )}
        {!esFormative && !porTareas && unidades.length > 1 && (
          <p>
            Accumulated component result: <strong>{promedio == null ? '—' : fmtNota(promedio)}</strong> · {notasUnidades.length} of {lista.length} graded units
            {completa && promedio != null && <> · contribution {fmtNota(aporte(evaluacion.peso, promedio))} of {fmtNota(evaluacion.peso)}</>}
          </p>
        )}
      </div>

      {editable ? (
        <textarea
          rows={3}
          className={`${inputClass} h-full min-h-[5.5rem] resize-none`}
          aria-label="Comment for the student"
          placeholder="Comment for the student (optional)"
          maxLength={2000}
          value={ed.comentario}
          onChange={(e) => cambiar(unidad, { comentario: e.target.value })}
        />
      ) : (
        fila?.comentario && <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">Comment: {fila.comentario}</p>
      )}

      </div>

      {fila && (
        <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          Status: <Badge color={publicada ? 'brand' : 'peach'}>{publicada ? (fila.corregida ? 'Corrected' : 'Published') : 'Draft'}</Badge>
          {fila.corregida && (
            <button type="button" className="ml-2 underline" onClick={verHistorial}>
              View correction history
            </button>
          )}
        </p>
      )}
      {historial && (
        <ul className="rounded-lg border border-slate-200 p-3 text-xs text-slate-600">
          {historial.length === 0 && <li>No corrections.</li>}
          {historial.map((h, i) => (
            <li key={i}>
              {h.unidad ? `${h.unidad}: ` : ''}
              {fmtNota(h.puntaje_anterior)} → {fmtNota(h.puntaje_nuevo)} · {h.motivo} · {formatFecha(String(h.cuando).slice(0, 10))}
            </li>
          ))}
        </ul>
      )}

      {ed.corrigiendo && (
        <div className="space-y-2 rounded-lg bg-peach-50 p-3">
          <input className={inputClass} aria-label="Reason for the correction" placeholder="Reason for the correction (required)" value={ed.motivo} onChange={(e) => cambiar(unidad, { motivo: e.target.value })} />
          <div className="flex gap-2">
            <Button type="button" disabled={ocupado} onClick={corregir}>
              Save correction
            </Button>
            <Button type="button" variant="ghost" onClick={() => cambiar(unidad, { corrigiendo: false, motivo: '' })}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {mensaje && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">{mensaje}</p>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="sticky bottom-0 z-10 -mx-5 -mb-5 flex flex-wrap items-center justify-end gap-2 rounded-b-3xl border-t border-slate-100 bg-white/95 px-5 py-3 backdrop-blur sm:-mx-7 sm:-mb-6 sm:px-7">
        {navegar && navegar.total > 1 && (
          <div className="mr-auto flex items-center gap-1" role="group" aria-label="Student navigation">
            <Button variant="ghost" className="px-3" disabled={ocupado || navegar.posicion <= 0} onClick={() => irA(-1)} aria-label="Previous student">
              ←
            </Button>
            <span className="text-xs tabular-nums text-slate-500">
              {navegar.posicion + 1} / {navegar.total}
            </span>
            <Button variant="ghost" className="px-3" disabled={ocupado || navegar.posicion >= navegar.total - 1} onClick={() => irA(1)} aria-label="Next student">
              →
            </Button>
          </div>
        )}
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
        {publicada && !ed.corrigiendo ? (
          <Button variant="secondary" onClick={() => cambiar(unidad, { corrigiendo: true })}>
            Correct
          </Button>
        ) : (
          !publicada && (
            <>
              <Button variant="secondary" disabled={ocupado} onClick={() => ejecutar(async () => { await guardar() }, 'Draft saved. The student cannot see it yet.')}>
                Save draft
              </Button>
              <Button variant={navegar && navegar.posicion < navegar.total - 1 ? 'secondary' : 'primary'} disabled={ocupado} onClick={publicar}>
                Publish
              </Button>
              {navegar && navegar.posicion < navegar.total - 1 && (
                <Button
                  disabled={ocupado}
                  onClick={async () => {
                    if (await publicar()) {
                      navegar.ir(1)
                      setMensaje('Published. Now grading the next student.')
                    }
                  }}
                >
                  Publish and next student
                </Button>
              )}
            </>
          )
        )}
      </div>
    </div>
  )
}

// Contenido del editor (sin ventana): lo usan la ficha de una celda y la ficha del Formative (pestaña «Unidades»).
export function ContenidoCelda({ evaluacionId, alumnoId, servicio = servicioReal, onClose, onCambio, navegar }) {
  const cargar = useCallback(() => servicio.detalleEvaluacion(evaluacionId), [servicio, evaluacionId])
  const detalle = useCarga(cargar, null)
  const [version, setVersion] = useState(0)
  const [mensaje, setMensaje] = useState('')
  const refrescar = async () => {
    await detalle.recargar()
    setVersion((v) => v + 1)
    await onCambio?.()
  }
  if (detalle.error) return <p className="text-sm text-red-600">Could not open the assessment: {detalle.error}</p>
  if (detalle.cargando || !detalle.datos) return <p className="py-4 text-sm text-slate-400">Loading…</p>
  if (!detalle.datos.alumnos.some((a) => a.alumno_id === alumnoId)) return <p className="text-sm text-slate-500">This student is no longer in the classroom.</p>
  return <Formulario key={`${version}|${alumnoId}`} navegar={navegar} detalle={detalle.datos} alumnoId={alumnoId} servicio={servicio} onCambio={refrescar} onClose={onClose} mensaje={mensaje} setMensaje={setMensaje} />
}

// Editor de una celda de la matriz (un estudiante en una evaluación): nota directa o rúbrica, por unidad si corresponde.
export default function CeldaNota({ evaluacionId, alumnoId, titulo, servicio = servicioReal, onClose, onCambio, navegar }) {
  return (
    <Modal title={String(titulo ?? '').split(' · ')[0]} subtitulo={String(titulo ?? '').split(' · ').slice(1).join(' · ')} onClose={onClose} wide="full">
      <ContenidoCelda evaluacionId={evaluacionId} alumnoId={alumnoId} servicio={servicio} onClose={onClose} onCambio={onCambio} navegar={navegar} />
    </Modal>
  )
}
