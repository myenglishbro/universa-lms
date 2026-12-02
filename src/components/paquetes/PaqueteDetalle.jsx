import { useCallback, useEffect, useRef, useState } from 'react'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import Card from '../ui/Card'
import Icon from '../ui/Icon'
import Modal from '../ui/Modal'
import { formatFecha } from '../../lib/salones'
import { advertenciaSaldo, estadoClase, estadoPaquete, minutosTexto, tipoMovimiento } from '../../lib/paquetes'
import AjusteForm from './AjusteForm'
import AlumnosPaquete from './AlumnosPaquete'
import CancelarClaseModal from './CancelarClaseModal'
import ClaseForm from './ClaseForm'
import CrearSalonPaqueteModal from './CrearSalonPaqueteModal'
import DocentePaqueteModal from './DocentePaqueteModal'
import MotivoModal from './MotivoModal'

const hora = (t) => t.slice(0, 5)

// Dato de la leyenda de horas, con su color en la barra.
function Dato({ color, etiqueta, valor, nota }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-xs text-slate-500">
        <span className={`h-2 w-2 rounded-full ${color}`} aria-hidden="true" /> {etiqueta}
      </dt>
      <dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">{valor}</dd>
      {nota && <dd className="text-xs text-slate-500">{nota}</dd>}
    </div>
  )
}

