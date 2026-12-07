import { useState } from 'react'
import { fmtMinutos } from '../../lib/horasDocentes'
import { formatFecha } from '../../lib/salones'
import Button from '../ui/Button'
import Field from '../ui/Field'
import Modal from '../ui/Modal'

// Administración da por dictadas las clases que el docente justificó y no pudo marcar.
export default function MarcarDictadas({ docente, clases, onClose, onGuardar }) {
  const [elegidas, setElegidas] = useState([])
  const [motivo, setMotivo] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [falla, setFalla] = useState('')
  const alternar = (id) => setElegidas((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]))
  const minutos = clases.filter((c) => elegidas.includes(c.sesion_id)).reduce((t, c) => t + c.minutos_programados, 0)
  const enviar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    setFalla('')
    try {
      await onGuardar(elegidas, motivo)
      onClose()
    } catch (err) {
      setFalla(err.message)
      setGuardando(false)
    }
  }
  return (
    <Modal title="Add classes without entry mark" subtitulo={docente} onClose={onClose}>
      <form onSubmit={enviar} className="space-y-4">
        <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
          {clases.map((c) => (
            <li key={c.sesion_id}>
              <label className="flex items-start gap-3 px-3 py-2 text-sm">
                <input type="checkbox" className="mt-1" checked={elegidas.includes(c.sesion_id)} onChange={() => alternar(c.sesion_id)} />
                <span>
                  <span className="block font-medium text-slate-900">{c.salon}</span>
                  <span className="text-xs text-slate-500">
                    {formatFecha(c.fecha)} · {c.hora_inicio.slice(0, 5)}–{c.hora_fin.slice(0, 5)} · {fmtMinutos(c.minutos_programados)}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <Field label="Reason" required minLength={3} maxLength={300} placeholder="E.g. The website was down; confirmed with the teacher" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        <p className="text-sm text-slate-600">
          Selected: <strong>{elegidas.length}</strong> · {fmtMinutos(minutos)}
        </p>
        {falla && (
          <p role="alert" className="text-sm text-rose-700">
            {falla}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={guardando || elegidas.length === 0 || motivo.trim().length < 3}>
            {guardando ? 'Saving…' : 'Add hours'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
