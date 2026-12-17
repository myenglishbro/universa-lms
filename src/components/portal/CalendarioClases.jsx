import { useMemo, useState } from 'react'
import Icon from '../ui/Icon'
import ContenidoClase from '../courseAdvance/ContenidoClase'
import { diaMes, nombreDia } from '../../lib/agenda'
import { cuando, hoyISO } from '../../lib/calendario'

const pad = (n) => String(n).padStart(2, '0')
const MESES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const SEMANA = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

export function FilaClase({ c, hoy = hoyISO(), contenido = null }) {
  const grupal = c.origen === 'grupal'
  const esHoy = c.fecha === hoy
  const pasada = c.fecha < hoy
  return (
    <li className={`overflow-hidden rounded-2xl border bg-white shadow-sm ${esHoy ? 'border-brand-500 ring-2 ring-brand-100' : 'border-brand-100'}`}>
      <div className={`flex items-center gap-3 p-3 ${contenido ? 'border-b border-slate-100' : ''}`}>
        <div className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl leading-none ${esHoy ? 'bg-brand-600 text-white' : pasada ? 'bg-slate-100 text-slate-500' : 'bg-brand-50 text-brand-800'}`}>
          <span className="text-[10px] font-semibold uppercase opacity-80">{nombreDia(c.fecha).slice(0, 3)}</span>
          <span className="mt-1 text-xs font-bold">{diaMes(c.fecha)}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900">{c.titulo}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Icon name="clock" className="h-3.5 w-3.5" /> {c.hora_inicio.slice(0, 5)}–{c.hora_fin.slice(0, 5)}
            </span>
            {c.docente && (
              <span className="inline-flex items-center gap-1">
                <Icon name="teacher" className="h-3.5 w-3.5" /> {c.docente}
              </span>
            )}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${esHoy ? 'bg-brand-600 text-white' : pasada ? 'bg-slate-100 text-slate-500' : grupal ? 'bg-brand-100 text-brand-700' : 'bg-peach-100 text-peach-700'}`}>
          {esHoy ? 'Today' : pasada ? 'Past' : grupal ? 'Group' : 'Private'}
        </span>
      </div>
      {contenido && <ContenidoClase item={contenido} plano className="px-4 py-3" />}
    </li>
  )
}

// Calendario mensual con las clases del estudiante marcadas; al elegir un día se listan sus clases.
export default function CalendarioClases({ clases, titulo = 'Class calendar', vacio = 'There are no classes scheduled for now.', contenido = null }) {
  const hoy = hoyISO()
  const [mes, setMes] = useState({ y: Number(hoy.slice(0, 4)), m: Number(hoy.slice(5, 7)) - 1 })
  const [elegido, setElegido] = useState(null)

  const porDia = useMemo(() => {
    const m = new Map()
    for (const c of clases) m.set(c.fecha, [...(m.get(c.fecha) ?? []), c])
    return m
  }, [clases])

  const primero = new Date(mes.y, mes.m, 1)
  const huecos = (primero.getDay() + 6) % 7
  const diasMes = new Date(mes.y, mes.m + 1, 0).getDate()
  const celdas = [...Array(huecos).fill(null), ...Array.from({ length: diasMes }, (_, i) => `${mes.y}-${pad(mes.m + 1)}-${pad(i + 1)}`)]
  const cambiar = (d) =>
    setMes(({ y, m }) => {
      const t = y * 12 + m + d
      return { y: Math.floor(t / 12), m: t % 12 }
    })

  const proximas = clases
    .filter((c) => c.fecha >= hoy)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora_inicio.localeCompare(b.hora_inicio))
  const delDia = elegido ? (porDia.get(elegido) ?? []) : proximas.slice(0, 5)
  const tituloLista = elegido ? `${cuando(elegido, hoy)} · ${diaMes(elegido)}` : 'Upcoming classes'

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <section aria-label={titulo} className="h-fit rounded-2xl border border-brand-100 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            {MESES[mes.m]} <span className="font-normal text-slate-400">{mes.y}</span>
          </h2>
          <div className="flex gap-1">
            <button type="button" aria-label="Previous month" onClick={() => cambiar(-1)} className="rounded-full p-1.5 text-slate-500 hover:bg-brand-50 hover:text-brand-700">
              <Icon name="back" className="h-4 w-4" />
            </button>
            <button type="button" aria-label="Next month" onClick={() => cambiar(1)} className="rounded-full p-1.5 text-slate-500 hover:bg-brand-50 hover:text-brand-700">
              <Icon name="back" className="h-4 w-4 rotate-180" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {SEMANA.map((d, i) => (
            <span key={i} className="py-1 text-[11px] font-medium text-slate-400">
              {d}
            </span>
          ))}
          {celdas.map((f, i) => {
            if (!f) return <span key={`v${i}`} />
            const n = porDia.get(f)?.length ?? 0
            const esHoy = f === hoy
            const on = f === elegido
            return (
              <button
                key={f}
                type="button"
                onClick={() => setElegido(on ? null : f)}
                aria-pressed={on}
                aria-label={`${MESES[mes.m]} ${Number(f.slice(8))}${n ? `, ${n} ${n === 1 ? 'class' : 'classes'}` : ''}`}
                className={`relative flex aspect-square flex-col items-center justify-center rounded-lg text-sm transition ${
                  on ? 'bg-brand-600 font-semibold text-white' : n ? 'bg-brand-50 font-semibold text-brand-800 hover:bg-brand-100' : 'text-slate-600 hover:bg-slate-50'
                } ${esHoy && !on ? 'ring-2 ring-peach-500' : ''}`}
              >
                {Number(f.slice(8))}
                {n > 0 && <span className={`absolute bottom-1 h-1.5 w-1.5 rounded-full ${on ? 'bg-peach-200' : 'bg-brand-500'}`} />}
              </button>
            )
          })}
        </div>
        <p className="mt-3 flex items-center gap-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-brand-500" /> Has a class
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full ring-2 ring-peach-500" /> Today
          </span>
        </p>
      </section>

      <section>
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-brand-700">{tituloLista}</h3>
        {delDia.length === 0 ? (
          <p className="rounded-xl border border-dashed border-brand-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
            {elegido ? 'You have no classes this day.' : vacio}
          </p>
        ) : (
          <ul className="space-y-2">
            {delDia.map((c) => (
              <FilaClase key={`${c.origen}:${c.id}`} c={c} hoy={hoy} contenido={contenido?.get(c.id) ?? null} />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
