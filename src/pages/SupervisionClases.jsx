import { useCallback, useMemo, useState } from 'react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Field from '../components/ui/Field'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import useCarga from '../hooks/useCarga'
import { CRITERIOS_OBS, MIN_CRITERIOS, NIVELES_OBS, PLAZO_GRABACION_HORAS, estadoSeguimiento, faltantes, lecturaPuntaje, puntajeObservacion, resumenDocente, textoGrabacion } from '../lib/supervision'
import { formatFecha, hoyLima } from '../lib/salones'
import * as servicioReal from '../services/supervision'

const PERIODOS = [
  { dias: 7, label: 'Last 7 days' },
  { dias: 14, label: 'Last 14 days' },
  { dias: 30, label: 'Last 30 days' },
]

const restarDias = (iso, n) => {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() - n)
  return d.toISOString().slice(0, 10)
}

const Chip = ({ ok, children, titulo }) => (
  <span title={titulo} className={`inline-block rounded-full px-2 py-0.5 text-xs ${ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
    {ok ? '✓' : '✗'} {children}
  </span>
)

const COLOR_GRAB = { ok: 'bg-emerald-50 text-emerald-800', tarde: 'bg-amber-50 text-amber-800', falta: 'bg-rose-50 text-rose-800', plazo: 'bg-slate-100 text-slate-600' }
const COLOR_LECTURA = { bien: 'bg-emerald-50 text-emerald-800', medio: 'bg-amber-50 text-amber-800', bajo: 'bg-rose-50 text-rose-800', sin: 'bg-slate-100 text-slate-500' }

function Evidencia({ servicio }) {
  const [dias, setDias] = useState(7)
  const hoy = hoyLima()
  const cargar = useCallback(() => servicio.supervisionClases(restarDias(hoy, dias - 1), hoy), [servicio, hoy, dias])
  const { datos, cargando, error, recargar } = useCarga(cargar, null)
  const docentes = useMemo(() => [...(datos?.docentes ?? [])].sort((a, b) => (resumenDocente(a).completas ?? 101) - (resumenDocente(b).completas ?? 101)), [datos])
  const totales = useMemo(() => {
    const t = { faltan: 0, sinTema: 0, sinAsis: 0 }
    for (const d of datos?.docentes ?? []) {
      t.faltan += d.grab_faltan
      t.sinTema += d.sin_tema
      t.sinAsis += d.sin_asistencia
    }
    return t
  }, [datos])

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl bg-slate-100 p-0.5" role="group" aria-label="Period">
          {PERIODOS.map((p) => (
            <button key={p.dias} type="button" aria-pressed={dias === p.dias} onClick={() => setDias(p.dias)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${dias === p.dias ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'}`}>
              {p.label}
            </button>
          ))}
        </div>
        <Button variant="ghost" className="px-2 py-1 text-xs" onClick={recargar}>Refresh</Button>
        <p className="ml-auto text-xs text-slate-500">A held class needs: attendance, a topic, and its recording within {PLAZO_GRABACION_HORAS} h of the end of the class.</p>
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Could not load: {error}</p>}
      {cargando && !datos && <p className="py-6 text-center text-sm text-slate-500">Loading…</p>}
      {datos && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ['Recordings missing (over 24 h)', totales.faltan],
              ['Classes with no topic', totales.sinTema],
              ['Classes with no attendance', totales.sinAsis],
              ['Classes to review', datos.clases.length],
            ].map(([t, n]) => (
              <Card key={t} className="p-4">
                <p className={`text-3xl font-bold ${n > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{n}</p>
                <p className="text-xs text-slate-500">{t}</p>
              </Card>
            ))}
          </div>

          <section aria-label="By teacher" className="space-y-2">
            <h3 className="text-base font-semibold text-slate-900">By teacher</h3>
            <p className="text-sm text-slate-500">Worst first. Talk first to whoever has the lowest complete-evidence rate, and check that every teacher is observed once a month.</p>
            <Card className="overflow-x-auto p-0">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-400">
                    <th className="px-4 py-2 font-medium">Teacher</th>
                    <th className="px-2 py-2 text-right font-medium">Held</th>
                    <th className="px-2 py-2 text-right font-medium">Complete evidence</th>
                    <th className="px-2 py-2 text-right font-medium">Recording on time</th>
                    <th className="px-2 py-2 text-right font-medium">Missing: rec · topic · attend.</th>
                    <th className="px-2 py-2 font-medium">Observed this month</th>
                  </tr>
                </thead>
                <tbody>
                  {docentes.length === 0 && (
                    <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-400">No held classes in this period.</td></tr>
                  )}
                  {docentes.map((d) => {
                    const r = resumenDocente(d)
                    const mal = r.completas != null && r.completas < 80
                    return (
                      <tr key={d.docente_id} className="border-t border-slate-100">
                        <td className="px-4 py-2 font-medium text-slate-800">{d.docente}</td>
                        <td className="px-2 py-2 text-right text-slate-600">{d.clases}</td>
                        <td className={`px-2 py-2 text-right font-semibold ${mal ? 'text-rose-700' : 'text-slate-800'}`}>{r.completas == null ? '—' : `${r.completas}%`}</td>
                        <td className="px-2 py-2 text-right text-slate-700">{r.grabacion == null ? '—' : `${r.grabacion}%`}</td>
                        <td className="px-2 py-2 text-right text-slate-600">{d.grab_faltan} · {d.sin_tema} · {d.sin_asistencia}</td>
                        <td className="px-2 py-2">
                          {d.observado_mes ? <Badge color="brand">Yes</Badge> : <Badge color="peach">Not yet</Badge>}
                          {d.ultima_observacion && <span className="ml-2 text-xs text-slate-400">last {formatFecha(d.ultima_observacion)}</span>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </Card>
          </section>

          <section aria-label="Classes to review" className="space-y-2">
            <h3 className="text-base font-semibold text-slate-900">Classes missing something</h3>
            <Card className="overflow-x-auto p-0">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-400">
                    <th className="px-4 py-2 font-medium">Date</th>
                    <th className="px-2 py-2 font-medium">Classroom</th>
                    <th className="px-2 py-2 font-medium">Teacher</th>
                    <th className="px-2 py-2 font-medium">Attendance</th>
                    <th className="px-2 py-2 font-medium">Topic</th>
                    <th className="px-2 py-2 font-medium">Recording</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.clases.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-emerald-700">Every held class in this period has its evidence. Well done.</td></tr>}
                  {datos.clases.map((c) => {
                    const g = textoGrabacion(c.grabacion, c.horas_subida)
                    return (
                      <tr key={c.sesion_id} className="border-t border-slate-100" title={`Missing: ${faltantes(c).join(', ') || 'nothing'}`}>
                        <td className="px-4 py-2 text-slate-700">{formatFecha(c.fecha)} <span className="text-xs text-slate-400">{String(c.hora).slice(0, 5)}</span></td>
                        <td className="px-2 py-2 text-slate-700">{c.salon}</td>
                        <td className="px-2 py-2 text-slate-700">{c.docente ?? '—'}</td>
                        <td className="px-2 py-2"><Chip ok={c.asistencia}>recorded</Chip></td>
                        <td className="px-2 py-2"><Chip ok={c.tema}>written</Chip></td>
                        <td className="px-2 py-2"><span className={`inline-block rounded-full px-2 py-0.5 text-xs ${COLOR_GRAB[g.clave]}`}>{g.texto}</span></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </Card>
          </section>

          <section aria-label="Classrooms" className="space-y-2">
            <h3 className="text-base font-semibold text-slate-900">Course advance by classroom</h3>
            <p className="text-sm text-slate-500">Classrooms in progress: sessions done against the total, and what is holding them back. Materials = new documents or links added to Resources in this period.</p>
            <Card className="overflow-x-auto p-0">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-400">
                    <th className="px-4 py-2 font-medium">Classroom</th>
                    <th className="px-2 py-2 font-medium">Teacher</th>
                    <th className="px-2 py-2 text-right font-medium">Done / total</th>
                    <th className="px-2 py-2 text-right font-medium">Left open</th>
                    <th className="px-2 py-2 text-right font-medium">Cancelled, no make-up</th>
                    <th className="px-2 py-2 text-right font-medium">Not scheduled</th>
                    <th className="px-2 py-2 text-right font-medium">New materials</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.salones.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-400">No classrooms in progress.</td></tr>}
                  {datos.salones.map((s) => {
                    const alerta = (n) => (n > 0 ? 'font-semibold text-rose-700' : 'text-slate-500')
                    return (
                      <tr key={s.salon_id} className="border-t border-slate-100">
                        <td className="px-4 py-2 font-medium text-slate-800">{s.salon}</td>
                        <td className="px-2 py-2 text-slate-600">{s.docente ?? '—'}</td>
                        <td className="px-2 py-2 text-right text-slate-700">{s.realizadas} / {s.total ?? '—'}</td>
                        <td className={`px-2 py-2 text-right ${alerta(s.por_registrar)}`}>{s.por_registrar}</td>
                        <td className={`px-2 py-2 text-right ${alerta(s.canceladas_sin_recuperar)}`}>{s.canceladas_sin_recuperar}</td>
                        <td className={`px-2 py-2 text-right ${alerta(s.sin_programar)}`}>{s.sin_programar}</td>
                        <td className={`px-2 py-2 text-right ${s.materiales === 0 ? 'text-amber-700' : 'text-slate-700'}`}>{s.materiales}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </Card>
          </section>
        </>
      )}
    </div>
  )
}

function FormularioObservacion({ docentes, servicio, onClose, onGuardada }) {
  const [f, setF] = useState({ docente_id: '', fecha: hoyLima(), modalidad: 'grabacion', fortalezas: '', mejoras: '', acuerdos: '', seguimiento_fecha: '' })
  const [crit, setCrit] = useState({})
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const puntaje = puntajeObservacion(crit)
  const lectura = lecturaPuntaje(puntaje)
  const n = Object.keys(crit).length
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const enviar = async (e) => {
    e.preventDefault()
    setError('')
    if (!f.docente_id) return setError('Choose the teacher who was observed.')
    if (n < MIN_CRITERIOS) return setError(`Rate at least ${MIN_CRITERIOS} of the ${CRITERIOS_OBS.length} criteria.`)
    setGuardando(true)
    try {
      await servicio.guardarObservacion({ ...f, seguimiento_fecha: f.seguimiento_fecha || null, criterios: crit })
      onGuardada()
      onClose()
    } catch (err) {
      setError(err.message)
      setGuardando(false)
    }
  }
  return (
    <Modal title="New class observation" onClose={onClose} wide="xl">
      <form onSubmit={enviar} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Teacher observed" value={f.docente_id} onChange={set('docente_id')} options={[{ value: '', label: 'Choose…' }, ...docentes.map((d) => ({ value: d.id, label: d.nombre }))]} />
          <Field label="Date" type="date" max={hoyLima()} value={f.fecha} onChange={set('fecha')} />
          <Field label="How was it observed" value={f.modalidad} onChange={set('modalidad')} options={[{ value: 'grabacion', label: 'From the recording' }, { value: 'en_vivo', label: 'Live' }]} />
        </div>
        <div className="space-y-3">
          {CRITERIOS_OBS.map((c) => (
            <fieldset key={c.id} className="rounded-xl border border-slate-200 p-3">
              <legend className="px-1 text-sm font-semibold text-slate-800">{c.nombre}</legend>
              <p className="text-xs text-slate-500">{c.mira}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {NIVELES_OBS.map((nv) => (
                  <label key={nv.nivel} className={`cursor-pointer rounded-lg px-3 py-1.5 text-sm ring-1 ${crit[c.id] === nv.nivel ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-slate-600 ring-slate-200 hover:ring-brand-300'}`}>
                    <input type="radio" className="sr-only" name={c.id} checked={crit[c.id] === nv.nivel} onChange={() => setCrit((x) => ({ ...x, [c.id]: nv.nivel }))} />
                    {nv.nivel} · {nv.etiqueta}
                  </label>
                ))}
                {crit[c.id] != null && (
                  <button type="button" className="text-xs text-slate-400 underline" onClick={() => setCrit((x) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== c.id)))}>not observed</button>
                )}
              </div>
            </fieldset>
          ))}
        </div>
        <div className={`flex items-center justify-between rounded-xl px-4 py-2 text-sm ${COLOR_LECTURA[lectura.clave]}`}>
          <span>{n} of {CRITERIOS_OBS.length} criteria rated {n < MIN_CRITERIOS && `(at least ${MIN_CRITERIOS} needed)`}</span>
          <strong>{puntaje == null ? '—' : `${puntaje} / 100 · ${lectura.texto}`}</strong>
        </div>
        <Field as="textarea" rows={2} label="Strengths" value={f.fortalezas} onChange={set('fortalezas')} maxLength={2000} />
        <Field as="textarea" rows={2} label="What to improve" value={f.mejoras} onChange={set('mejoras')} maxLength={2000} />
        <Field as="textarea" rows={2} label="Agreements with the teacher" value={f.acuerdos} onChange={set('acuerdos')} maxLength={2000} hint="What the teacher will do, and by when." />
        <Field label="Follow-up date (optional)" type="date" min={f.fecha} value={f.seguimiento_fecha} onChange={set('seguimiento_fecha')} hint="Set one whenever there are agreements: the scorecard checks they are followed up." />
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={guardando}>{guardando ? 'Saving…' : 'Save observation'}</Button>
        </div>
      </form>
    </Modal>
  )
}

