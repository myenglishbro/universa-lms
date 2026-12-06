import { useState } from 'react'
import Button from '../ui/Button'
import Icon from '../ui/Icon'
import Modal from '../ui/Modal'
import { inputClass } from '../ui/Field'
import { AREAS } from '../../lib/tickets'
import { guardarEquipo } from '../../services/tickets'
import Personas from './Personas'

// Editor de un equipo: qué cuentas lo integran y, si una cuenta la comparten varias personas, sus nombres.
function Editor({ equipo, personal, miId, onGuardado }) {
  const [miembros, setMiembros] = useState(equipo.miembros)
  const [nombres, setNombres] = useState(equipo.personas.join(', '))
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [listo, setListo] = useState(false)
  const lista = nombres.split(',').map((n) => n.trim()).filter(Boolean)

  const guardar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    setError('')
    setListo(false)
    try {
      await guardarEquipo(equipo.area, lista, miembros)
      await onGuardado()
      setListo(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-5">
      <div>
        <p className="text-sm font-semibold text-slate-900">Which accounts are in this team?</p>
        <p className="mb-2 text-xs text-slate-500">Everyone in the team sees its tickets as theirs and gets the notifications.</p>
        <Personas personal={personal} valor={miembros} miId={miId} conservar={equipo.miembros} onChange={setMiembros} />
      </div>
      <label className="block">
        <span className="text-sm font-semibold text-slate-900">People behind the account (optional)</span>
        <span className="mb-2 block text-xs text-slate-500">Use it when one account is shared. Separate the names with commas. Inside a ticket, someone can mark “Taken by” one of these names.</span>
        <input value={nombres} onChange={(e) => setNombres(e.target.value)} placeholder="E.g.: Geraldine, Yoland" maxLength={200} className={inputClass} />
      </label>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="flex items-center justify-end gap-3">
        {listo && <span className="mr-auto text-sm text-emerald-700">Saved.</span>}
        <Button type="submit" disabled={guardando}>
          {guardando ? 'Saving…' : 'Save team'}
        </Button>
      </div>
    </form>
  )
}

// Pantalla para administradores: un equipo por área. `equipos`: [{ area, personas, miembros }].
export default function EquiposAdmin({ equipos, personal, miId, onCerrar, onGuardado }) {
  const [area, setArea] = useState(AREAS[0].value)
  const actual = equipos.find((e) => e.area === area) ?? { area, personas: [], miembros: [] }
  return (
    <Modal title="Teams" subtitulo="Group accounts by area so a ticket can go to a team instead of tagging several people." wide onClose={onCerrar}>
      <div className="mb-5 flex flex-wrap gap-1.5" role="tablist" aria-label="Team">
        {AREAS.map((a) => {
          const on = a.value === area
          const n = equipos.find((e) => e.area === a.value)?.miembros.length ?? 0
          return (
            <button key={a.value} type="button" role="tab" aria-selected={on} onClick={() => setArea(a.value)} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${on ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/30' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-brand-50'}`}>
              <Icon name={a.icono} className="h-4 w-4" /> {a.label}
              <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${on ? 'bg-white/25' : 'bg-slate-100 text-slate-500'}`}>{n}</span>
            </button>
          )
        })}
      </div>
      <Editor key={area + JSON.stringify(actual)} equipo={actual} personal={personal} miId={miId} onGuardado={onGuardado} />
    </Modal>
  )
}
