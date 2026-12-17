import { useEffect, useState } from 'react'
import AccesosModal from '../components/estudiantes/AccesosModal'
import EstudianteForm from '../components/estudiantes/EstudianteForm'
import ImportarEstudiantesModal from '../components/estudiantes/ImportarEstudiantesModal'
import CambiarSalonModal from '../components/estudiantes/CambiarSalonModal'
import MotivoModal from '../components/paquetes/MotivoModal'
import CuentaAcceso from '../components/portal/CuentaAcceso'
import AsistenciaAlumno from '../components/seguimiento/AsistenciaAlumno'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import { inputClass } from '../components/ui/Field'
import Icon from '../components/ui/Icon'
import PageHeader from '../components/ui/PageHeader'
import { claveDeEstudiante } from '../lib/clave'
import { calcularEdad, etiquetaGenero, etiquetaTipoDocumento } from '../lib/estudiantes'
import { SIN_MATRICULA, coincideTexto, matriculasDeAlumno } from '../lib/matriculas'
import { estadoPaquete, minutosTexto } from '../lib/paquetes'
import { formatFecha } from '../lib/salones'
import * as servicioReal from '../services/personas'

// Iniciales para el círculo de cada estudiante.
const iniciales = (nombre) => String(nombre ?? '').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase()

const FILTROS = [
  ['activos', 'Active', 'users'],
  [SIN_MATRICULA, 'No classroom', 'alert'],
  ['inactivos', 'Inactive', 'eyeoff'],
  ['todos', 'All', 'list'],
]

const POR_PAGINA = 8