function Observaciones({ docentes, servicio }) {
  const hoy = hoyLima()
  const [filtro, setFiltro] = useState('')
  const [nueva, setNueva] = useState(false)
  const [muestra, setMuestra] = useState(null)
  const [errorMuestra, setErrorMuestra] = useState('')
  const cargar = useCallback(() => servicio.observaciones(filtro || null, 100), [servicio, filtro])
  const { datos: lista, cargando, error, recargar } = useCarga(cargar, [])
  const [errorCierre, setErrorCierre] = useState('')
  const cerrar = async (id) => {
    setErrorCierre('')
    try {
      await servicio.cerrarSeguimiento(id)
      await recargar()
    } catch (e) {
      setErrorCierre(e.message)
    }
  }
  const sortear = async () => {
    setErrorMuestra('')
    try {
      setMuestra(await servicio.muestraGrabaciones(restarDias(hoy, 29), hoy, 2))
    } catch (e) {
      setErrorMuestra(e.message)
    }
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setNueva(true)}>New observation</Button>
        <Button variant="secondary" onClick={sortear}>Pick recordings to review</Button>
        <select aria-label="Filter by teacher" value={filtro} onChange={(e) => setFiltro(e.target.value)} className="ml-auto rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm">
          <option value="">All teachers</option>
          {docentes.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
        </select>
      </div>
      {(errorMuestra || errorCierre) && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errorMuestra || errorCierre}</p>}
      {muestra && (
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Recordings to review (random, up to 2 per teacher, last 30 days)</h3>
            <button type="button" className="text-xs text-slate-400 underline" onClick={() => setMuestra(null)}>close</button>
          </div>
          {muestra.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">No recorded classes in this period.</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {muestra.map((m) => (
                <li key={m.sesion_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span><strong className="font-medium text-slate-800">{m.docente}</strong> · {m.salon} · {formatFecha(m.fecha)}</span>
                  <a href={m.url} target="_blank" rel="noopener noreferrer" className="text-brand-700 underline">Open recording</a>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-slate-400">Picking at random keeps the review fair: it does not depend on whom you happen to look at.</p>
        </Card>
      )}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Could not load: {error}</p>}
      {cargando && <p className="text-sm text-slate-500">Loading…</p>}
      {!cargando && lista.length === 0 && (
        <Card className="p-6 text-center text-sm text-slate-500">No observations logged yet. Log the first one after watching a class or a recording.</Card>
      )}
      <ul className="space-y-3">
        {lista.map((o) => {
          const l = lecturaPuntaje(Number(o.puntaje))
          const seg = estadoSeguimiento(o, hoy)
          return (
            <li key={o.id}>
              <Card className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">{o.docente}</h4>
                  <span className="text-xs text-slate-500">{formatFecha(o.fecha)} · {o.modalidad === 'en_vivo' ? 'live' : 'from recording'}{o.salon ? ` · ${o.salon}` : ''}</span>
                  <span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-semibold ${COLOR_LECTURA[l.clave]}`}>{Number(o.puntaje)} / 100 · {l.texto}</span>
                </div>
                <div className="mt-2 grid gap-2 text-sm text-slate-700 md:grid-cols-3">
                  {[['Strengths', o.fortalezas], ['To improve', o.mejoras], ['Agreements', o.acuerdos]].map(([t, v]) => (
                    <div key={t}><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t}</p><p>{v || '—'}</p></div>
                  ))}
                </div>
                {seg !== 'sin' && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 text-xs">
                    <span className={`rounded-full px-2 py-0.5 ${seg === 'hecho' ? 'bg-emerald-50 text-emerald-800' : seg === 'vencido' ? 'bg-rose-50 text-rose-800' : 'bg-slate-100 text-slate-600'}`}>
                      Follow-up {formatFecha(o.seguimiento_fecha)}: {seg === 'hecho' ? 'done' : seg === 'vencido' ? 'overdue' : 'pending'}
                    </span>
                    {seg !== 'hecho' && <button type="button" onClick={() => cerrar(o.id)} className="font-medium text-brand-700 underline">Mark as done</button>}
                  </div>
                )}
              </Card>
            </li>
          )
        })}
      </ul>
      {nueva && <FormularioObservacion docentes={docentes} servicio={servicio} onClose={() => setNueva(false)} onGuardada={recargar} />}
    </div>
  )
}

export default function SupervisionClases({ docentes = [], servicio = servicioReal }) {
  const [pestana, setPestana] = useState('evidencia')
  const activos = useMemo(() => docentes.filter((d) => d.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre)), [docentes])
  return (
    <div className="space-y-5">
      <PageHeader title="Class supervision" description="Check that classes are taught and documented, follow the course advance, and log your observations of teachers." />
      <div className="flex rounded-xl bg-slate-100 p-0.5 w-fit" role="tablist" aria-label="Section">
        {[['evidencia', 'Evidence'], ['observaciones', 'Observations']].map(([id, t]) => (
          <button key={id} role="tab" aria-selected={pestana === id} onClick={() => setPestana(id)} className={`rounded-lg px-4 py-1.5 text-sm font-medium ${pestana === id ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'}`}>
            {t}
          </button>
        ))}
      </div>
      {pestana === 'evidencia' ? <Evidencia servicio={servicio} /> : <Observaciones docentes={activos} servicio={servicio} />}
    </div>
  )
}
