import { useState } from 'react'
import { createPortal } from 'react-dom'
import Button from '../ui/Button'
import { inputClass } from '../ui/Field'
import Icon from '../ui/Icon'
import Modal from '../ui/Modal'
import { guardarCambioCourseAdvance } from '../../services/courseAdvance'

// Editar las actividades de una clase: solo en este salón, o en el temario base del nivel (todos sus salones).
export default function EditorClase({ salonId, numero, clase, onClose }) {
  const [lineas, setLineas] = useState(() => clase.lines.map((l, i) => ({ id: i, t: l.t, m: l.m ?? '', fuerte: l.fw >= 700 })))
  const [alcance, setAlcance] = useState(clase.editado === 'base' ? 'base' : 'salon')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const cambiar = (id, campo, valor) => setLineas((x) => x.map((l) => (l.id === id ? { ...l, [campo]: valor } : l)))
  const agregar = () => setLineas((x) => [...x, { id: Math.max(-1, ...x.map((l) => l.id)) + 1, t: '', m: '', fuerte: false }])
  const subir = (i) => setLineas((x) => x.map((l, j) => (j === i - 1 ? x[i] : j === i ? x[i - 1] : l)))

  const enviar = async (valor) => {
    setGuardando(true)
    setError('')
    try {
      await guardarCambioCourseAdvance({ salonId, clase: numero, firma: alcance === 'base' ? clase.firma : null, lineas: valor })
      onClose()
    } catch (e) {
      setError(e.message)
      setGuardando(false)
    }
  }
  const guardar = () => {
    const limpias = lineas.filter((l) => l.t.trim()).map((l) => ({ t: l.t.trim(), fw: l.fuerte ? 700 : 400, ...(l.m.trim() ? { m: l.m.trim() } : {}) }))
    if (!limpias.length) return setError('Add at least one activity')
    enviar(limpias)
  }
  const puedeRestaurar = alcance === 'base' ? clase.hayBase : clase.editado === 'salon'

  return createPortal(
    // En el body para quedar encima del Course Advance; sus clics no deben llegar a la ventana de abajo.
    <div onClick={(e) => e.stopPropagation()}>
      <Modal wide title={`Edit class ${numero}`} subtitulo={clase.titulo} onClose={onClose}>
        <fieldset className="mb-4 grid gap-2 sm:grid-cols-2">
          <legend className="mb-1 text-sm font-medium text-slate-900">Apply the change to</legend>
          {[
            ['salon', 'Only this classroom', 'Its teacher and students see it.'],
            ['base', 'Base syllabus of the level', 'Every classroom of this level with this same class.'],
          ].map(([valor, titulo, detalle]) => (
            <label key={valor} className={`cursor-pointer rounded-xl border p-3 ${alcance === valor ? 'border-brand-600 bg-brand-50' : 'border-slate-200'}`}>
              <input type="radio" name="alcance" className="sr-only" checked={alcance === valor} onChange={() => setAlcance(valor)} />
              <span className="block text-sm font-semibold text-slate-900">{titulo}</span>
              <span className="block text-xs text-slate-500">{detalle}</span>
            </label>
          ))}
        </fieldset>
        {alcance === 'base' && clase.editado === 'salon' && <p className="mb-3 text-xs text-peach-700">This classroom has its own change for this class, which stays on top of the base syllabus.</p>}

        <ul className="space-y-2">
          {lineas.map((l, i) => (
            <li key={l.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2">
              <input value={l.t} onChange={(e) => cambiar(l.id, 't', e.target.value)} maxLength={500} placeholder="Activity" aria-label="Activity" className={`${inputClass} min-w-48 flex-1`} />
              <input value={l.m} onChange={(e) => cambiar(l.id, 'm', e.target.value)} maxLength={20} placeholder="Minutes" aria-label="Minutes" className={`${inputClass} w-24`} />
              <label className="flex items-center gap-1 text-xs text-slate-600">
                <input type="checkbox" checked={l.fuerte} onChange={(e) => cambiar(l.id, 'fuerte', e.target.checked)} className="accent-brand-600" /> Bold
              </label>
              <button type="button" disabled={i === 0} onClick={() => subir(i)} className="p-1 text-slate-400 hover:text-brand-700 disabled:opacity-30" aria-label="Move up">
                <Icon name="up" className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => setLineas((x) => x.filter((y) => y.id !== l.id))} className="p-1 text-slate-400 hover:text-red-600" aria-label="Remove activity">
                <Icon name="close" className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
        <Button type="button" variant="ghost" className="mt-2 px-2 py-1 text-xs" onClick={agregar}>
          <Icon name="plus" className="h-4 w-4" /> Add activity
        </Button>

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        <div className="mt-4 flex flex-wrap justify-between gap-2">
          {puedeRestaurar ? (
            <Button type="button" variant="ghost" disabled={guardando} onClick={() => enviar(null)}>
              Restore original
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" disabled={guardando} onClick={guardar}>
              {guardando ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>,
    document.body,
  )
}
