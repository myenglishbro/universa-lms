import { useState } from 'react'
import Button from '../ui/Button'
import { mensajeDisponibilidad } from '../../lib/docentesLibres'

// Copia texto al portapapeles; si el navegador no deja (sin HTTPS o sin permiso) usa el método antiguo.
async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    const t = document.createElement('textarea')
    t.value = texto
    t.setAttribute('readonly', '')
    t.style.position = 'fixed'
    t.style.opacity = '0'
    document.body.appendChild(t)
    t.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    document.body.removeChild(t)
    return ok
  }
}

// Mensaje listo para pegar (WhatsApp, correo…) con los docentes libres que dio la búsqueda, ANTES de reservar.
// `bloques`: [{ etiqueta, libres: [nombres], confirmar: [nombres] }]. El texto se puede ajustar a mano antes de copiarlo.
export default function MensajeLibres({ bloques, titulo = '' }) {
  const [incluirConfirmar, setIncluirConfirmar] = useState(false)
  const [editado, setEditado] = useState(null) // null = usar el texto generado
  const [copiado, setCopiado] = useState('')
  const hayConfirmar = bloques.some((b) => (b.confirmar ?? []).length > 0)
  const generado = mensajeDisponibilidad(bloques, { titulo, incluirConfirmar })
  const texto = editado ?? generado
  const hayLibres = bloques.some((b) => (b.libres ?? []).length > 0 || (incluirConfirmar && (b.confirmar ?? []).length > 0))

  const alCopiar = async () => {
    setCopiado((await copiar(texto)) ? 'ok' : 'error')
    setTimeout(() => setCopiado(''), 2500)
  }

  return (
    <section className="mt-5 rounded-2xl border border-brand-200 bg-brand-50/40 p-4" aria-label="Message to share">
      <h3 className="text-sm font-semibold text-slate-900">Message to share</h3>
      <p className="mt-0.5 text-xs text-slate-500">Copy it and paste it in WhatsApp or wherever you coordinate, before reserving. You can edit it first.</p>
      {hayConfirmar && (
        <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
          <input
            type="checkbox"
            checked={incluirConfirmar}
            onChange={(e) => {
              setIncluirConfirmar(e.target.checked)
              setEditado(null)
            }}
            className="h-4 w-4 rounded border-slate-300 text-brand-600"
          />
          Also include teachers with no availability on record (marked “por confirmar”)
        </label>
      )}
      <textarea
        aria-label="Message text"
        value={texto}
        onChange={(e) => setEditado(e.target.value)}
        rows={Math.min(14, Math.max(5, texto.split('\n').length + 1))}
        className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Button onClick={alCopiar} disabled={!hayLibres && editado === null}>
          Copy message
        </Button>
        {editado !== null && (
          <button type="button" onClick={() => setEditado(null)} className="text-xs font-medium text-brand-700 hover:underline">
            Restore original text
          </button>
        )}
        <span role="status" className={`text-sm ${copiado === 'error' ? 'text-red-600' : 'text-brand-700'}`}>
          {copiado === 'ok' ? 'Copied. Paste it where you need it.' : copiado === 'error' ? 'Could not copy: select the text and copy it by hand.' : ''}
        </span>
      </div>
    </section>
  )
}
