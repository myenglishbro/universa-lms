import { useState } from 'react'
import { fmtMinutos, sinTerminar } from '../../lib/horasDocentes'
import { formatFecha } from '../../lib/salones'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import Card from '../ui/Card'
import Field from '../ui/Field'
import Modal from '../ui/Modal'
import EstadoAdicional from './EstadoAdicional'

// Aprobar (con los minutos que se reconocen) o rechazar una solicitud.
function Revisar({ fila, onClose, onGuardar, onBorrar }) {
  const [confirmaBorrar, setConfirmaBorrar] = useState(false)
  const [minutos, setMinutos] = useState(String(fila.minutos_aprobados ?? fila.minutos))
  const [motivo, setMotivo] = useState(fila.motivo_revision ?? '')
  const [guardando, setGuardando] = useState(false)
  const [falla, setFalla] = useState('')
  const n = Number(minutos)
  const valido = Number.isInteger(n) && n >= 1 && n <= fila.minutos
  const hayMotivo = motivo.trim().length >= 3
  const anticipada = sinTerminar(fila.fecha, fila.hora_inicio, fila.minutos)
  const ejecutar = async (decision) => {
    setGuardando(true)
    setFalla('')
    try {
      await onGuardar(decision, decision === 'aprobada' ? n : null, motivo)
      onClose()
    } catch (e) {
      setFalla(e.message)
      setGuardando(false)
    }
  }
  const borrar = async () => {
    setGuardando(true)
    setFalla('')
    try {
      await onBorrar()
      onClose()
    } catch (e) {
      setFalla(e.message)
      setGuardando(false)
    }
  }
  return (
    <Modal title="Review additional hours" subtitulo={`${fila.docente} · ${formatFecha(fila.fecha)} · ${fila.hora_inicio.slice(0, 5)}`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-slate-700">
          <strong>{fila.tipo}</strong> · {fmtMinutos(fila.minutos)} requested
          <span className="mt-1 block text-slate-500">{fila.descripcion}</span>
        </p>
        <Field label="Minutes to approve" type="number" min={1} max={fila.minutos} value={minutos} onChange={(e) => setMinutos(e.target.value)} />
        <Field label="Reason" hint="Required to reject or to approve fewer minutes. The teacher can read it." value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} />
        {anticipada && <p className="text-sm text-slate-600">This activity has not finished yet. You can approve it after it ends.</p>}
        {falla && (
          <p role="alert" className="text-sm text-rose-700">
            {falla}
          </p>
        )}
        {confirmaBorrar ? (
          <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
            <p>Delete this record permanently? It disappears for the teacher too and cannot be undone.</p>
            <div className="mt-2 flex gap-2">
              <Button type="button" onClick={borrar} disabled={guardando}>{guardando ? 'Deleting…' : 'Yes, delete'}</Button>
              <Button type="button" variant="secondary" onClick={() => setConfirmaBorrar(false)} disabled={guardando}>Keep it</Button>
            </div>
          </div>
        ) : (
          <Button type="button" variant="ghost" className="text-rose-700" onClick={() => setConfirmaBorrar(true)} disabled={guardando}>
            Delete (registered by mistake)
          </Button>
        )}
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="button" variant="ghost" onClick={() => ejecutar('rechazada')} disabled={guardando || !hayMotivo}>
            Reject
          </Button>
          <div className="flex gap-2">
            {fila.estado !== 'pendiente' && (
              <Button type="button" variant="ghost" onClick={() => ejecutar('pendiente')} disabled={guardando}>
                Back to pending
              </Button>
            )}
            <Button type="button" onClick={() => ejecutar('aprobada')} disabled={guardando || anticipada || !valido || (n < fila.minutos && !hayMotivo)}>
              {guardando ? 'Saving…' : 'Approve'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

// Solicitudes de horas adicionales: las pendientes (de cualquier fecha) y las ya revisadas del periodo mostrado.
export default function RevisionAdicionales({ lista, puedeEditar, servicio, onCambio }) {
  const [revisando, setRevisando] = useState(null)
  const [verTodas, setVerTodas] = useState(false)
  if (lista.error) return <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">Could not load the additional hours: {lista.error}</p>
  if (lista.datos.length === 0) return null
  const pendientes = lista.datos.filter((f) => f.estado === 'pendiente')
  const filas = verTodas ? lista.datos : pendientes
  return (
    <Card className="mb-5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          Additional hours {pendientes.length > 0 && <Badge color="peach">{pendientes.length} pending</Badge>}
        </p>
        <Button type="button" variant="ghost" className="px-3 py-1 text-xs" onClick={() => setVerTodas(!verTodas)}>
          {verTodas ? 'Show pending only' : `Show all (${lista.datos.length})`}
        </Button>
      </div>
      {filas.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">Nothing to review.</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {filas.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <div className="min-w-0">
                <p className="font-medium text-slate-900">
                  {f.docente} · {f.tipo}
                </p>
                <p className="text-xs text-slate-500">
                  {formatFecha(f.fecha)} {f.hora_inicio.slice(0, 5)} · {fmtMinutos(f.minutos)} · {f.descripcion}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <EstadoAdicional fila={f} />
                {puedeEditar && (
                  <Button type="button" variant="secondary" className="px-3 py-1 text-xs" onClick={() => setRevisando(f)}>
                    {f.estado === 'pendiente' ? 'Review' : 'Change'}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {revisando && (
        <Revisar
          fila={revisando}
          onClose={() => setRevisando(null)}
          onBorrar={async () => {
            await servicio.eliminarHoraAdicionalAdmin(revisando.id)
            await onCambio()
          }}
          onGuardar={async (decision, minutos, motivo) => {
            await servicio.revisarHoraAdicional(revisando.id, decision, minutos, motivo)
            await onCambio()
          }}
        />
      )}
    </Card>
  )
}
