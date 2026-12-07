import { useState } from 'react'
import { formatFecha } from '../../lib/salones'
import Button from '../ui/Button'
import Field from '../ui/Field'
import Modal from '../ui/Modal'

// Administración asigna (o quita) el suplente de una clase concreta.
export default function AsignarReemplazo({ clase, actual, docentes, servicio, onClose, onGuardado }) {
  const [docente, setDocente] = useState(actual?.docente_id ?? '')
  const [hasta, setHasta] = useState(actual?.acceso_hasta ?? clase.fecha)
  const [nota, setNota] = useState(actual?.nota ?? '')
  const [guardando, setGuardando] = useState(false)
  const [falla, setFalla] = useState('')
  const ejecutar = async (accion) => {
    setGuardando(true)
    setFalla('')
    try {
      await accion()
      await onGuardado()
      onClose()
    } catch (e) {
      setFalla(e.message)
      setGuardando(false)
    }
  }
  const enviar = (e) => {
    e.preventDefault()
    ejecutar(() => servicio.asignarReemplazo(clase.sesion_id, docente, hasta, nota))
  }
  return (
    <Modal title="Substitute teacher" subtitulo={`Class ${clase.numero} · ${formatFecha(clase.fecha)} · ${clase.hora_inicio.slice(0, 5)}–${clase.hora_fin.slice(0, 5)}`} onClose={onClose}>
      <form onSubmit={enviar} className="space-y-4">
        <Field label="Who covers this class" required value={docente} onChange={(e) => setDocente(e.target.value)} options={[{ value: '', label: 'Choose a teacher…' }, ...docentes.map((d) => ({ value: d.id, label: d.nombre }))]} />
        <Field label="Access until" type="date" required min={clase.fecha} value={hasta} onChange={(e) => setHasta(e.target.value)} hint="By default only the class day. Extend it if they have to grade afterwards." />
        <Field label="Note (optional)" maxLength={300} value={nota} onChange={(e) => setNota(e.target.value)} />
        <p className="text-xs text-slate-500">This class is paid to the substitute, not to the classroom teacher. During the access days the substitute can manage the classroom, including grades.</p>
        {falla && (
          <p role="alert" className="text-sm text-rose-700">
            {falla}
          </p>
        )}
        <div className="flex flex-wrap justify-between gap-2">
          {actual ? (
            <Button type="button" variant="ghost" disabled={guardando} onClick={() => ejecutar(() => servicio.quitarReemplazo(clase.sesion_id))}>
              Remove substitute
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={guardando || !docente}>
              {guardando ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