// Cuánto queda del paquete: una cifra grande, una barra (usado · programado · libre) y su leyenda.
function Horas({ p }) {
  const total = Math.max(p.compradas + p.ajustes, 1)
  const pct = (min) => Math.min(100, Math.max(0, (min / total) * 100))
  const usado = pct(p.consumidas)
  const programado = Math.min(pct(p.programadas), 100 - usado)
  return (
    <Card className="mb-4 p-5 sm:p-6">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className={`text-4xl font-bold tabular-nums tracking-tight ${p.disponibles > 0 ? 'text-slate-900' : 'text-rose-600'}`}>{minutosTexto(p.disponibles)}</span>
        <span className="text-sm text-slate-500">left of {minutosTexto(p.compradas + p.ajustes)}</span>
      </p>
      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${minutosTexto(p.consumidas)} used, ${minutosTexto(p.programadas)} scheduled, ${minutosTexto(p.disponibles)} left`}>
        <div className="bg-brand-600" style={{ width: `${usado}%` }} />
        <div className="bg-brand-200" style={{ width: `${programado}%` }} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Dato color="bg-brand-600" etiqueta="Used" valor={minutosTexto(p.consumidas)} />
        <Dato color="bg-brand-200" etiqueta="Scheduled" valor={minutosTexto(p.programadas)} nota={`${p.clases_programadas} ${p.clases_programadas === 1 ? 'class' : 'classes'} to teach`} />
        <Dato color="bg-slate-300" etiqueta="Purchased" valor={minutosTexto(p.compradas)} nota={p.ajustes ? `Adjustments: ${minutosTexto(p.ajustes)}` : undefined} />
      </dl>
    </Card>
  )
}

// Detalle de un paquete: saldo (comprado, consumido, disponible, programado), clases y movimientos.
// El saldo viene de Supabase; esta pantalla solo dispara las acciones y vuelve a leer el resultado.
export default function PaqueteDetalle({ paquete: p, servicio, alumnos = [], docentes, niveles, catalogo, onSalonCreado, puedeEditar, onVolver, onCambio, onRenovar, onVerAlumno, onVerSalon }) {
  const [detalle, setDetalle] = useState({ clases: [], movimientos: [] })
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(null)
  const [modal, setModal] = useState(null) // { tipo, clase? }
  const enCurso = useRef(false) // evita enviar dos veces la misma acción (doble clic) antes de que se pinte el estado

  const cargar = useCallback(
    () =>
      servicio
        .detallePaquete(p.id)
        .then(setDetalle)
        .catch((e) => setError(e.message)),
    [servicio, p.id],
  )
  useEffect(() => {
    cargar()
  }, [cargar])

  // Ejecuta una acción, luego vuelve a leer detalle y lista. `clave` bloquea el botón mientras se procesa (evita doble clic).
  const ejecutar = async (clave, fn) => {
    if (enCurso.current) return
    enCurso.current = true
    setOcupado(clave)
    setError('')
    try {
      await fn()
      await Promise.all([cargar(), onCambio()])
    } catch (e) {
      setError(e.message)
    } finally {
      enCurso.current = false
      setOcupado(null)
    }
  }
  const enModal = async (fn) => {
    await fn()
    await Promise.all([cargar(), onCambio()])
    setModal(null)
  }

  const estado = estadoPaquete[p.estado]
  const aviso = advertenciaSaldo(p)
  const cerrado = p.estado === 'anulado'
  const puede = puedeEditar && !cerrado
  const docente = (id) => docentes.find((d) => d.id === id)?.nombre

  return (
    <>
      <button onClick={onVolver} className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
        <Icon name="back" className="h-4 w-4" /> Packages
      </button>

      <div className="mb-5">
        <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold text-slate-900">
          {onVerAlumno ? (
            <button type="button" className="text-left hover:text-brand-700" onClick={() => onVerAlumno(p.alumno_id)}>
              {p.alumno}
            </button>
          ) : (
            p.alumno
          )}
          <Badge color={estado.color}>{estado.label}</Badge>
        </h1>
        <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
          {p.docente && (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="teacher" className="h-4 w-4" /> {p.docente}
            </span>
          )}
          {p.nivel && (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="book" className="h-4 w-4" /> {p.nivel}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <Icon name="calendar" className="h-4 w-4" /> Bought {formatFecha(p.fecha_compra)}
            {p.vigencia_hasta && ` · expires ${formatFecha(p.vigencia_hasta)}`}
          </span>
        </p>
      </div>

      {error && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {aviso && (
        <p className="mb-4 flex items-start gap-2 rounded-xl bg-peach-100 px-4 py-3 text-sm text-peach-700">
          <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
          {p.salon_id ? `The calendar has ${minutosTexto(-p.libres)} more than the hours left. Extend the package or review the calendar.` : aviso}
        </p>
      )}

      {/* La acción principal, sola y explicada: con salón, todo lo de las clases ocurre allí. */}
      {p.salon_id && onVerSalon && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-50 px-5 py-4">
          <div>
            <p className="font-semibold text-slate-900">Classes and attendance</p>
            <p className="text-sm text-slate-600">Schedule and record every class in the classroom. Hours are deducted automatically.</p>
          </div>
          <Button onClick={() => onVerSalon(p.salon_id)}>
            <Icon name="calendar" className="h-4 w-4" /> Open classroom
          </Button>
        </div>
      )}

      <Horas p={p} />

      {puede && (
        <div className="mb-6 flex flex-wrap gap-2">
          {!p.salon_id && catalogo && (
            <Button onClick={() => setModal({ tipo: 'salon' })}>
              <Icon name="plus" className="h-4 w-4" /> Create classroom
            </Button>
          )}
          <Button variant="secondary" onClick={() => onRenovar(p)}>
            <Icon name="plus" className="h-4 w-4" /> Buy more hours
          </Button>
          <Button variant="secondary" onClick={() => setModal({ tipo: 'ajuste' })}>
            <Icon name="pencil" className="h-4 w-4" /> Extend or adjust
          </Button>
          <Button variant="secondary" onClick={() => setModal({ tipo: 'docente' })}>
            <Icon name="switch" className="h-4 w-4" /> Change teacher
          </Button>
        </div>
      )}

      {p.salon_id && !cerrado && <AlumnosPaquete paquete={p} servicio={servicio} alumnos={alumnos} puedeEditar={puedeEditar} onVerAlumno={onVerAlumno} onCambio={onCambio} />}

      {/* Con salón, las clases se programan y registran solo en el salón («Open classroom»): aquí no se muestran, salvo las antiguas que queden. */}
      {(!p.salon_id || detalle.clases.length > 0) && (
      <div className="mt-4">
        <Card>
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Classes</h2>
            {puede && !p.salon_id && (
              <Button variant="ghost" className="px-2 py-1" onClick={() => setModal({ tipo: 'clase' })}>
                <Icon name="plus" className="h-4 w-4" /> Schedule class
              </Button>
            )}
          </div>
          {detalle.clases.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-500">No classes scheduled yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {detalle.clases.map((c) => {
                const ec = estadoClase[c.estado]
                return (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {formatFecha(c.fecha)} · {hora(c.hora_inicio)}–{hora(c.hora_fin)}{' '}
                        <span className="font-normal text-slate-500">({minutosTexto(c.minutos)})</span>
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <Badge color={ec.color}>{ec.label}</Badge>
                        {c.cancelacion === 'tardia' && <span>Late cancellation with deduction</span>}
                        {c.docente_id && docente(c.docente_id) && <span>{docente(c.docente_id)}</span>}
                        {c.nota && <span>{c.nota}</span>}
                      </p>
                    </div>
                    {puede && (
                      <div className="flex flex-wrap gap-1">
                        {c.estado === 'programada' && (
                          <>
                            {!p.salon_id && (
                              <Button className="px-3 py-1" disabled={Boolean(ocupado)} onClick={() => ejecutar(c.id, () => servicio.marcarDictada(c.id))}>
                                {ocupado === c.id ? 'Confirming…' : 'Confirm taught'}
                              </Button>
                            )}
                            <Button variant="ghost" className="px-2 py-1" onClick={() => setModal({ tipo: 'clase', clase: c })}>
                              Reschedule
                            </Button>
                            <Button variant="ghost" className="px-2 py-1" onClick={() => setModal({ tipo: 'cancelar', clase: c })}>
                              Cancel
                            </Button>
                          </>
                        )}
                        {c.estado === 'dictada' && (
                          <Button variant="ghost" className="px-2 py-1" onClick={() => setModal({ tipo: 'corregir', clase: c })}>
                            Correct
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

      </div>
      )}

      <Card className="mt-4">
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-4 text-sm font-semibold text-slate-900">
            <span className="inline-flex items-center gap-2">
              <Icon name="list" className="h-4 w-4 text-slate-400" /> Hour history
              <span className="font-normal text-slate-500">({detalle.movimientos.length})</span>
            </span>
            <Icon name="down" className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-180" />
          </summary>
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {detalle.movimientos.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">{tipoMovimiento[m.tipo]}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(m.created_at).toLocaleString('en-GB', { timeZone: 'America/Lima', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    {m.motivo && ` · ${m.motivo}`}
                  </p>
                </div>
                <span className={`shrink-0 font-semibold tabular-nums ${m.minutos < 0 ? 'text-peach-700' : 'text-brand-700'}`}>
                  {m.minutos > 0 ? '+' : ''}
                  {minutosTexto(m.minutos)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      </Card>

      {puedeEditar && (
        <div className="mt-8 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
          {!cerrado && (
            <button type="button" onClick={() => setModal({ tipo: 'anular' })} className="rounded-full px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-700">
              Void package
            </button>
          )}
          <button type="button" onClick={() => setModal({ tipo: 'eliminar' })} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-700">
            <Icon name="trash" className="h-3.5 w-3.5" /> Delete package
          </button>
        </div>
      )}

      {modal?.tipo === 'clase' && (
        <ClaseForm
          paquete={p}
          clase={modal.clase}
          docentes={docentes}
          onClose={() => setModal(null)}
          onSave={(v) => enModal(() => (modal.clase ? servicio.reprogramarClase(modal.clase.id, v) : servicio.programarClase(p.id, v)))}
        />
      )}
      {modal?.tipo === 'docente' && (
        <DocentePaqueteModal
          actualId={p.docente_id}
          docentes={docentes}
          onClose={() => setModal(null)}
          onSave={(id) => enModal(() => servicio.asignarDocentePaquete(p.id, id))}
        />
      )}
      {modal?.tipo === 'cancelar' && (
        <CancelarClaseModal clase={modal.clase} onClose={() => setModal(null)} onConfirm={(v) => enModal(() => servicio.cancelarClase(modal.clase.id, v))} />
      )}
      {modal?.tipo === 'salon' && (
        <CrearSalonPaqueteModal
          paquete={p}
          niveles={niveles ?? []}
          catalogo={catalogo}
          onClose={() => setModal(null)}
          onSave={async (v) => {
            await servicio.crearSalonDePaquete(p.id, v)
            await Promise.all([cargar(), onCambio(), onSalonCreado?.()])
            setModal(null)
          }}
        />
      )}
      {modal?.tipo === 'ajuste' && <AjusteForm onClose={() => setModal(null)} onSave={(v) => enModal(() => servicio.ajustarPaquete(p.id, v))} />}
      {modal?.tipo === 'corregir' && (
        <MotivoModal
          titulo="Correct a taught class"
          texto={`${minutosTexto(modal.clase.minutos)} will be returned to the package and the class will go back to scheduled. The original movement is kept in the history.`}
          confirmar="Correct"
          onClose={() => setModal(null)}
          onConfirm={(motivo) => enModal(() => servicio.corregirClase(modal.clase.id, motivo))}
        />
      )}
      {modal?.tipo === 'eliminar' && (
        <Modal title="Delete package" onClose={() => setModal(null)}>
          <div className="space-y-4">
            <p className="text-sm text-slate-700">
              The package of <strong>{p.alumno}</strong> will be deleted with its whole history (hours, classes and movements). This cannot be undone.
            </p>
            {p.salon_id && (
              <p className="rounded-lg bg-peach-50 px-3 py-2 text-sm text-peach-700">
                Its private classroom will also be deleted (or closed as Finished if it has exercises or archived history). The teacher&apos;s schedule is freed.
              </p>
            )}
            {!p.salon_id && <p className="text-sm text-slate-500">Its scheduled classes are removed, so the teacher&apos;s schedule is freed.</p>}
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button>
              <Button
                disabled={ocupado === 'eliminar'}
                onClick={async () => {
                  setOcupado('eliminar')
                  setError('')
                  try {
                    await servicio.eliminarPaquete(p.id)
                    await Promise.all([onCambio(), onSalonCreado?.()])
                    onVolver()
                  } catch (e) {
                    setError(e.message)
                    setOcupado(null)
                  }
                }}
              >
                {ocupado === 'eliminar' ? 'Deleting…' : 'Delete package'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {modal?.tipo === 'anular' && (
        <MotivoModal
          titulo="Void package"
          texto="The package will be voided, with no new classes. Its history is kept."
          confirmar="Void package"
          onClose={() => setModal(null)}
          onConfirm={(motivo) => enModal(() => servicio.anularPaquete(p.id, motivo))}
        />
      )}
    </>
  )
}
