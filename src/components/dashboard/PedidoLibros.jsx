import { useEffect, useMemo, useState } from 'react'
import Button from '../ui/Button'
import Card from '../ui/Card'
import Icon from '../ui/Icon'
import Modal from '../ui/Modal'
import { inputClass } from '../ui/Field'
import { listarAlumnosActivos } from '../../services/salones'
import { correoPedido, pedidoLibros, resumenCambioLibro } from '../../lib/cambioLibro'
import { formatFecha } from '../../lib/salones'

const PLAZOS = [
  { v: 30, l: '30 days' },
  { v: 60, l: '60 days' },
  { v: null, l: 'All' },
]
const CLAVE_DESTINO = 'universa.pedidoLibros.destino'
const CLAVE_FIRMA = 'universa.pedidoLibros.firma'
const leer = (k) => {
  try {
    return localStorage.getItem(k) ?? ''
  } catch {
    return ''
  }
}
const guardar = (k, v) => {
  try {
    localStorage.setItem(k, v)
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
}

// Color de la fecha de cada estudiante según lo cerca que termina su ciclo.
function chipFecha(e) {
  const inicia = e.motivo === 'inicia'
  if (e.dias === null) return { t: 'No date', c: 'bg-slate-50 text-slate-500 ring-slate-200' }
  if (e.dias < 0) return { t: `${inicia ? 'Started' : 'Ended'} ${formatFecha(e.fecha)}`, c: 'bg-rose-50 text-rose-700 ring-rose-200' }
  if (e.dias <= 30) return { t: `${inicia ? 'Starts' : 'Ends'} ${formatFecha(e.fecha)}`, c: 'bg-peach-50 text-peach-700 ring-peach-200' }
  return { t: `${inicia ? 'Starts' : 'Ends'} ${formatFecha(e.fecha)}`, c: 'bg-brand-50 text-brand-700 ring-brand-200' }
}

async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    return false
  }
}