// Estudiantes (tabla alumnos): búsqueda, alta/edición y ficha con sus salones y paquetes privados.
export default function Estudiantes({ data, salones, paquetes, puedeEditar, estudianteInicialId = null, onVerSalon, onVerPaquete, onCambio, servicio = servicioReal }) {
  const { estudiantes, matriculas, cargando, error } = data
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState('activos')
  const [detalleId, setDetalleId] = useState(estudianteInicialId)
  const [form, setForm] = useState(null) // { estudiante } (null = nuevo)
  const [modal, setModal] = useState(null)
  const [importando, setImportando] = useState(false)
  const [accesos, setAccesos] = useState(false)
  const [pagina, setPagina] = useState(0)

  const salonDe = (id) => salones.find((s) => s.id === id)
  const activasDe = (id) => matriculasDeAlumno(matriculas, id).filter((m) => m.estado === 'activa')

  const enFiltro = (e, f) => f === 'todos' || (f === 'activos' && e.activo) || (f === 'inactivos' && !e.activo) || (f === SIN_MATRICULA && e.activo && activasDe(e.id).length === 0)
  const visibles = estudiantes.filter((e) => coincideTexto(e, busqueda) && enFiltro(e, filtro))
  const paginas = Math.max(1, Math.ceil(visibles.length / POR_PAGINA))
  const actual = Math.min(pagina, paginas - 1) // si la lista se achica, no queda una página vacía
  const enPagina = visibles.slice(actual * POR_PAGINA, (actual + 1) * POR_PAGINA)
  const detalle = estudiantes.find((e) => e.id === detalleId)

  // Acceso de MaskPark: solo lo puede leer un administrador; la contraseña no se muestra hasta pedirlo.
  const [plataforma, setPlataforma] = useState(null)
  const [verClave, setVerClave] = useState(false)
  useEffect(() => {
    setPlataforma(null)
    setVerClave(false)
    if (!detalleId || !puedeEditar) return undefined
    let vigente = true
    servicio
      .plataformaEstudiante(detalleId)
      .then((p) => vigente && setPlataforma(p))
      .catch(() => {})
    return () => {
      vigente = false
    }
  }, [detalleId, puedeEditar, servicio])

  const guardar = async (v) => {
    const id = await servicio.guardarEstudiante(form.estudiante?.id ?? null, v)
    await onCambio()
    setForm(null)
    if (!form.estudiante) setDetalleId(id)
  }
  const enModal = async (fn) => {
    await fn()
    await onCambio()
    setModal(null)
  }

  const misPaquetes = detalle ? paquetes.filter((p) => p.alumno_id === detalle.id) : []
  const matDetalle = detalle ? matriculasDeAlumno(matriculas, detalle.id) : []
  const activas = matDetalle.filter((m) => m.estado === 'activa')
  const historial = matDetalle.filter((m) => m.estado === 'retirada')

  return (
    <>
      {detalle ? (
        <>
          <button onClick={() => setDetalleId(null)} className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
            <Icon name="back" className="h-4 w-4" /> Back to students
          </button>
          <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
            <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold text-slate-900">
              {detalle.nombre} {!detalle.activo && <Badge color="slate">Inactive</Badge>}
            </h1>
            {puedeEditar && (
              <Button variant="secondary" onClick={() => setForm({ estudiante: detalle })}>
                Edit
              </Button>
            )}
          </div>

          <Card className="p-6">
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs uppercase text-slate-500">Document</dt>
                <dd className="text-sm text-slate-900">{detalle.tipo_documento ? `${etiquetaTipoDocumento(detalle.tipo_documento)} · ${detalle.numero_documento}` : '—'}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-slate-500">Date of birth</dt>
                <dd className="text-sm text-slate-900">
                  {detalle.fecha_nacimiento ? `${formatFecha(detalle.fecha_nacimiento)} · ${calcularEdad(detalle.fecha_nacimiento)} years old` : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-slate-500">Nationality · Gender</dt>
                <dd className="text-sm text-slate-900">{[detalle.pais_nacionalidad, etiquetaGenero(detalle.genero)].filter(Boolean).join(' · ') || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-slate-500">Mobile</dt>
                <dd className="text-sm text-slate-900">{detalle.telefono || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-slate-500">Email</dt>
                <dd className="text-sm text-slate-900">{detalle.correo || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-slate-500">Notes</dt>
                <dd className="whitespace-pre-line text-sm text-slate-900">{detalle.notas || '—'}</dd>
              </div>
              {puedeEditar && plataforma && (
                <div className="sm:col-span-3">
                  <dt className="text-xs uppercase text-slate-500">SPARK access</dt>
                  <dd className="text-sm text-slate-900">
                    Username: <span className="font-medium">{plataforma.usuario}</span>
                    {plataforma.clave && (
                      <>
                        {' · '}Password: <span className="font-mono">{verClave ? plataforma.clave : '••••••••'}</span>{' '}
                        <button type="button" onClick={() => setVerClave((x) => !x)} className="text-xs text-brand-700 hover:underline">
                          {verClave ? 'Hide' : 'Show'}
                        </button>
                      </>
                    )}
                  </dd>
                </div>
              )}
            </dl>
          </Card>

          <AsistenciaAlumno alumnoId={detalle.id} />

          {puedeEditar && <CuentaAcceso key={detalle.id} rol="estudiante" persona={detalle.id} nombre={detalle.nombre} correoSugerido={detalle.correo ?? ''} claveSugerida={claveDeEstudiante(detalle)} />}

          <Card className="mt-6 p-6">
            <h2 className="mb-3 text-base font-semibold text-slate-900">Group classrooms</h2>
            {activas.length === 0 ? (
              <p className="text-sm text-slate-400">Not enrolled in any classroom. Enroll them from a classroom's detail page.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {activas.map((m) => {
                  const s = salonDe(m.salon_id)
                  return (
                    <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div>
                        <button type="button" className="text-sm font-medium text-slate-900 hover:text-brand-700" onClick={() => onVerSalon(m.salon_id)}>
                          {s?.nombre ?? 'Classroom'}
                        </button>
                        <p className="text-xs text-slate-500">
                          {s?.nivel || 'No level assigned'} · {s?.docente || 'No teacher'} · since {formatFecha(m.fecha_inicio)}
                        </p>
                      </div>
                      {puedeEditar && (
                        <div className="flex gap-1">
                          <Button variant="ghost" className="px-2 py-1" onClick={() => setModal({ tipo: 'cambiar', m })}>
                            Move to another classroom
                          </Button>
                          <Button variant="ghost" className="px-2 py-1" onClick={() => setModal({ tipo: 'retirar', m })}>
                            Withdraw
                          </Button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            {historial.length > 0 && (
              <details className="mt-3 border-t border-slate-100 pt-3">
                <summary className="cursor-pointer text-sm text-slate-600">Classroom history ({historial.length})</summary>
                <ul className="mt-2 space-y-1 text-xs text-slate-500">
                  {historial.map((m) => (
                    <li key={m.id}>
                      {salonDe(m.salon_id)?.nombre ?? 'Classroom'} · {formatFecha(m.fecha_inicio)} → {formatFecha(m.fecha_fin)}
                      {m.motivo_retiro && ` · ${m.motivo_retiro}`}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </Card>

          <Card className="mt-6 p-6">
            <h2 className="mb-3 text-base font-semibold text-slate-900">Hour packages (private classes)</h2>
            {misPaquetes.length === 0 ? (
              <p className="text-sm text-slate-400">No private packages. They are created under “Hour packages”.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {misPaquetes.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div>
                      <button type="button" className="text-sm font-medium text-slate-900 hover:text-brand-700" onClick={() => onVerPaquete(p.id)}>
                        {minutosTexto(p.compradas)} purchased
                      </button>
                      <p className="text-xs text-slate-500">
                        {minutosTexto(p.disponibles)} available · {minutosTexto(p.programadas)} scheduled · {p.docente || 'No teacher'}
                      </p>
                    </div>
                    <Badge color={estadoPaquete[p.estado].color}>{estadoPaquete[p.estado].label}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      ) : (
        <>
          <PageHeader title="Students" description={cargando ? 'Loading…' : `${estudiantes.filter((e) => e.activo).length} active · ${estudiantes.length} registered`} />
          {puedeEditar && (
            <div className="mb-5 grid gap-3 sm:grid-cols-3">
              {[
                { titulo: 'New student', detalle: 'Register one person', icono: 'userplus', accion: () => setForm({ estudiante: null }), principal: true },
                { titulo: 'Create access', detalle: 'Portal sign-in for a classroom', icono: 'key', accion: () => setAccesos(true) },
                { titulo: 'Import list', detalle: 'Upload many students (JSON)', icono: 'inbox', accion: () => setImportando(true) },
              ].map((x) => (
                <button
                  key={x.titulo}
                  type="button"
                  onClick={x.accion}
                  disabled={cargando || Boolean(error)}
                  className={`group flex items-center gap-3 rounded-2xl p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md disabled:opacity-50 ${x.principal ? 'bg-gradient-to-br from-brand-600 to-brand-900 text-white' : 'border border-brand-100 bg-white hover:border-brand-500'}`}
                >
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${x.principal ? 'bg-white/20' : 'bg-brand-50 text-brand-600'}`}>
                    <Icon name={x.icono} />
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-sm font-bold ${x.principal ? '' : 'text-slate-900'}`}>{x.titulo}</span>
                    <span className={`block text-xs ${x.principal ? 'text-white/80' : 'text-slate-500'}`}>{x.detalle}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
          <Card>
            <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
              <div className="relative min-w-64 flex-1">
                <Icon name="search" className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(0) }} placeholder="Search by name, document, email or mobile" className={`${inputClass} pl-9`} />
              </div>
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter students">
                {FILTROS.map(([id, texto, icono]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={filtro === id}
                    onClick={() => { setFiltro(id); setPagina(0) }}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${filtro === id ? 'bg-brand-600 text-white' : 'bg-slate-50 text-slate-600 hover:bg-brand-50 hover:text-brand-700'}`}
                  >
                    <Icon name={icono} className="h-3.5 w-3.5" /> {texto}
                    <span className={`rounded-full px-1.5 text-[11px] ${filtro === id ? 'bg-white/25' : 'bg-white text-slate-500'}`}>{estudiantes.filter((e) => enFiltro(e, id)).length}</span>
                  </button>
                ))}
              </div>
            </div>
            {cargando ? (
              <p className="px-4 py-10 text-center text-sm text-slate-500">Loading students…</p>
            ) : error ? (
              <p className="px-4 py-10 text-center text-sm text-red-600">Could not load students: {error}</p>
            ) : visibles.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-slate-500">
                {estudiantes.length === 0 ? 'No students yet. Register the first one with “New student”.' : 'No student matches your search.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="tabla-tarjetas w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Student</th>
                      <th className="px-4 py-2.5 font-medium">Contact</th>
                      <th className="px-4 py-2.5 font-medium">Classrooms</th>
                      <th className="px-4 py-2.5 font-medium">Packages</th>
                      <th className="px-4 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {enPagina.map((e) => {
                      const sal = activasDe(e.id).map((m) => salonDe(m.salon_id)).filter(Boolean)
                      const nPaq = paquetes.filter((p) => p.alumno_id === e.id && p.estado === 'activo').length
                      return (
                        <tr key={e.id} className="group cursor-pointer transition hover:bg-brand-50/50" onClick={() => setDetalleId(e.id)}>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${e.activo ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-400'}`}>
                                {iniciales(e.nombre)}
                              </span>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900">
                                  {e.nombre} {!e.activo && <Badge color="slate">Inactive</Badge>}
                                </p>
                                {e.numero_documento ? (
                                  <p className="text-xs text-slate-400">{etiquetaTipoDocumento(e.tipo_documento)} · {e.numero_documento}</p>
                                ) : (
                                  <p className="flex items-center gap-1 text-xs font-medium text-peach-700">
                                    <Icon name="alert" className="h-3 w-3" /> No document
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td data-label="Contact" className="px-4 py-3 text-slate-600">
                            <p className="flex items-center gap-1.5">
                              <Icon name="mail" className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              {e.correo ? <span className="break-all">{e.correo.toLowerCase()}</span> : <span className="font-medium text-peach-700">No email</span>}
                            </p>
                            {e.telefono && (
                              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                                <Icon name="phone" className="h-3.5 w-3.5 shrink-0" /> {e.telefono}
                              </p>
                            )}
                          </td>
                          <td data-label="Classrooms" className="px-4 py-3">
                            {sal.length ? (
                              <div className="flex flex-col items-start gap-1">
                                {sal.map((x) => (
                                  <span key={x.id} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-700">
                                    <Icon name="building" className="h-3.5 w-3.5 shrink-0 text-brand-500" /> {x.nombre}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-lg bg-peach-50 px-2 py-1 text-xs font-medium text-peach-700">
                                <Icon name="alert" className="h-3.5 w-3.5" /> No classroom
                              </span>
                            )}
                          </td>
                          <td data-label="Packages" className="px-4 py-3">
                            {nPaq ? (
                              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">
                                <Icon name="clock" className="h-3.5 w-3.5" /> {nPaq} active
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td data-acciones className="whitespace-nowrap px-4 py-3 text-right">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 px-3 py-1 text-xs font-medium text-brand-700 group-hover:bg-brand-600 group-hover:text-white">
                              <Icon name="eye" className="h-3.5 w-3.5" /> View
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {!cargando && !error && visibles.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-sm text-slate-500">
                <span>
                  {actual * POR_PAGINA + 1}–{actual * POR_PAGINA + enPagina.length} of {visibles.length} students
                </span>
                {paginas > 1 && (
                  <div className="flex items-center gap-2">
                    <Button variant="secondary" className="px-3 py-1.5 text-xs" disabled={actual === 0} onClick={() => setPagina(actual - 1)}>
                      <Icon name="back" className="h-3.5 w-3.5" /> Previous
                    </Button>
                    <span className="text-xs">
                      Page {actual + 1} of {paginas}
                    </span>
                    <Button variant="secondary" className="px-3 py-1.5 text-xs" disabled={actual === paginas - 1} onClick={() => setPagina(actual + 1)}>
                      Next <Icon name="back" className="h-3.5 w-3.5 rotate-180" />
                    </Button>
                  </div>
                )}
              </div>
            )}
          </Card>
        </>
      )}

      {accesos && <AccesosModal estudiantes={estudiantes} matriculas={matriculas} salones={salones} onClose={() => setAccesos(false)} />}
      {importando && <ImportarEstudiantesModal estudiantes={estudiantes} salones={salones} servicio={servicio} onTerminar={onCambio} onClose={() => setImportando(false)} />}
      {form && <EstudianteForm key={form.estudiante?.id ?? 'nuevo'} estudiante={form.estudiante} onSave={guardar} onClose={() => setForm(null)} />}
      {modal?.tipo === 'retirar' && (
        <MotivoModal
          titulo="Withdraw from classroom"
          texto="The enrollment stays in the history and the seat is freed."
          confirmar="Withdraw"
          onClose={() => setModal(null)}
          onConfirm={(motivo) => enModal(() => servicio.retirarMatricula(modal.m.id, motivo))}
        />
      )}
      {modal?.tipo === 'cambiar' && (
        <CambiarSalonModal
          matricula={modal.m}
          salones={salones}
          matriculas={matriculas}
          onClose={() => setModal(null)}
          onConfirm={(salonId, motivo) => enModal(() => servicio.cambiarSalonMatricula(modal.m.id, salonId, motivo))}
        />
      )}
    </>
  )
}
