import { useCallback, useState } from 'react'
import useCarga from '../../hooks/useCarga'
import { fmtSoles, hoyLima, sinTerminar } from '../../lib/horasDocentes'
import Button from '../ui/Button'
import Field from '../ui/Field'
import Modal from '../ui/Modal'

// Administración registra las horas de un docente: lo ya trabajado entra aprobado; lo que aún no termina queda pendiente.
export default function AgregarAdicional({ docentes, servicio, onClose, onGuardado }) {
  const cargar = useCallback(() => servicio.tiposAdicionales(), [servicio])
  const tipos = useCarga(cargar, [])
  const [form, setForm] = useState({ docente: '', tipo: '', fecha: hoyLima(), hora: '', minutos: '60', descripcion: '' })
  const [guardando, setGuardando] = useState(false)
  const [falla, setFalla] = useState('')
  const tipo = tipos.datos.find((t) => t.id === form.tipo) ?? tipos.datos[0]
  const minutos = Number(form.minutos)
  const anticipada = Boolean(form.fecha && form.hora) && sinTerminar(form.fecha, form.hora, minutos)
  const campo = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) })
  const activos = docentes.filter((d) => d.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre))
  // Categoría nueva (null = formulario cerrado).
  const [nueva, setNueva] = useState(null)
  const crear = async () => {
    setGuardando(true)
    setFalla('')
    try {
      const id = await servicio.crearTipoAdicional(nueva.nombre, Number(nueva.precio))
      await tipos.recargar()
      setForm((f) => ({ ...f, tipo: id }))
      setNueva(null)
    } catch (err) {
      setFalla(err.message)
    }
    setGuardando(false)
  }
  const campoNueva = (k) => ({ value: nueva[k], onChange: (e) => setNueva({ ...nueva, [k]: e.target.value }), onKeyDown: (e) => e.key === 'Enter' && e.preventDefault() })
  const enviar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    setFalla('')
    try {
      await servicio.agregarHoraAdicionalAdmin({ ...form, tipo: tipo.id, minutos })
      await onGuardado()
      onClose()
    } catch (err) {
      setFalla(err.message)
      setGuardando(false)
    }
  }
  return (
    <Modal title="Add additional hours" subtitulo={anticipada ? 'Saved as pending: approve them after the activity ends' : 'They are saved as approved'} onClose={onClose}>
      <form onSubmit={enviar} className="space-y-4">
        <Field label="Teacher" required options={[{ value: '', label: 'Choose a teacher…' }, ...activos.map((d) => ({ value: d.id, label: d.nombre }))]} {...campo('docente')} />
        <Field label="Activity" options={tipos.datos.map((t) => ({ value: t.id, label: t.nombre }))} {...campo('tipo')} />
        {nueva ? (
          <div className="space-y-3 rounded-xl border border-slate-200 p-3">
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <Field label="Category name" maxLength={60} placeholder="Work meeting" autoFocus {...campoNueva('nombre')} />
              <Field label="Rate per hour (S/)" type="number" min={0} max={999} step="0.01" {...campoNueva('precio')} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setNueva(null)}>
                Cancel category
              </Button>
              <Button type="button" variant="secondary" onClick={crear} disabled={guardando || nueva.nombre.trim().length < 3 || nueva.precio === ''}>
                Save category
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" variant="ghost" className="px-3 py-1 text-xs" onClick={() => setNueva({ nombre: '', precio: '13' })}>
            + New category
          </Button>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Date" type="date" required {...campo('fecha')} />
          <Field label="Start time" type="time" required {...campo('hora')} />
          <Field label="Minutes" type="number" min={5} max={tipo?.max_minutos} required {...campo('minutos')} />
        </div>
        <Field label="Work done" as="textarea" rows={3} minLength={3} maxLength={300} required {...campo('descripcion')} />
        {tipo && minutos > 0 && (
          <p className="text-sm text-slate-600">
            Amount: <strong>{fmtSoles((minutos / 60) * tipo.precio_hora)}</strong> ({fmtSoles(tipo.precio_hora)} / h)
          </p>
        )}
        {(falla || tipos.error) && (
          <p role="alert" className="text-sm text-rose-700">
            {falla || tipos.error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={guardando || !tipo || Boolean(nueva)}>
            {guardando ? 'Saving…' : 'Add hours'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