function CorreoModal({ grupos, plazo, onClose }) {
  const [destino, setDestino] = useState(() => leer(CLAVE_DESTINO))
  const [firma, setFirma] = useState(() => leer(CLAVE_FIRMA))
  const base = useMemo(() => correoPedido(grupos, { plazo, firma }), [grupos, plazo, firma])
  const [asunto, setAsunto] = useState(base.asunto)
  const [cuerpo, setCuerpo] = useState(base.cuerpo)
  const [editado, setEditado] = useState(false)
  const [copiado, setCopiado] = useState('')

  // Mientras no se edite a mano, el texto sigue a la firma; después se respeta lo escrito.
  useEffect(() => {
    if (editado) return
    setAsunto(base.asunto)
    setCuerpo(base.cuerpo)
  }, [base, editado])

  const aviso = (t) => {
    setCopiado(t)
    setTimeout(() => setCopiado(''), 2000)
  }
  const mailto = `mailto:${encodeURIComponent(destino)}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`
  const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(destino)}&su=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`
  const largo = mailto.length > 1900
  const recordar = () => {
    guardar(CLAVE_DESTINO, destino)
    guardar(CLAVE_FIRMA, firma)
  }

  return (
    <Modal title="Book request email" subtitulo="Review it, then open it in your mail app or copy it" onClose={onClose} wide="xl">
      <div className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700">
            To
            <input type="email" className={`${inputClass} mt-1`} placeholder="who handles book orders" value={destino} onChange={(e) => setDestino(e.target.value)} />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Signature
            <input className={`${inputClass} mt-1`} placeholder="Your name and role" value={firma} onChange={(e) => setFirma(e.target.value)} />
          </label>
        </div>
        <label className="block text-sm font-medium text-slate-700">
          Subject
          <input
            className={`${inputClass} mt-1`}
            value={asunto}
            onChange={(e) => {
              setAsunto(e.target.value)
              setEditado(true)
            }}
          />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Message
          <textarea
            rows={16}
            className={`${inputClass} mt-1 font-mono text-[13px] leading-relaxed`}
            value={cuerpo}
            onChange={(e) => {
              setCuerpo(e.target.value)
              setEditado(true)
            }}
          />
        </label>
        {largo && <p className="rounded-xl bg-peach-50 p-3 text-xs text-peach-700">The message is long: some mail apps cut it off. If that happens, use “Copy” and paste it.</p>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="mr-auto text-xs text-slate-500" aria-live="polite">{copiado}</span>
          <Button variant="secondary" onClick={async () => aviso((await copiar(`Subject: ${asunto}\n\n${cuerpo}`)) ? 'Copied to the clipboard' : 'Could not copy')}>
            <Icon name="copy" className="h-4 w-4" /> Copy
          </Button>
          <a href={gmail} target="_blank" rel="noreferrer" onClick={recordar} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-brand-200 bg-white px-5 py-2 text-sm font-semibold text-brand-700 transition hover:border-brand-500 hover:bg-brand-50">
            <Icon name="external" className="h-4 w-4" /> Open in Gmail
          </a>
          <a href={mailto} onClick={recordar} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-brand-700">
            <Icon name="mail" className="h-4 w-4" /> Open in mail app
          </a>
        </div>
      </div>
    </Modal>
  )
}

function TarjetaLibro({ g, onVer }) {
  const [todos, setTodos] = useState(false)
  const lista = todos ? g.estudiantes : g.estudiantes.slice(0, 6)
  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-sm">
      <header className="flex items-start gap-3 bg-gradient-to-br from-brand-50 to-white p-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-600">
          <Icon name="book" className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-slate-900">{g.libro ?? 'Book not defined yet'}</p>
          <p className="text-xs text-slate-500">For {g.nivel}{g.desde ? ` · moving up from ${g.desde}` : ''}</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold leading-none text-brand-700">{g.estudiantes.length}</p>
          <p className="text-[11px] uppercase tracking-wide text-slate-400">{g.estudiantes.length === 1 ? 'copy' : 'copies'}</p>
        </div>
      </header>
      <ul className="divide-y divide-slate-100 px-4">
        {lista.map((e, i) => {
          const chip = chipFecha(e)
          return (
            <li key={`${e.salonId}-${e.nombre}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{e.nombre}</span>
              <button type="button" onClick={() => onVer(e.salonId)} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 hover:bg-brand-100 hover:text-brand-700">
                {e.codigo}
              </button>
              {e.motivo === 'inicia' && <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white">New class</span>}
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${chip.c}`}>{chip.t}</span>
            </li>
          )
        })}
      </ul>
      {g.porAbrir.length > 0 && (
        <div className="mx-4 mb-3 mt-1 space-y-1.5 rounded-xl border border-dashed border-brand-200 bg-brand-50/50 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-700">Opening soon · no students yet</p>
          {g.porAbrir.map((x) => (
            <div key={x.salonId} className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <button type="button" onClick={() => onVer(x.salonId)} className="rounded-md bg-white px-2 py-0.5 font-medium text-brand-700 ring-1 ring-brand-100 hover:bg-brand-100">{x.codigo}</button>
              <span className="min-w-0 flex-1 truncate">{x.salon}</span>
              <span>{x.fecha ? `Starts ${formatFecha(x.fecha)}` : 'No start date'}{x.capacidad ? ` · up to ${x.capacidad}` : ''}</span>
            </div>
          ))}
        </div>
      )}
      {g.estudiantes.length > 6 && (
        <button type="button" onClick={() => setTodos(!todos)} className="border-t border-slate-100 py-2 text-xs font-medium text-brand-700 hover:bg-brand-50">
          {todos ? 'Show fewer' : `Show all ${g.estudiantes.length}`}
        </button>
      )}
    </section>
  )
}

// Pedido de libros: al terminar un ciclo par el estudiante sube de nivel. Dice QUÉ libro hay que comprar y QUIÉN lo necesita, y arma el correo de solicitud.
export default function PedidoLibros({ filas, onVer }) {
  const resumen = useMemo(() => resumenCambioLibro(filas), [filas])
  const [alumnos, setAlumnos] = useState(null)
  const [fallo, setFallo] = useState(false)
  const [plazo, setPlazo] = useState(60)
  const [correo, setCorreo] = useState(false)

  useEffect(() => {
    let vivo = true
    listarAlumnosActivos()
      .then((a) => vivo && setAlumnos(a))
      .catch(() => vivo && setFallo(true))
    return () => {
      vivo = false
    }
  }, [])

  const grupos = useMemo(() => (alumnos ? pedidoLibros(filas, alumnos, plazo) : []), [filas, alumnos, plazo])
  const total = grupos.reduce((n, g) => n + g.estudiantes.length, 0)
  const porAbrir = grupos.reduce((n, g) => n + g.porAbrir.length, 0)
  if (resumen.ciclos.length === 0) return null

  return (
    <Card className="mb-6 overflow-hidden p-0">
      <div className="flex flex-wrap items-center gap-4 border-b border-brand-100 p-5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-peach-100 text-peach-700">
          <Icon name="book" className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Books to order</p>
          <p className="text-lg font-semibold text-slate-900">
            {!alumnos ? (fallo ? 'Student names could not be loaded' : 'Reading enrollments…') : total === 0 && porAbrir === 0 ? 'No books to order in this period' : total === 0 ? `${porAbrir} ${porAbrir === 1 ? 'classroom opens' : 'classrooms open'} soon, no students enrolled yet` : `${total} ${total === 1 ? 'student needs' : 'students need'} a book${porAbrir > 0 ? ` · ${porAbrir} ${porAbrir === 1 ? 'classroom' : 'classrooms'} opening soon` : ''}`}
          </p>
          <p className="text-sm text-slate-500">Students finishing an even cycle need the next level’s book, and planned classrooms need the book of the level they start.</p>
        </div>
        <div role="group" aria-label="Period" className="flex rounded-full bg-slate-100 p-1">
          {PLAZOS.map((p) => (
            <button
              key={p.l}
              type="button"
              aria-pressed={plazo === p.v}
              onClick={() => setPlazo(p.v)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${plazo === p.v ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
            >
              {p.l}
            </button>
          ))}
        </div>
        <Button onClick={() => setCorreo(true)} disabled={grupos.length === 0}>
          <Icon name="mail" className="h-4 w-4" /> Request by email
        </Button>
      </div>
      {!alumnos && !fallo && (
        <div className="grid gap-4 bg-slate-50/60 p-5 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl bg-white ring-1 ring-brand-100" />
          ))}
        </div>
      )}
      {grupos.length > 0 && (
        <div className="grid gap-4 bg-slate-50/60 p-5 md:grid-cols-2 xl:grid-cols-3">
          {grupos.map((g) => (
            <TarjetaLibro key={g.clave} g={g} onVer={onVer} />
          ))}
        </div>
      )}
      {correo && <CorreoModal grupos={grupos} plazo={plazo} onClose={() => setCorreo(false)} />}
    </Card>
  )
}
