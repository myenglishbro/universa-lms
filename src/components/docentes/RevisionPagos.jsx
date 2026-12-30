import { useCallback, useState } from 'react'
import useCarga from '../../hooks/useCarga'
import { etiquetaPeriodo, fmtMinutos, fmtSoles, hoyLima, moverPeriodo } from '../../lib/horasDocentes'
import { agruparRevision, carita, controles, correoPendientes, detalleNota, ETIQUETA_ESTADO, fechaCorta, nombreProyecto, notasCalculables, notasDocente, periodoARevisar, reporteRevisionHtml, sumarDias, sustituciones } from '../../lib/revisionPagos'
import { construirExcelRevision, nombreExcelRevision } from '../../lib/revisionPagosExcel'
import * as servicioReal from '../../services/horas'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import Card from '../ui/Card'
import Field, { inputClass } from '../ui/Field'
import Icon from '../ui/Icon'
import Modal from '../ui/Modal'

const COLOR_ESTADO = { listo: 'brand', revisar: 'peach', solicitar: 'peach', esperando: 'slate', vencido: 'rose' }
const VACIO = { cursos: [], revisiones: [], faltas: [] }

function Control({ k, children }) {
  if (k.estado === 'na') {
    return (
      <>
        <span className={k.texto === '—' ? 'text-slate-300' : 'text-xs text-slate-500'}>{k.texto}</span>
        {children}
      </>
    )
  }
  const ok = k.estado === 'ok'
  const color = ok ? 'bg-emerald-50 text-emerald-700' : k.estado === 'revisar' ? 'bg-brand-100 text-brand-700' : 'bg-peach-100 text-peach-700'
  return (
    <>
      <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${color}`}>
        {ok && <Icon name="check" className="h-3 w-3" />}
        {k.texto}
      </span>
      {k.fechas && <span className="mt-1 block max-w-36 text-xs text-slate-600">{k.fechas.map(fechaCorta).join(', ')}</span>}
      {children}
    </>
  )
}

// Carita con el porcentaje cumplido a la fecha.
function Avance({ avance, grande = false }) {
  const a = carita(avance)
  if (!a) return null
  const color = a.pct === 100 ? 'bg-emerald-500' : a.pct >= 75 ? 'bg-brand-500' : a.pct >= 50 ? 'bg-peach-500' : 'bg-rose-500'
  return (
    <span className="flex items-center gap-2" title={`${avance.hechas} of ${avance.total} items done to date`}>
      <span className={grande ? 'text-3xl' : 'text-lg'} aria-hidden="true">{a.cara}</span>
      <span>
        <span className="block whitespace-nowrap text-xs font-semibold tabular-nums text-slate-700">
          {a.pct}% <span className="font-normal text-slate-500">· {a.texto}</span>
        </span>
        <span className={`mt-0.5 block h-1.5 overflow-hidden rounded-full bg-slate-100 ${grande ? 'w-36' : 'w-24'}`}>
          <span className={`block h-full ${color}`} style={{ width: `${a.pct}%` }} />
        </span>
      </span>
    </span>
  )
}

// Observaciones y estado de los materiales de un curso.
function EditarCurso({ curso, onClose, onGuardar }) {
  const [obs, setObs] = useState(curso.observaciones ?? '')
  const [materiales, setMateriales] = useState(curso.materiales_manual == null ? '' : String(curso.materiales_manual))
  const [notas, setNotas] = useState(curso.notas_manual == null ? '' : String(curso.notas_manual))
  const [guardando, setGuardando] = useState(false)
  const [falla, setFalla] = useState('')
  const aValor = (v) => (v === '' ? null : v === 'true')
  const guardar = async () => {
    setGuardando(true)
    setFalla('')
    try {
      await onGuardar(obs, aValor(materiales), aValor(notas))
      onClose()
    } catch (e) {
      setFalla(e.message)
      setGuardando(false)
    }
  }
  return (
    <Modal title="Course notes" subtitulo={`${curso.curso} · ${curso.docente}`} onClose={onClose}>
      <div className="space-y-4">
        {curso.tipo === 'salon' && (
          <label className="block text-sm font-medium text-slate-700">
            Project materials (PPT or PDF in Resources)
            <select value={materiales} onChange={(e) => setMateriales(e.target.value)} className={`${inputClass} mt-1 w-full`}>
              <option value="">Not reviewed yet</option>
              <option value="true">Complete</option>
              <option value="false">Pending (include in the email)</option>
            </select>
            {[curso.proyectos.actual, curso.proyectos.siguiente].filter(Boolean).map((x) => (
              <span key={x.numero} className="mt-1 block text-xs font-normal text-slate-500">Estimated date of {nombreProyecto(x)}</span>
            ))}
          </label>
        )}
        {curso.tipo === 'salon' && curso.notas && !notasCalculables(curso) && (
          <label className="block text-sm font-medium text-slate-700">
            Grades (they cannot be checked automatically for this course)
            <select value={notas} onChange={(e) => setNotas(e.target.value)} className={`${inputClass} mt-1 w-full`}>
              <option value="">Not reviewed yet</option>
              <option value="true">Complete</option>
              <option value="false">Pending (include in the email)</option>
            </select>
          </label>
        )}
        <Field label="Observations" value={obs} onChange={(e) => setObs(e.target.value)} maxLength={600} placeholder="E.g. Audio missing in the recording of Dec 10" />
        {falla && <p role="alert" className="text-sm text-rose-700">{falla}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="button" onClick={guardar} disabled={guardando}>{guardando ? 'Saving…' : 'Save'}</Button>
        </div>
      </div>
    </Modal>
  )
}

// Fecha límite, descuento de la segunda revisión y correo listo para enviar.
function Seguimiento({ docente, periodo, onClose, onGuardar }) {
  const r = docente.revision
  const vencido = docente.estado === 'vencido'
  const [limite, setLimite] = useState(r?.fecha_limite ?? sumarDias(hoyLima(), 3))
  const [nueva, setNueva] = useState(r?.fecha_nueva ?? (vencido ? sumarDias(hoyLima(), 3) : ''))
  const [descuento, setDescuento] = useState(String(Number(r?.descuento_pct) || ''))
  const [guardando, setGuardando] = useState(false)
  const [falla, setFalla] = useState('')
  const [copiado, setCopiado] = useState(false)
  const pct = Number(descuento) || 0
  const valido = !!limite && pct >= 0 && pct <= 100 && (!nueva || nueva >= limite)
  const { asunto, cuerpo } = correoPendientes(docente, periodo, { limite: nueva || limite || hoyLima(), descuento: pct })

  const guardar = async (solicitado, cerrar) => {
    setGuardando(true)
    setFalla('')
    try {
      await onGuardar(solicitado, limite, nueva || null, pct)
      if (cerrar) onClose()
    } catch (e) {
      setFalla(e.message)
    } finally {
      setGuardando(false)
    }
  }
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(`${asunto}\n\n${cuerpo}`)
      setCopiado(true)
    } catch {
      setFalla('Could not copy: select the text and copy it manually.')
    }
  }
  return (
    <Modal title="Follow up with the teacher" subtitulo={`${docente.docente} · ${etiquetaPeriodo(periodo)}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Deadline" type="date" value={limite} onChange={(e) => setLimite(e.target.value)} />
          <Field label="New deadline (2nd review)" type="date" value={nueva} min={limite} onChange={(e) => setNueva(e.target.value)} />
          <Field label="Discount %" type="number" min={0} max={100} step="0.5" value={descuento} onChange={(e) => setDescuento(e.target.value)} placeholder="0" />
        </div>
        <p className="text-xs text-slate-500">The discount applies only to the courses that still have pending items; it disappears from a course once it is complete.</p>
        {docente.pendientes > 0 && (
          <div>
            <p className="text-sm font-medium text-slate-700">Email {docente.correo ? `to ${docente.correo}` : '(this teacher has no email on file)'}</p>
            <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3 font-sans text-xs text-slate-700">{`${asunto}\n\n${cuerpo}`}</pre>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={copiar}>
                <Icon name="copy" className="h-4 w-4" /> {copiado ? 'Copied' : 'Copy email'}
              </Button>
              {docente.correo && (
                <a className="inline-flex items-center rounded-full border border-brand-200 px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50" href={`mailto:${docente.correo}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`}>
                  Open in mail app
                </a>
              )}
            </div>
          </div>
        )}
        {falla && <p role="alert" className="text-sm text-rose-700">{falla}</p>}
        <div className="flex flex-wrap justify-between gap-2">
          {r?.solicitado_at ? (
            <Button type="button" variant="ghost" onClick={() => guardar(false, true)} disabled={guardando || !valido}>Mark as not requested</Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Close</Button>
            <Button type="button" onClick={() => guardar(true, true)} disabled={guardando || !valido}>
              {guardando ? 'Saving…' : r?.solicitado_at ? 'Save changes' : 'Mark as requested'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

// Comentario general del docente: sale en el reporte para pagos (no en el correo).
function Comentario({ d, onGuardar }) {
  const guardado = d.revision?.comentario ?? ''
  const [texto, setTexto] = useState(null) // null = sin editar
  const [guardando, setGuardando] = useState(false)
  const [falla, setFalla] = useState('')
  const guardar = async () => {
    setGuardando(true)
    setFalla('')
    try {
      await onGuardar(texto.trim())
      setTexto(null)
    } catch (e) {
      setFalla(e.message)
    } finally {
      setGuardando(false)
    }
  }
  if (texto === null) {
    return (
      <div className="flex flex-wrap items-start gap-2 border-t border-slate-100 px-4 py-2 text-sm">
        {guardado && <p className="min-w-0 flex-1 whitespace-pre-wrap text-slate-700"><span className="font-semibold">Comment:</span> {guardado}</p>}
        <button type="button" onClick={() => setTexto(guardado)} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
          <Icon name="pencil" className="h-3.5 w-3.5" /> {guardado ? 'Edit' : 'Add comment to the report'}
        </button>
      </div>
    )
  }
  return (
    <div className="space-y-2 border-t border-slate-100 px-4 py-3">
      <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={1000} autoFocus aria-label={`Comment about ${d.docente}`} placeholder="E.g. Payment agreed after uploading the recordings on Dec 30" className={`${inputClass} h-auto w-full py-2`} />
      {falla && <p role="alert" className="text-sm text-rose-700">{falla}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setTexto(null)}>Cancel</Button>
        <Button type="button" onClick={guardar} disabled={guardando}>{guardando ? 'Saving…' : 'Save comment'}</Button>
      </div>
    </div>
  )
}

function Docente({ d, onSeguimiento, onEditar, onComentar }) {
  const porRevisar = d.cursos.find((c) => c.avance.porRevisar)
  return (
    <Card className="overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div>
          <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
            {d.docente}
            <Badge color={COLOR_ESTADO[d.estado]}>{ETIQUETA_ESTADO[d.estado]}</Badge>
            {d.estado !== 'listo' && d.limite && <span className="text-xs font-normal text-slate-500">due {fechaCorta(d.limite)}</span>}
          </p>
          {d.faltas.length > 0 && <p className="mt-0.5 text-xs text-rose-700">Absences: {d.faltas.map((f) => `${fechaCorta(f.fecha)} ${f.nombre}`).join('; ')}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Avance avance={d.avance} grande />
          <p className="text-right">
            <span className="block text-lg font-bold tabular-nums text-brand-700">{fmtSoles(d.neto)}</span>
            {d.descuento > 0 && <span className="block text-xs tabular-nums text-rose-700">− {fmtSoles(d.descuento)} discount</span>}
          </p>
          <Button type="button" variant={d.estado === 'solicitar' || d.estado === 'vencido' || d.estado === 'revisar' ? 'primary' : 'secondary'} onClick={() => (d.estado === 'revisar' ? onEditar(porRevisar) : onSeguimiento(d.docente_id))}>
            {d.estado === 'solicitar' ? 'Request by email' : d.estado === 'revisar' ? 'Review' : 'Follow up'}
          </Button>
        </div>
      </header>
      <Comentario d={d} onGuardar={onComentar} />
      <div className="overflow-x-auto border-t border-slate-100">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2">Course</th>
              <th className="px-2 py-2">Videos</th>
              <th className="px-2 py-2">Grades</th>
              <th className="px-2 py-2">Materials</th>
              <th className="px-2 py-2">Attendance</th>
              <th className="px-2 py-2">Substitution</th>
              <th className="px-2 py-2">Teacher record and observations</th>
              <th className="px-2 py-2 text-right">Amount</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {d.cursos.map((c) => {
              const k = controles(c)
              const registro = notasDocente(c)
              return (
                <tr key={c.grupo_id} className="align-top">
                  <td className="px-4 py-2">
                    <span className="font-medium text-slate-900">{c.curso}</span>
                    <span className="block text-xs text-slate-500">{fmtMinutos(c.minutos)}</span>
                    <span className="mt-1 block"><Avance avance={c.avance} /></span>
                  </td>
                  <td className="px-2 py-2"><Control k={k.video} /></td>
                  <td className="px-2 py-2">
                    <Control k={k.notas} />
                    {c.notas_debidas.map((n) => <span key={n.nombre} className="mt-1 block max-w-48 text-xs text-slate-600">{n.nombre}: {detalleNota(n)}</span>)}
                    {c.proxima && <span className="mt-1 block max-w-48 text-xs text-slate-400">Next: {c.proxima.nombre}, {fechaCorta(c.proxima.fecha)}</span>}
                  </td>
                  <td className="px-2 py-2">
                    <Control k={k.materiales}>
                      {c.proyectos.actual && <span className="mt-1 block whitespace-nowrap text-xs text-slate-600">{nombreProyecto(c.proyectos.actual)}</span>}
                      {c.proyectos.siguiente && <span className="mt-1 block whitespace-nowrap text-xs text-slate-400">Next: {nombreProyecto(c.proyectos.siguiente)}</span>}
                    </Control>
                  </td>
                  <td className="px-2 py-2"><Control k={k.asistencia} /></td>
                  <td className="max-w-56 px-2 py-2 text-xs text-slate-600">
                    {sustituciones(c).map((s) => <span key={s} className="block font-medium text-brand-700">{s}</span>)}
                    {!c.reemplazado.length && !c.cubrio.length && <span className="text-slate-300">—</span>}
                  </td>
                  <td className="max-w-72 px-2 py-2 text-xs text-slate-600">
                    {registro.map((n) => <span key={n} className="block">{n}</span>)}
                    {c.observaciones && <span className="block italic">{c.observaciones}</span>}
                    {!registro.length && !c.observaciones && <span className="text-slate-300">—</span>}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">
                    <span className={c.descuento ? 'block text-xs text-slate-400 line-through' : 'font-semibold text-slate-700'}>{fmtSoles(c.monto)}</span>
                    {c.descuento > 0 && <span className="font-semibold text-rose-700">{fmtSoles(c.neto)}</span>}
                  </td>
                  <td className="px-2 py-2">
                    <button type="button" onClick={() => onEditar(c)} className="rounded-md p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-700" aria-label={`Notes of ${c.curso}`} title="Observations and materials">
                      <Icon name="pencil" className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

// Revisión previa al pago: qué le falta a cada docente por curso, seguimiento por correo y reporte para el área de pagos.
export default function RevisionPagos({ servicio = servicioReal }) {
  const [periodo, setPeriodo] = useState(() => periodoARevisar(hoyLima()))
  const cargar = useCallback(async () => {
    const datos = await servicio.revisionPagos(periodo.desde, periodo.hasta)
    const salones = [...new Set(datos.cursos.filter((c) => c.tipo === 'salon').map((c) => c.grupo_id))]
    // Si el temario de un salón no se puede leer, sus notas quedan «Check manually».
    const temarios = await Promise.all(salones.map(async (id) => [id, await servicio.temarioSalon(id).catch(() => null)]))
    return { ...datos, temarios: Object.fromEntries(temarios) }
  }, [servicio, periodo])
  const carga = useCarga(cargar, VACIO)
  const [filtro, setFiltro] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [siguiendo, setSiguiendo] = useState(null) // docente_id
  const [editando, setEditando] = useState(null)
  const [falla, setFalla] = useState('')
  const [exportando, setExportando] = useState(false)

  const docentes = agruparRevision(carga.datos ?? VACIO, hoyLima(), carga.datos?.temarios)
  const texto = busqueda.trim().toLowerCase()
  const visibles = docentes.filter((d) => (!filtro || d.estado === filtro) && (!texto || d.docente.toLowerCase().includes(texto)))
  const suma = (k) => docentes.reduce((a, d) => a + d[k], 0)
  const seguido = docentes.find((d) => d.docente_id === siguiendo)

  const imprimir = () => {
    const ventana = window.open('', '_blank')
    if (!ventana) return setFalla('Allow pop-ups to open the report.')
    setFalla('')
    ventana.document.write(reporteRevisionHtml(visibles, periodo))
    ventana.document.close()
    ventana.focus()
    ventana.print()
  }

  // Excel con los mismos docentes que se ven (respeta búsqueda y estado), igual que el reporte para imprimir.
  const descargarExcel = async () => {
    setExportando(true)
    setFalla('')
    try {
      const url = URL.createObjectURL(await construirExcelRevision(visibles, periodo))
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = nombreExcelRevision(periodo)
      enlace.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (e) {
      setFalla(`Could not create the Excel file: ${e.message}`)
    } finally {
      setExportando(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex h-10 items-center rounded-full border border-brand-200 bg-white">
          <button type="button" onClick={() => setPeriodo(moverPeriodo(periodo, -1))} className="rounded-full p-2 text-slate-500 hover:text-brand-700" aria-label="Previous period">
            <Icon name="back" className="h-4 w-4" />
          </button>
          <span className="min-w-44 px-2 text-center text-sm font-semibold text-slate-900">{etiquetaPeriodo(periodo)}</span>
          <button type="button" onClick={() => setPeriodo(moverPeriodo(periodo, 1))} className="rounded-full p-2 text-slate-500 hover:text-brand-700" aria-label="Next period">
            <Icon name="back" className="h-4 w-4 rotate-180" />
          </button>
        </div>
        <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Search teacher…" aria-label="Search teacher" className="h-10 w-48 rounded-xl border border-slate-200 bg-white px-3 text-sm text-ink" />
        <select value={filtro} onChange={(e) => setFiltro(e.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-ink" aria-label="Status">
          <option value="">All statuses</option>
          {Object.entries(ETIQUETA_ESTADO).map(([id, nombre]) => (
            <option key={id} value={id}>{nombre} ({docentes.filter((d) => d.estado === id).length})</option>
          ))}
        </select>
        <Button type="button" variant="secondary" onClick={carga.recargar}>Review again</Button>
        <Button type="button" className="ml-auto" onClick={imprimir} disabled={!visibles.length}>
          <Icon name="copy" className="h-4 w-4" /> Report for payments (PDF)
        </Button>
        <Button type="button" variant="secondary" onClick={descargarExcel} disabled={exportando || carga.cargando || !visibles.length}>
          <Icon name="doc" className="h-4 w-4" /> {exportando ? 'Preparing…' : 'Excel for payments'}
        </Button>
      </div>
      {falla && <p className="text-sm text-rose-700">{falla}</p>}

      {carga.error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">Could not load the review: {carga.error}</p>
      ) : carga.cargando ? (
        <p className="px-4 py-8 text-center text-sm text-slate-500">Loading…</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-brand-700 p-4 text-white shadow-sm">
              <p className="text-xs font-medium text-brand-100">To pay</p>
              <p className="mt-1 text-3xl font-bold tabular-nums">{fmtSoles(suma('neto'))}</p>
              <p className="mt-0.5 text-xs text-brand-100">{suma('descuento') > 0 ? `${fmtSoles(suma('descuento'))} in discounts` : 'No discounts applied'}</p>
            </div>
            <Card className="p-4">
              <p className="text-xs font-medium text-slate-500">Ready to pay</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{docentes.filter((d) => d.estado === 'listo').length} of {docentes.length} teachers</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-slate-500">Pending items</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-peach-700">{suma('pendientes')}</p>
              <p className="mt-0.5 text-xs text-slate-500">{docentes.filter((d) => d.estado === 'solicitar').length} teacher(s) not yet asked</p>
            </Card>
          </div>
          {visibles.length === 0 ? (
            <Card className="px-4 py-8 text-center text-sm text-slate-500">{docentes.length ? 'No teacher matches the filters.' : 'There are no classes in this period.'}</Card>
          ) : (
            visibles.map((d) => <Docente
                key={`${periodo.desde}-${d.docente_id}`}
                d={d}
                onSeguimiento={setSiguiendo}
                onEditar={setEditando}
                onComentar={async (texto) => {
                  await servicio.guardarComentarioPago(d.docente_id, periodo.desde, texto)
                  await carga.recargar()
                }}
              />)
          )}
        </>
      )}

      {seguido && (
        <Seguimiento
          docente={seguido}
          periodo={periodo}
          onClose={() => setSiguiendo(null)}
          onGuardar={async (solicitado, limite, nueva, pct) => {
            await servicio.guardarRevisionPago(seguido.docente_id, periodo.desde, solicitado, limite, nueva, pct)
            await carga.recargar()
          }}
        />
      )}
      {editando && (
        <EditarCurso
          curso={editando}
          onClose={() => setEditando(null)}
          onGuardar={async (obs, materiales, notas) => {
            await servicio.guardarRevisionCurso(editando.docente_id, periodo.desde, editando.grupo_id, obs, materiales, notas)
            await carga.recargar()
          }}
        />
      )}
    </div>
  )
}
