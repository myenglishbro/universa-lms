import { colorAvatar, nombreCorto } from '../../lib/tickets'

// Elegir responsables con un toque: cada persona del equipo es un botón con su inicial; los elegidos quedan marcados.
// `personal`: usuarios administrativos. `conservar`: responsables actuales aunque ya estén desactivados (para poder verlos y quitarlos).
export default function Personas({ personal, valor, onChange, miId, conservar = [], deshabilitado = false }) {
  const lista = personal.filter((p) => p.activo || conservar.includes(p.user_id) || valor.includes(p.user_id))
  const alternar = (id) => onChange(valor.includes(id) ? valor.filter((x) => x !== id) : [...valor, id])
  return (
    <div role="group" aria-label="Assignees" className="flex flex-wrap gap-1.5">
      {lista.map((p) => {
        const on = valor.includes(p.user_id)
        const n = nombreCorto(p.correo, '?')
        return (
          <button
            key={p.user_id}
            type="button"
            aria-pressed={on}
            disabled={deshabilitado}
            onClick={() => alternar(p.user_id)}
            title={p.correo}
            className={`inline-flex items-center gap-1.5 rounded-full py-1 pl-1 pr-3 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-60 ${
              on ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/30' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-brand-50 hover:ring-brand-200'
            }`}
          >
            <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold uppercase ${on ? 'bg-white/25 text-white' : colorAvatar(n)}`}>{n.charAt(0)}</span>
            {n}
            {p.user_id === miId && <span className={on ? 'text-white/70' : 'text-slate-400'}>(me)</span>}
            {!p.activo && <span className="text-xs opacity-70">(inactive)</span>}
          </button>
        )
      })}
      {lista.length === 0 && <p className="text-xs text-slate-500">There is no one to assign.</p>}
    </div>
  )
}
