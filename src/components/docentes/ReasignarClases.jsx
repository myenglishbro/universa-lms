import { useState } from 'react'
import { hoyLima } from '../../lib/horasDocentes'
import Button from '../ui/Button'
import Field from '../ui/Field'
import Modal from '../ui/Modal'

// Para un cambio de docente: las clases hasta una fecha pasan a pagarse a quien realmente las dictó.
export default function ReasignarClases({ salon, docentes, onClose, onGuardar }) {
  const [docente, setDocente] = useState('')
  const [hasta, setHasta] = useState(hoyLima())
  const [guardando, setGuardando] = useState(false)
  const [falla, setFalla] = useState('')
  const [movidas, setMovidas] = useState(null)
  const enviar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    setFalla('')
    try {
      setMovidas(await onGuardar(docente, hasta))
    } catch (err) {
      setFalla(err.message)
    }
    setGuardando(false)
  }
  return (
    <Modal title="Who taught the earlier classes?" subtitulo={salon.salon} onClose={onClose}>
      {movidas !== null ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-700">{movidas} class(es) moved.</p>
          <div className="flex justify-end">
            <Button type="button" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={enviar} className="space-y-4">
          <Field label="Teacher who taught them" required value={docente} onChange={(e) => setDocente(e.target.value)} options={[{ value: '', label: 'Choose a teacher…' }, ...[...docentes].sort((a, b) => a.nombre.localeCompare(b.nombre)).map((d) => ({ value: d.id, label: d.nombre }))]} />
          <Field label="All classes up to (included)" type="date" required max={hoyLima()} value={hasta} onChange={(e) => setHasta(e.target.value)} />
          <p className="text-xs text-slate-500">It affects every class of this classroom up to that date, in any period. Classes with an entry mark and periods already paid do not change.</p>
          {falla && (
            <p role="alert" className="text-sm text-rose-700">
              {falla}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={guardando || !docente}>
              {guardando ? 'Saving…' : 'Move classes'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
