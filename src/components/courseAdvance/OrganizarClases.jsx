import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import Button from '../ui/Button'
import { inputClass } from '../ui/Field'
import Icon from '../ui/Icon'
import Modal from '../ui/Modal'
import { contenidoDeClases } from '../../lib/courseAdvanceCambios'
import { PEDIDO_JSON, importarClases } from '../../lib/courseAdvanceImportar'
import { formatFecha } from '../../lib/salones'
import { ajustarCalendario, guardarOrdenCourseAdvance } from '../../services/courseAdvance'

// Repartir las sesiones: agregar, copiar, quitar, mover y editar cada clase ahí mismo.
// El calendario tiene sus propias fechas: si el total cambia se avisa, porque el contenido se asigna por orden de clase.
export default function OrganizarClases({ ca, salonId, onClose }) {
  const total = ca.clases.length
  const [lista, setLista] = useState(() => contenidoDeClases(ca.clases).map((c, i) => ({ ...c, id: i, note: c.note ?? ca.clases[i].note ?? '' })))
  const [editando, setEditando] = useState(null) // id de la clase abierta para editar
  const [revision, setRevision] = useState(null) // lista con la que se calculó la confirmación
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
      setEditando(null)
      if (r.completo) setBase(false)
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

  const nuevoId = (x) => Math.max(-1, ...x.map((c) => c.id)) + 1
  const copiar = (i) => setLista((x) => [...x.slice(0, i + 1), { ...x[i], id: nuevoId(x), note: '' }, ...x.slice(i + 1)])
  // Clase en blanco en la misma unidad, abierta para escribir.
  const agregar = (i) => {
    const id = nuevoId(lista)
    setLista((x) => {
      const nueva = { ...x[i], id, note: '', kind: 'unit', lines: [{ t: '', fw: 400 }] }
      return [...x.slice(0, i + 1), nueva, ...x.slice(i + 1)]
    })
    setEditando(id)
  }
  const editar = (id, cambios) => setLista((x) => x.map((c) => (c.id === id ? { ...c, ...cambios } : c)))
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

  const [calendario, setCalendario] = useState(null) // { datos, clases, cerrar }: falta confirmar el cambio de fechas

  const enviar = async (clases, cerrar = true, ajustar = false) => {
    setGuardando(true)
    setError('')
    setAviso('')
    try {
      await guardarOrdenCourseAdvance({ salonId, firma: ca.firmaCurso, base, clases })
      if (ajustar) await ajustarCalendario(salonId, clases.length, true)
      setCalendario(null)
      if (cerrar) return onClose()
      setEditando(null)
      setAviso(ajustar ? 'Saved. The calendar was updated: reload the classroom to see the new dates.' : 'Saved.')
    } catch (e) {
      setError(e.message)
    }
    setGuardando(false)
  }
  const guardar = async (cerrar) => {
    const limpia = lista.map((c) => ({ ...c, lines: c.lines.filter((l) => l.t.trim()) }))
    const vacia = limpia.findIndex((c) => !c.lines.length)
    if (vacia >= 0) return setError(`Class ${vacia + 1} has no activities. Write one or remove the class.`)
    // Con otra cantidad de clases (o un temario importado) se guarda como temario completo, con sus avisos.
    const completo = lista.length !== ca.totalGenerado || lista.some((c) => c.completo)
    setLista(limpia)
    if (base && limpia.length !== ca.totalGenerado) return setError(`The base syllabus must keep ${ca.totalGenerado} classes: other classrooms have that many dates. Uncheck it to change only this one.`)
    const clases = limpia.map((c) => ({ titulo: c.titulo, kind: c.kind, lines: c.lines, seccion: c.seccion, ...(completo ? { completo: true, note: c.note ?? '', week: c.week, month: c.month } : {}) }))
    // El calendario manda para las horas y el pago: si no coincide, se muestra cómo quedaría y se pide confirmación.
    setGuardando(true)
    setError('')
    try {
      const datos = await ajustarCalendario(salonId, clases.length)
      if (datos.actual === clases.length || (datos.actual === 0 && !datos.paquete)) return await enviar(clases, cerrar, datos.actual === 0)
      setRevision(limpia)
      setCalendario({ datos, clases, cerrar })
    } catch (e) {
      setError(e.message)
    }
    setGuardando(false)
  }

  return createPortal(
    <div onClick={(e) => e.stopPropagation()}>
      <Modal wide="xl" title="Organize classes" subtitulo="Give a unit more classes and take them from another" onClose={onClose}>
        <div className="mb-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-3">
          {[
            ['plus', 'Add', 'a new empty class. Write what is done and save.'],
            ['pencil', 'Edit', 'change a class right here. Copy and remove are next to it.'],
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
                    draggable={editando !== c.id}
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
                    className={`flex cursor-grab flex-wrap items-center gap-2 rounded-xl border px-2 py-1.5 transition active:cursor-grabbing ${arrastrada === i ? 'opacity-40' : ''} ${sobre === i && arrastrada !== i ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-300' : 'border-slate-200 bg-white'}`}
                  >
                    <Icon name="menu" className="h-4 w-4 shrink-0 text-slate-300" />
                    <span className="flex h-8 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-700">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{c.lines.map((l) => l.t).filter(Boolean).join(' · ') || 'New class'}</span>
                    {[
                      ['pencil', 'Edit class', () => setEditando(editando === c.id ? null : c.id), false],
                      ['up', 'Move earlier', () => mover(i, -1), i === 0],
                      ['down', 'Move later', () => mover(i, 1), i === lista.length - 1],
                      ['plus', 'Add new class below', () => agregar(i), false],
                      ['copy', 'Copy class', () => copiar(i), false],
                      ['trash', 'Remove class', () => quitar(i), lista.length === 1],
                    ].map(([icono, texto, accion, bloqueado]) => (
                      <button key={icono} type="button" onClick={accion} disabled={bloqueado} title={texto} aria-label={`${texto} ${i + 1}`} className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-30">
                        <Icon name={icono} className="h-4 w-4" />
                      </button>
                    ))}
                    {editando === c.id && <Edicion clase={c} onCambio={(x) => editar(c.id, x)} onListo={() => setEditando(null)} onGuardar={() => guardar(false)} guardando={guardando} />}
                  </li>
                ))}
              </ul>
              <Button type="button" variant="ghost" className="mt-1 px-2 py-1 text-xs" onClick={() => agregar(b.items.at(-1).i)}>
                <Icon name="plus" className="h-3.5 w-3.5" /> Add class to {b.nombre}
              </Button>
            </section>
          ))}
        </div>

        <p className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${diferencia ? 'bg-peach-50 text-peach-700' : 'bg-emerald-50 text-emerald-700'}`}>
          <Icon name={diferencia ? 'alert' : 'check'} className="h-4 w-4" />
          {lista.length} classes.{' '}
          {diferencia ? `${Math.abs(diferencia)} ${diferencia > 0 ? 'more' : 'fewer'} than before: when you save, you can update the calendar.` : 'Same number as before.'}
        </p>
        <label className="mt-2 flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={base} onChange={(e) => setBase(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-600" />
          <span>
            Use for the base syllabus
            <span className="block text-xs text-slate-500">All classrooms with this same level, duration and cycle. Unchecked: only this classroom.</span>
          </span>
        </label>
        <p className="mt-2 text-xs text-slate-500">Saving or restoring replaces the single-class edits of this classroom (what you see here already includes them).</p>
        {calendario && revision === lista && <Confirmacion {...calendario} guardando={guardando} onVolver={() => setCalendario(null)} onConfirmar={() => enviar(calendario.clases, calendario.cerrar, !calendario.datos.paquete)} />}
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
            <Button type="button" disabled={guardando} onClick={() => guardar(true)}>
              {guardando ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>,
    document.body,
  )
}

// Aviso antes de mover el calendario: cuántas fechas se agregan o quitan y cómo cambia el fin del salón.
function Confirmacion({ datos, clases, guardando, onVolver, onConfirmar }) {
  const d = clases.length - datos.actual
  return (
    <div role="alert" className="mt-3 rounded-2xl border-2 border-peach-500 bg-peach-50 p-4">
      <p className="flex items-center gap-2 text-sm font-bold text-slate-900">
        <Icon name="calendar" className="h-5 w-5 text-peach-700" /> The syllabus has {clases.length} classes and the calendar {datos.actual}
      </p>
      <p className="mt-1 text-sm text-slate-700">
        {datos.paquete
          ? 'This classroom belongs to an hour package: dates are not added or removed automatically, because each class uses hours the student bought.'
          : d > 0
            ? `${d} dates will be added at the end. Each one is one more class to pay the teacher.`
            : `The last ${-d} scheduled dates will be removed.`}
      </p>
      {!datos.paquete && datos.fin_nuevo && (
        <p className="mt-1 text-sm text-slate-700">
          Classroom end date: {datos.fin_actual ? formatFecha(datos.fin_actual) : '—'} → <strong>{formatFecha(datos.fin_nuevo)}</strong>
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" autoFocus disabled={guardando} onClick={onConfirmar}>
          {guardando ? 'Saving…' : datos.paquete ? 'Save the syllabus only' : d > 0 ? `Add ${d} dates and save` : `Remove ${-d} dates and save`}
        </Button>
        <Button type="button" variant="secondary" onClick={onVolver}>
          Go back
        </Button>
      </div>
    </div>
  )
}

// Editor de una clase dentro de la lista: unidad y actividades.
function Edicion({ clase, onCambio, onListo, onGuardar, guardando }) {
  const linea = (j, cambios) => onCambio({ lines: clase.lines.map((l, k) => (k === j ? { ...l, ...cambios } : l)) })
  const unidad = clase.seccion?.title ?? clase.titulo ?? ''
  return (
    <div className="basis-full cursor-default space-y-2 rounded-xl bg-brand-50/60 p-3">
      <label className="block text-xs font-semibold text-slate-600">
        Unit or section
        <input value={unidad} onChange={(e) => onCambio({ titulo: e.target.value, seccion: { title: e.target.value, sub: clase.seccion?.sub ?? '' } })} maxLength={80} className={`${inputClass} mt-1`} />
      </label>
      <p className="text-xs font-semibold text-slate-600">What is done in this class</p>
      {clase.lines.map((l, j) => (
        <div key={j} className="flex flex-wrap items-center gap-2">
          <input autoFocus={!l.t} value={l.t} onChange={(e) => linea(j, { t: e.target.value })} maxLength={500} placeholder="Activity" aria-label="Activity" className={`${inputClass} min-w-40 flex-1`} />
          <input value={l.m ?? ''} onChange={(e) => linea(j, { m: e.target.value || undefined })} maxLength={20} placeholder="Minutes" aria-label="Minutes" className={`${inputClass} w-24`} />
          <label className="flex items-center gap-1 text-xs text-slate-600">
            <input type="checkbox" checked={l.fw >= 700} onChange={(e) => linea(j, { fw: e.target.checked ? 700 : 400 })} className="accent-brand-600" /> Bold
          </label>
          <button type="button" onClick={() => onCambio({ lines: clase.lines.filter((_, k) => k !== j) })} disabled={clase.lines.length === 1} aria-label="Remove activity" className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30">
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="ghost" className="px-2 py-1 text-xs" onClick={() => onCambio({ lines: [...clase.lines, { t: '', fw: 400 }] })}>
          <Icon name="plus" className="h-3.5 w-3.5" /> Add activity
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" className="px-3 py-1 text-xs" onClick={onListo}>
            Done
          </Button>
          <Button type="button" className="px-3 py-1 text-xs" disabled={guardando} onClick={onGuardar}>
            {guardando ? 'Saving…' : 'Save now'}
          </Button>
        </div>
      </div>
    </div>
  )
}
