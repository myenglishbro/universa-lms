import { useRef, useState } from 'react'
import Icon from '../ui/Icon'
import { areaDe, colorAvatar, nombreCorto } from '../../lib/tickets'

const norma = (s) => (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// «Asignar a»: un solo campo. Los elegidos quedan como etiquetas y el resto se busca en una lista corta (equipos y personas).
// `equipo`: área del equipo elegido ('' si ninguno; un ticket va a un solo equipo). `conservar`: responsables actuales aunque ya estén desactivados.
export default function Asignar({ personal, equipos = [], personas, equipo = '', onPersonas, onEquipo, miId, conservar = [], deshabilitado = false, abiertoInicial = false }) {
  const [abierto, setAbierto] = useState(abiertoInicial)
  const [q, setQ] = useState('')
  const raiz = useRef(null)
  const gente = personal.filter((p) => p.activo || conservar.includes(p.user_id) || personas.includes(p.user_id))
  const porId = Object.fromEntries(personal.map((p) => [p.user_id, p]))
  const quita = (id) => onPersonas(personas.filter((x) => x !== id))
  const alterna = (id) => onPersonas(personas.includes(id) ? personas.filter((x) => x !== id) : [...personas, id])
  const equiposVisibles = equipos.filter((e) => norma(`${areaDe(e.area)?.label} team`).includes(norma(q)))
  const gentesVisibles = gente.filter((p) => norma(nombreCorto(p.correo)).includes(norma(q)) || norma(p.correo).includes(norma(q)))
  const hayEquipoElegido = Boolean(equipo && areaDe(equipo))

  return (
    <div
      ref={raiz}
      className="relative"
      onBlur={(e) => !raiz.current?.contains(e.relatedTarget) && setAbierto(false)}
      onKeyDown={(e) => e.key === 'Escape' && abierto && (e.stopPropagation(), setAbierto(false))}
    >
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2 py-1.5 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-200">
        {hayEquipoElegido && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-600 py-1 pl-2.5 pr-1.5 text-sm font-semibold text-white">
            <Icon name={areaDe(equipo).icono} className="h-4 w-4" /> {areaDe(equipo).label} team
            {!deshabilitado && (
              <button type="button" onClick={() => onEquipo('')} aria-label="Remove team" className="rounded-full px-1 text-white/70 hover:text-white">
                ×
              </button>
            )}
          </span>
        )}
        {personas.map((id) => {
          const n = nombreCorto(porId[id]?.correo, 'someone')
          return (
            <span key={id} title={porId[id]?.correo} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 py-0.5 pl-0.5 pr-1.5 text-sm font-medium text-slate-700">
              <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold uppercase ${colorAvatar(n)}`}>{n.charAt(0)}</span>
              {n}
              {id === miId && <span className="text-slate-400">(me)</span>}
              {!deshabilitado && (
                <button type="button" onClick={() => quita(id)} aria-label={`Remove ${n}`} className="rounded-full px-1 text-slate-400 hover:text-slate-700">
                  ×
                </button>
              )}
            </span>
          )
        })}
        {!deshabilitado && (
          <button type="button" aria-expanded={abierto} aria-haspopup="listbox" onClick={() => setAbierto((v) => !v)} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-medium text-brand-700 hover:bg-brand-50">
            <Icon name="plus" className="h-4 w-4" /> {hayEquipoElegido || personas.length ? 'Add' : 'Assign to…'}
          </button>
        )}
        {deshabilitado && !hayEquipoElegido && personas.length === 0 && <span className="px-1 text-sm text-slate-400">Unassigned</span>}
      </div>

      {abierto && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
          <div className="relative">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a team or person…" aria-label="Search a team or person" className="w-full rounded-xl border-0 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:ring-2 focus:ring-brand-300" />
          </div>
          <ul role="listbox" aria-label="Teams and people" className="mt-1.5 max-h-60 space-y-0.5 overflow-y-auto">
            {equiposVisibles.length > 0 && <li className="px-2.5 pb-0.5 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Teams</li>}
            {equiposVisibles.map((e) => {
              const a = areaDe(e.area)
              const on = equipo === e.area
              return (
                <li key={e.area}>
                  <button type="button" role="option" aria-selected={on} onClick={() => onEquipo(on ? '' : e.area)} className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-brand-50 ${on ? 'bg-brand-50 font-semibold text-brand-800' : 'text-slate-700'}`}>
                    <span className={`flex h-7 w-7 items-center justify-center rounded-lg ring-1 ring-inset ${a.chip}`}>
                      <Icon name={a.icono} className="h-4 w-4" />
                    </span>
                    <span className="flex-1">
                      {a.label} team
                      <span className="block text-xs font-normal text-slate-400">{e.personas.length ? e.personas.join(', ') : `${e.miembros.length} account(s)`}</span>
                    </span>
                    {on && <Icon name="check" className="h-4 w-4 text-brand-600" />}
                  </button>
                </li>
              )
            })}
            {gentesVisibles.length > 0 && <li className="px-2.5 pb-0.5 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">People</li>}
            {gentesVisibles.map((p) => {
              const on = personas.includes(p.user_id)
              const n = nombreCorto(p.correo, '?')
              return (
                <li key={p.user_id}>
                  <button type="button" role="option" aria-selected={on} onClick={() => alterna(p.user_id)} className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-brand-50 ${on ? 'bg-brand-50 font-semibold text-brand-800' : 'text-slate-700'}`}>
                    <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold uppercase ${colorAvatar(n)}`}>{n.charAt(0)}</span>
                    <span className="flex-1">
                      {n}
                      {p.user_id === miId && <span className="ml-1 font-normal text-slate-400">(me)</span>}
                      {!p.activo && <span className="ml-1 text-xs font-normal text-slate-400">(inactive)</span>}
                    </span>
                    {on && <Icon name="check" className="h-4 w-4 text-brand-600" />}
                  </button>
                </li>
              )
            })}
            {equiposVisibles.length === 0 && gentesVisibles.length === 0 && <li className="px-3 py-4 text-center text-xs text-slate-400">No match.</li>}
          </ul>
        </div>
      )}
    </div>
  )
}
