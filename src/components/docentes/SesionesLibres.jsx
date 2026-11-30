import { useEffect, useMemo, useState } from 'react'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import Field from '../ui/Field'
import { clasificarDocentes, claveSesion, etiquetaSesion, sesionValida, sumarSesiones } from '../../lib/docentesLibres'
import MensajeLibres from './MensajeLibres'
import { coincidePerfil } from '../../lib/perfilDocente'
import { DIAS_SEMANA, diaIsoDe, fechasRango } from '../../lib/rangoFechas'
import { formatFecha, hoyLima } from '../../lib/salones'
import { crearReserva } from '../../services/reservas'
import { docentesOcupadosFranja } from '../../services/salones'

const LOTE = 8 // sesiones consultadas a la vez
const MAX_SESIONES = 60
const TITULO = 'Conversation Club'
const hhmm = (t) => String(t ?? '').slice(0, 5)

// Varias sesiones sueltas (p. ej. los Conversation Clubs del mes): cada una busca a su propio docente libre, no hace falta que sea el mismo.
// Se agregan una por una o en tanda (rango de fechas + días + horario). Reservar ocupa al docente en esa sesión, como una clase.
// `reservas`: reservas programadas (para mostrar quién ya quedó asignado a cada sesión). `onCambio`: avisa al buscador que recargue.
export default function SesionesLibres({ docentes, salones, perfiles, filtrosPerfil, disp, reservas, onCambio, onVerDocente }) {
  const [sesiones, setSesiones] = useState(() => [{ fecha: hoyLima(), inicio: '18:00', fin: '19:00' }])
  const [tanda, setTanda] = useState({ desde: hoyLima(), hasta: hoyLima(), dias: [2, 4], inicio: '18:00', fin: '19:00' })
  const [ocupados, setOcupados] = useState(new Map()) // claveSesion -> Map docenteId -> [textos]
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [reservando, setReservando] = useState('') // `${claveSesion}|${docenteId}`
  const [version, setVersion] = useState(0)

  const validas = useMemo(() => sesiones.filter(sesionValida), [sesiones])
  const claves = validas.map(claveSesion).join(';')

  useEffect(() => {
    if (validas.length === 0) return undefined
    let vigente = true
    setCargando(true)
    const t = setTimeout(async () => {
      try {
        const total = new Map()
        for (let i = 0; i < validas.length; i += LOTE) {
          const lote = validas.slice(i, i + LOTE)
          const mapas = await Promise.all(lote.map((s) => docentesOcupadosFranja(s.fecha, s.inicio, s.fin)))
          lote.forEach((s, j) => total.set(claveSesion(s), mapas[j]))
        }
        if (!vigente) return
        setOcupados(total)
        setError('')
      } catch (e) {
        if (vigente) setError(e.message)
      } finally {
        if (vigente) setCargando(false)
      }
    }, 300)
    return () => {
      vigente = false
      clearTimeout(t)
    }
    // `claves` resume el contenido de `validas`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claves, version])

  const carga = useMemo(() => {
    const m = new Map()
    for (const s of salones) if (s.docenteId && s.estado !== 'finalizado') m.set(s.docenteId, (m.get(s.docenteId) ?? 0) + 1)
    return m
  }, [salones])

  const incluir = (d) => d.activo && coincidePerfil(perfiles.get(d.id), filtrosPerfil)
  const porSesion = useMemo(
    () =>
      new Map(
        validas.map((s) => {
          const o = ocupados.get(claveSesion(s))
          return [claveSesion(s), o && disp ? clasificarDocentes({ docentes, ocupados: o, disp, franja: [{ dia: diaIsoDe(s.fecha), horaInicio: s.inicio, horaFin: s.fin }], incluir, carga }) : null]
        }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validas, ocupados, disp, docentes, carga, perfiles, filtrosPerfil],
  )

  // Lo que se copia en el mensaje: por sesión, quién está libre (y quién queda por confirmar).
  const bloquesMensaje = validas
    .map((s) => ({ s, g: porSesion.get(claveSesion(s)) }))
    .filter((x) => x.g)
    .map(({ s, g }) => ({ etiqueta: etiquetaSesion(s.fecha, s.inicio, s.fin), libres: g.libres.map((x) => x.d.nombre), confirmar: g.sinDatos.map((x) => x.d.nombre) }))

  // Docente ya reservado para cada sesión como Conversation Club (mismas fecha y horas).
  const reservadoEn = (s) => (reservas ?? []).filter((r) => r.fecha === s.fecha && r.hora_inicio === s.inicio && r.hora_fin === s.fin && (r.titulo ?? '') === TITULO)

  const cambiarFila = (i, k, valor) => setSesiones((l) => l.map((s, j) => (j === i ? { ...s, [k]: valor } : s)))
  const quitar = (i) => setSesiones((l) => l.filter((_, j) => j !== i))
  const alternarDia = (d) => setTanda((x) => ({ ...x, dias: x.dias.includes(d) ? x.dias.filter((y) => y !== d) : [...x.dias, d].sort((a, b) => a - b) }))
  const fechasTanda = fechasRango(tanda.desde, tanda.hasta, tanda.dias)
  const tandaValida = fechasTanda.length > 0 && tanda.fin > tanda.inicio
  const agregarTanda = () => setSesiones((l) => sumarSesiones(l, fechasTanda.map((fecha) => ({ fecha, inicio: tanda.inicio, fin: tanda.fin })), MAX_SESIONES))
  const hoy = hoyLima()

  const reservar = async (s, d) => {
    const k = `${claveSesion(s)}|${d.id}`
    setReservando(k)
    setError('')
    try {
      await crearReserva({ docenteId: d.id, fecha: s.fecha, horaInicio: s.inicio, horaFin: s.fin, tipo: 'otro', titulo: TITULO })
      setVersion((x) => x + 1)
      onCambio?.()
    } catch (e) {
      setError(`${formatFecha(s.fecha)} ${s.inicio}–${s.fin}: ${e.message}`)
      setVersion((x) => x + 1)
    } finally {
      setReservando('')
    }
  }

  return (
    <div>
      <p className="mb-3 text-sm text-slate-600">
        Add each session (date and time) and you will see, for each one, which teachers are free. They do not have to be the same person: reserve whoever fits each
        session.
      </p>

      <section className="rounded-2xl border border-brand-100 bg-brand-50/40 p-3">
        <h3 className="text-sm font-semibold text-slate-900">Add several at once</h3>
        <div className="mt-2 grid gap-3 sm:grid-cols-4">
          <Field label="From date" type="date" min={hoy} value={tanda.desde} onChange={(e) => setTanda((x) => ({ ...x, desde: e.target.value, hasta: x.hasta < e.target.value ? e.target.value : x.hasta }))} />
          <Field label="To date" type="date" min={tanda.desde || hoy} value={tanda.hasta} onChange={(e) => setTanda((x) => ({ ...x, hasta: e.target.value }))} />
          <Field label="From" type="time" value={tanda.inicio} onChange={(e) => setTanda((x) => ({ ...x, inicio: e.target.value }))} />
          <Field label="To" type="time" value={tanda.fin} onChange={(e) => setTanda((x) => ({ ...x, fin: e.target.value }))} error={tanda.fin <= tanda.inicio ? 'Must be after the start' : undefined} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {DIAS_SEMANA.map((d) => (
            <button
              key={d.value}
              type="button"
              aria-pressed={tanda.dias.includes(d.value)}
              onClick={() => alternarDia(d.value)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${tanda.dias.includes(d.value) ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'}`}
            >
              {d.label}
            </button>
          ))}
          <Button variant="secondary" className="ml-auto px-3 py-1" onClick={agregarTanda} disabled={!tandaValida}>
            Add {fechasTanda.length > 0 ? `${fechasTanda.length} ${fechasTanda.length === 1 ? 'session' : 'sessions'}` : 'sessions'}
          </Button>
        </div>
      </section>

      <section className="mt-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            Sessions <Badge color="brand">{sesiones.length}</Badge>
          </h3>
          <div className="flex gap-2">
            <Button variant="ghost" className="px-3 py-1 text-xs" onClick={() => setSesiones((l) => (l.length >= MAX_SESIONES ? l : [...l, { fecha: l[l.length - 1]?.fecha ?? hoy, inicio: l[l.length - 1]?.inicio ?? '18:00', fin: l[l.length - 1]?.fin ?? '19:00' }]))} disabled={sesiones.length >= MAX_SESIONES}>
              + Add one
            </Button>
            {sesiones.length > 0 && (
              <Button variant="ghost" className="px-3 py-1 text-xs" onClick={() => setSesiones([])}>
                Clear all
              </Button>
            )}
          </div>
        </div>
        {sesiones.length === 0 && <p className="text-sm text-slate-500">There are no sessions yet. Add one above.</p>}
        <ul className="space-y-1.5">
          {sesiones.map((s, i) => (
            <li key={i} className="grid grid-cols-[1fr_auto] items-end gap-2 rounded-xl bg-slate-50 px-3 py-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <Field label="Date" type="date" min={hoy} value={s.fecha} onChange={(e) => cambiarFila(i, 'fecha', e.target.value)} />
              <Field label="From" type="time" value={s.inicio} onChange={(e) => cambiarFila(i, 'inicio', e.target.value)} />
              <Field label="To" type="time" value={s.fin} onChange={(e) => cambiarFila(i, 'fin', e.target.value)} error={s.fin <= s.inicio ? 'After the start' : undefined} />
              <Button variant="ghost" className="px-3 py-1 text-xs" onClick={() => quitar(i)} aria-label={`Remove session ${i + 1}`}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      </section>

      {error && <p className="mt-3 text-sm text-red-600">Could not complete: {error}</p>}
      {cargando && <p className="mt-4 text-center text-sm text-slate-500">Searching…</p>}

      {!cargando && !error && bloquesMensaje.length > 0 && <MensajeLibres bloques={bloquesMensaje} titulo="Conversation Club" />}

      {validas.map((s) => {
        const g = porSesion.get(claveSesion(s))
        const hechas = reservadoEn(s)
        if (!g) return null
        const fila = ({ d, n }, aviso) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 text-sm ring-1 ring-slate-100">
            <span className="min-w-0">
              <button type="button" onClick={() => onVerDocente?.(d.id)} className="font-medium text-slate-900 hover:text-brand-700">
                {d.nombre}
              </button>
              {aviso && <span className="ml-2 text-xs text-peach-700">{aviso}</span>}
            </span>
            <span className="flex items-center gap-3">
              <span className="text-xs text-slate-500">{n === 0 ? 'No classrooms' : `${n} active ${n === 1 ? 'classroom' : 'classrooms'}`}</span>
              <Button variant="secondary" className="px-3 py-1" disabled={Boolean(reservando)} onClick={() => reservar(s, d)}>
                {reservando === `${claveSesion(s)}|${d.id}` ? 'Reserving…' : 'Reserve'}
              </Button>
            </span>
          </li>
        )
        return (
          <section key={claveSesion(s)} className="mt-4 rounded-2xl border border-slate-200 p-3">
            <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
              {formatFecha(s.fecha)} · {hhmm(s.inicio)}–{hhmm(s.fin)}
              {hechas.map((r) => (
                <Badge key={r.id} color="brand">
                  Reserved: {r.docente}
                </Badge>
              ))}
              {hechas.length === 0 && <Badge color={g.libres.length > 0 ? 'slate' : 'peach'}>{g.libres.length} free</Badge>}
            </h3>
            {g.libres.length > 0 ? (
              <ul className="mt-2 space-y-1">{g.libres.map((x) => fila(x))}</ul>
            ) : (
              <p className="mt-2 text-sm text-slate-500">No teacher has this slot marked as available and free of classes.</p>
            )}
            {g.sinDatos.length > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-medium text-slate-600">No class, but no availability on record ({g.sinDatos.length})</summary>
                <ul className="mt-1 space-y-1">{g.sinDatos.map((x) => fila(x, 'Confirm with the teacher'))}</ul>
              </details>
            )}
            {g.noDisponibles.length > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-medium text-slate-600">No class, but marked as not available ({g.noDisponibles.length})</summary>
                <ul className="mt-1 space-y-1">{g.noDisponibles.map((x) => fila(x, 'Marked as NOT available'))}</ul>
              </details>
            )}
            {g.ocupados.length > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-medium text-slate-600">Busy ({g.ocupados.length})</summary>
                <ul className="mt-1 space-y-0.5 text-xs text-slate-500">
                  {g.ocupados.map(({ d, motivo }) => (
                    <li key={d.id}>
                      <span className="font-medium text-slate-700">{d.nombre}</span> · {motivo}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        )
      })}
    </div>
  )
}
