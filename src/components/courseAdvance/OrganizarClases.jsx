import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import Button from '../ui/Button'
import Icon from '../ui/Icon'
import Modal from '../ui/Modal'
import { contenidoDeClases } from '../../lib/courseAdvanceCambios'
import { PEDIDO_JSON, importarClases } from '../../lib/courseAdvanceImportar'
import { guardarOrdenCourseAdvance } from '../../services/courseAdvance'

// Repartir las sesiones entre unidades: copiar (una clase más), quitar (una menos) y mover.
// El calendario tiene un número fijo de clases, así que solo se guarda cuando el total coincide.
export default function OrganizarClases({ ca, salonId, onClose }) {
  const [total, setTotal] = useState(ca.clases.length) // cambia al importar un temario completo
  const [lista, setLista] = useState(() => contenidoDeClases(ca.clases).map((c, i) => ({ ...c, id: i })))
  const [base, setBase] = useState(ca.ordenado === 'base')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const diferencia = lista.length - total
  const [arrastrada, setArrastrada] = useState(null) // posición de la clase que se arrastra
  const [sobre, setSobre] = useState(null) // posición donde caería
  const [importando, setImportando] = useState(false)
  const [texto, setTexto] = useState('')
  const [aviso, setAviso] = useState('')

  // Soltar: la clase toma el lugar de destino y pasa a ser de esa unidad.
  const soltar = (destino) => {
    if (arrastrada !== null && arrastrada !== destino) {
      setLista((x) => {
        const y = [...x]
        const [c] = y.splice(arrastrada, 1)
        y.splice(destino, 0, { ...c, seccion: x[destino].seccion, titulo: x[destino].titulo })
        return y
      })
    }
    setArrastrada(null)
    setSobre(null)
  }
  const importar = () => {
    setError('')
    setAviso('')
    try {
      const r = importarClases(lista, texto)
      setLista(r.lista)
      if (r.completo) {
        setTotal(r.lista.length)
        setBase(false)
      } else if (diferencia) setTotal(lista.length)
      setImportando(false)
      setTexto('')
      setAviso(`${r.cambiadas} classes loaded from the file. Check them and press Save.`)
    } catch (e) {
      setError(e.message)
    }
  }

  // Bloques seguidos de la misma unidad o sección, con su número de clases.
  const bloques = useMemo(() => {
    const r = []
    lista.forEach((c, i) => {
      const nombre = c.seccion?.title ?? c.titulo ?? 'Classes'
      if (r.at(-1)?.nombre !== nombre) r.push({ nombre, items: [] })
      r.at(-1).items.push({ c, i })
    })
    return r
  }, [lista])

  const copiar = (i) => setLista((x) => [...x.slice(0, i + 1), { ...x[i], id: Math.max(...x.map((c) => c.id)) + 1 }, ...x.slice(i + 1)])
  const quitar = (i) => setLista((x) => x.filter((_, j) => j !== i))
  const mover = (i, d) =>
    setLista((x) => {
      const y = [...x]
      ;[y[i], y[i + d]] = [y[i + d], y[i]]
      // Al cruzar de bloque, la clase pasa a ser de ese bloque.
      y[i + d] = { ...y[i + d], seccion: x[i + d].seccion, titulo: x[i + d].titulo }
      y[i] = { ...y[i], seccion: x[i].seccion, titulo: x[i].titulo }
      return y
    })

  const enviar = async (clases) => {
    setGuardando(true)
    setError('')
    try {
      await guardarOrdenCourseAdvance({ salonId, firma: ca.firmaCurso, base, clases })
      onClose()
    } catch (e) {
      setError(e.message)
      setGuardando(false)
    }
  }

  return createPortal(
    <div onClick={(e) => e.stopPropagation()}>
      <Modal wide="xl" title="Organize classes" subtitulo="Give a unit more classes and take them from another" onClose={onClose}>
        <div className="mb-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-3">
          {[
            ['plus', 'Copy', 'adds one more class to that unit. Then edit its content.'],
            ['trash', 'Remove', 'takes one class away from a unit.'],
            ['menu', 'Drag', 'hold a class and drop it where you want it.'],
          ].map(([icono, titulo, texto]) => (
            <p key={titulo} className="flex gap-2 rounded-xl bg-brand-50 p-2.5">
              <Icon name={icono} className="h-4 w-4 shrink-0 text-brand-600" />
              <span>
                <strong className="text-slate-900">{titulo}</strong> {texto}
              </span>
            </p>
          ))}
        </div>

        <div className="mb-3 rounded-xl border border-brand-100 p-3">
          <button type="button" aria-expanded={importando} onClick={() => setImportando((x) => !x)} className="flex w-full items-center gap-2 text-sm font-semibold text-brand-700">
            <Icon name="inbox" className="h-4 w-4" /> Import from a PDF (with JSON)
            <Icon name={importando ? 'up' : 'down'} className="ml-auto h-4 w-4" />
          </button>
          {importando && (
            <div className="mt-3 space-y-2 text-xs text-slate-600">
              <p>1. Copy the instructions. 2. Paste them in an AI chat (Claude, ChatGPT) and attach your PDF. 3. Paste the answer here.</p>
              <Button type="button" variant="secondary" className="px-3 py-1 text-xs" onClick={() => navigator.clipboard.writeText(PEDIDO_JSON(total)).then(() => setAviso('Instructions copied.'))}>
                <Icon name="copy" className="h-3.5 w-3.5" /> Copy instructions
              </Button>
              <input type="file" accept=".json,.txt,application/json" aria-label="JSON file" onChange={(e) => e.target.files[0]?.text().then(setTexto)} className="block text-xs" />
              <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows="5" placeholder='{ "classes": [ … ] }' aria-label="JSON" className="w-full rounded-xl border border-slate-200 p-2 font-mono text-xs" />
              <Button type="button" className="px-3 py-1 text-xs" disabled={!texto.trim()} onClick={importar}>
                Load classes
              </Button>
            </div>
          )}
        </div>
        {aviso && <p className="mb-2 text-sm font-medium text-emerald-700">{aviso}</p>}
        {error && <p className="mb-2 text-sm font-medium text-red-600">{error}</p>}

        <div className="max-h-[50dvh] space-y-3 overflow-auto pr-1">
          {bloques.map((b) => (
            <section key={b.items[0].c.id}>
              <h3 className="sticky top-0 z-10 flex items-center justify-between bg-white py-1 text-sm font-bold text-brand-700">
                {b.nombre}
                <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs">
                  {b.items.length} {b.items.length === 1 ? 'class' : 'classes'}
                </span>
              </h3>
              <ul className="space-y-1">
                {b.items.map(({ c, i }) => (
                  <li
                    key={c.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData('text/plain', String(c.id)) // Firefox no inicia el arrastre sin datos
                      setArrastrada(i)
                    }}
                    onDragOver={(e) => {
                      if (arrastrada === null) return
                      e.preventDefault()
                      setSobre(i)
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      soltar(i)
                    }}
                    onDragEnd={() => {
                      setArrastrada(null)
                      setSobre(null)
                    }}
                    className={`flex cursor-grab items-center gap-2 rounded-xl border px-2 py-1.5 transition active:cursor-grabbing ${arrastrada === i ? 'opacity-40' : ''} ${sobre === i && arrastrada !== i ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-300' : 'border-slate-200 bg-white'}`}
                  >
                    <Icon name="menu" className="h-4 w-4 shrink-0 text-slate-300" />
                    <span className={`flex h-8 w-10 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${i < total ? 'bg-slate-100 text-slate-700' : 'bg-red-100 text-red-700'}`}>{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{c.lines.map((l) => l.t).join(' · ')}</span>
                    {[
                      ['up', 'Move earlier', () => mover(i, -1), i === 0],
                      ['down', 'Move later', () => mover(i, 1), i === lista.length - 1],
                      ['plus', 'Copy class', () => copiar(i), false],
                      ['trash', 'Remove class', () => quitar(i), lista.length === 1],
                    ].map(([icono, texto, accion, bloqueado]) => (
                      <button key={icono} type="button" onClick={accion} disabled={bloqueado} title={texto} aria-label={`${texto} ${i + 1}`} className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-30">
                        <Icon name={icono} className="h-4 w-4" />
                      </button>
                    ))}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <p className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${diferencia ? 'bg-peach-50 text-peach-700' : 'bg-emerald-50 text-emerald-700'}`}>
          <Icon name={diferencia ? 'alert' : 'check'} className="h-4 w-4" />
          {lista.length} of {total} classes. {diferencia > 0 ? `Remove ${diferencia}.` : diferencia < 0 ? `Add ${-diferencia}.` : 'Ready to save.'}
        </p>
        <label className="mt-2 flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={base} onChange={(e) => setBase(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-600" />
          <span>
            Use for the base syllabus
            <span className="block text-xs text-slate-500">All classrooms with this same level, duration and cycle. Unchecked: only this classroom.</span>
          </span>
        </label>
        <p className="mt-2 text-xs text-slate-500">Saving or restoring replaces the single-class edits of this classroom (what you see here already includes them).</p>
        <div className="mt-3 flex flex-wrap justify-between gap-2">
          {ca.ordenado ? (
            <Button type="button" variant="ghost" disabled={guardando} onClick={() => enviar(null)}>
              Restore original order
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" disabled={guardando || diferencia !== 0} onClick={() => enviar(lista.map((c) => ({ titulo: c.titulo, kind: c.kind, lines: c.lines, seccion: c.seccion, ...(c.completo ? { completo: true, note: c.note ?? '', week: c.week, month: c.month } : {}) })))}>
              {guardando ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>,
    document.body,
  )
}
