import { useState } from 'react'
import Button from '../ui/Button'
import Field from '../ui/Field'
import Icon from '../ui/Icon'
import Modal from '../ui/Modal'
import { AREAS, IMPACTOS, MAX_URGENTES, PLANTILLAS, TIPOS, hoyLima, sumarDias } from '../../lib/tickets'
import { crearTicket } from '../../services/tickets'
import Asignar from './Asignar'

export function Seccion({ numero, titulo, children }) {
  return (
    <section>
      <h3 className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold text-slate-900">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">{numero}</span>
        {titulo}
      </h3>
      {children}
    </section>
  )
}

// Opción como tarjeta: icono, nombre y explicación siempre visibles; la elegida se resalta.
export function Opcion({ activo, onClick, icono, colorIcono = 'bg-brand-100 text-brand-700', titulo, texto }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={activo}
      onClick={onClick}
      className={`relative flex h-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
        activo ? 'border-brand-500 bg-brand-50/60 ring-1 ring-brand-500' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
      }`}
    >
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${colorIcono}`}>
        <Icon name={icono} className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-slate-900">{titulo}</span>
        <span className="block text-[11px] leading-snug text-slate-500">{texto}</span>
      </span>
      {activo && (
        <span aria-hidden className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-brand-600 text-white">
          <Icon name="check" className="h-3 w-3" />
        </span>
      )}
    </button>
  )
}

// Tarjetas para elegir el área (las mismas en el panel y en el portal del docente).
export function SelectorArea({ valor, onChange }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Area">
      {AREAS.map((a) => {
        const on = valor === a.value
        return (
          <button
            key={a.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(a.value)}
            className={`group relative flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition duration-150 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${on ? 'border-brand-500 bg-brand-50/60 ring-1 ring-brand-500' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'}`}
          >
            <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ring-1 ring-inset transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6 ${on ? 'scale-110' : ''} ${a.chip}`}>
              <Icon name={a.icono} className="h-4 w-4" />
            </span>
            <span className="text-sm font-semibold leading-tight text-slate-900">{a.label}</span>
            <span className="text-[11px] leading-snug text-slate-500">{a.cuando}</span>
            {on && (
              <span aria-hidden className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-brand-600 text-white">
                <Icon name="check" className="h-3 w-3" />
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

// Pregunta corta: «¿Qué pasa si esto espera hasta mañana?». La respuesta define la prioridad (ver IMPACTOS en lib/tickets).
function Etiqueta({ children, ayuda }) {
  return (
    <div className="mb-2">
      <p className="text-sm font-semibold text-slate-900">{children}</p>
      {ayuda && <p className="text-xs text-slate-500">{ayuda}</p>}
    </div>
  )
}

// `personal`: usuarios administrativos. `urgentes`: urgentes abiertos que ya creó la persona (para avisar del tope).
export default function TicketNuevo({ personal, miId, equipos = [], urgentes = 0, onCerrar, onCreado }) {
  const [f, setF] = useState({ titulo: '', descripcion: '', tipo: 'tarea', area: '', equipo: '', prioridad: 'media', motivo_urgencia: '', responsables: [], fecha_limite: '' })
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const hoy = hoyLima()
  const poner = (k, v) => setF((p) => ({ ...p, [k]: v }))
  const cambiar = (k) => (e) => poner(k, e.target.value)
  const esAdmin = personal.find((p) => p.user_id === miId)?.rol === 'admin'
  const topeLleno = !esAdmin && urgentes >= MAX_URGENTES
  const falta = !f.titulo.trim() ? 'Write what is needed.' : f.prioridad === 'urgente' && f.motivo_urgencia.trim().length < 5 ? 'Explain what is affected today.' : ''

  const guardar = async (e) => {
    e.preventDefault()
    if (guardando || falta) return
    setGuardando(true)
    setError('')
    try {
      // Una plantilla sin completar no se guarda como descripción.
      const t = await crearTicket({ ...f, descripcion: f.descripcion.trim() === (PLANTILLAS[f.tipo] ?? '').trim() ? '' : f.descripcion })
      onCreado(t)
    } catch (err) {
      setError(err.message)
      setGuardando(false)
    }
  }

  return (
    <Modal title="New ticket" wide onClose={onCerrar}>
      <form onSubmit={guardar} className="space-y-6">
        <label className="block">
          <span className="sr-only">What is needed</span>
          <input
            value={f.titulo}
            onChange={cambiar('titulo')}
            maxLength={200}
            autoFocus
            required
            placeholder="What is needed? E.g.: Schedule the placement exam"
            className="w-full border-0 border-b-2 border-slate-200 bg-transparent px-0 pb-2 text-xl focus:outline-none font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-0"
          />
        </label>

        <Field as="textarea" rows={3} label="Description" value={f.descripcion} onChange={cambiar('descripcion')} maxLength={5000} placeholder="What exactly do you need? Add the details the person who receives it should know." />

        <div>
          <Etiqueta ayuda="A team, one or more people, or both. They get a notification.">Who is it for?</Etiqueta>
          <Asignar personal={personal} equipos={equipos} personas={f.responsables} equipo={f.equipo} miId={miId} onPersonas={(r) => poner('responsables', r)} onEquipo={(e) => poner('equipo', e)} />
        </div>

        <div>
          <Etiqueta>When is it needed?</Etiqueta>
          <div className="flex flex-wrap items-center gap-1.5">
            {[['Today', hoy], ['Tomorrow', sumarDias(hoy, 1)], ['In a week', sumarDias(hoy, 7)]].map(([label, fecha]) => (
              <button key={label} type="button" onClick={() => poner('fecha_limite', f.fecha_limite === fecha ? '' : fecha)} aria-pressed={f.fecha_limite === fecha} className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${f.fecha_limite === fecha ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/30' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-brand-50 hover:ring-brand-200'}`}>
                {label}
              </button>
            ))}
            <input type="date" aria-label="Pick a date" value={f.fecha_limite} onChange={cambiar('fecha_limite')} className="rounded-full border-0 bg-white px-3 py-1.5 text-sm text-slate-700 ring-1 ring-slate-200 focus:ring-2 focus:ring-brand-500" />
            {!f.fecha_limite && <span className="text-xs text-slate-400">No date</span>}
          </div>
        </div>

        <div>
          <Etiqueta ayuda="Think about what happens if it waits until tomorrow.">How important is it?</Etiqueta>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Importance">
            {IMPACTOS.map((o) => {
              const on = f.prioridad === o.value
              const bloqueado = o.value === 'urgente' && topeLleno
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={bloqueado}
                  onClick={() => poner('prioridad', o.value)}
                  className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-50 ${on ? `${o.activo} ring-1` : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'}`}
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${o.color}`}>
                    <Icon name={o.icono} className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900">{o.corto}</span>
                    <span className="block text-xs leading-snug text-slate-500">{o.label}</span>
                  </span>
                </button>
              )
            })}
          </div>
          {topeLleno && <p className="mt-2 text-xs text-peach-700">You already have {MAX_URGENTES} open urgent tickets. Finish one first, or ask an administrator to confirm it.</p>}
          {f.prioridad === 'urgente' && (
            <label className="mt-3 block">
              <span className="mb-1 block text-sm font-medium text-rose-700">What exactly is affected today?</span>
              <input value={f.motivo_urgencia} onChange={cambiar('motivo_urgencia')} maxLength={300} required placeholder="E.g.: Level B2 class at 6 pm has no teacher" className="w-full rounded-xl border border-rose-200 bg-rose-50/40 px-3 py-2 text-sm focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-200" />
              <span className="mt-1 block text-xs text-slate-500">The person who receives it will see this reason. If it is not really urgent, they can lower it.</span>
            </label>
          )}
        </div>

        <details className="group rounded-2xl bg-slate-50 px-4 py-3">
          <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-slate-700 marker:hidden">
            More details (optional)
            <Icon name="down" className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
          </summary>
          <div className="mt-3 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Type" options={TIPOS} value={f.tipo} onChange={cambiar('tipo')} />
              <Field label="Area" options={[{ value: '', label: 'No area' }, ...AREAS.map((a) => ({ value: a.value, label: a.label }))]} value={f.area} onChange={cambiar('area')} />
            </div>
          </div>
        </details>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          {falta && <span className="mr-auto text-xs text-slate-500">{falta}</span>}
          <Button type="button" variant="ghost" onClick={onCerrar}>
            Cancel
          </Button>
          <Button type="submit" disabled={guardando || Boolean(falta)}>
            {guardando ? 'Creating…' : 'Create ticket'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
