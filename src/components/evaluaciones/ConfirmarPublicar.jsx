import Button from '../ui/Button'
import Modal from '../ui/Modal'

// Confirmación antes de publicar: publicar hace visible la nota al estudiante y solo se deshace con una corrección con motivo.
export default function ConfirmarPublicar({ publicar, pendientes = 0, detalle, ocupado = false, onConfirmar, onClose }) {
  return (
    <Modal title={`Publish ${publicar} grade${publicar === 1 ? '' : 's'}?`} onClose={onClose}>
      <div className="space-y-3 text-sm text-slate-700">
        <p>
          Students will see {publicar === 1 ? 'this grade' : 'these grades'} right away. A published grade can only be changed later with a correction and a reason.
        </p>
        {detalle && <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">{detalle}</p>}
        {pendientes > 0 && <p className="text-xs text-slate-500">{pendientes} without a complete grade will stay pending.</p>}
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={ocupado} onClick={onConfirmar} autoFocus>
            Publish
          </Button>
        </div>
      </div>
    </Modal>
  )
}
