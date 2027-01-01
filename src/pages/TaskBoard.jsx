import { useEffect, useMemo, useRef, useState } from 'react'
import EquiposAdmin from '../components/tickets/EquiposAdmin'
import TicketDetalle from '../components/tickets/TicketDetalle'
import TicketCalendario from '../components/tickets/TicketCalendario'
import TicketNuevo from '../components/tickets/TicketNuevo'
import TicketTablero from '../components/tickets/TicketTablero'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Field, { inputClass } from '../components/ui/Field'
import Icon from '../components/ui/Icon'
import Modal from '../components/ui/Modal'
import BannerSalon from '../components/salones/BannerSalon'
import Tabs from '../components/ui/Tabs'
import useCarga from '../hooks/useCarga'
import { AREAS, ESTADOS, PRIORIDADES, TIPOS, agruparNotificaciones, equiposDe, etiquetaArea, filtrarTickets, nombreCorto, resumenAtencion, textoNotificacion, urgentesAbiertos } from '../lib/tickets'
import { actualizarTicket, equiposTickets, listarTickets, marcarVisto, misNovedades, personalTickets, suscribirTickets } from '../services/tickets'

// Pestañas principales (lo de todos los días) y, en «More», las vistas que se usan de vez en cuando.
const VISTAS = [
  { id: 'atencion', label: 'Needs my attention' },
  { id: 'mios', label: 'My tickets' },
  { id: 'creados', label: 'Created by me' },
  { id: 'todos', label: 'All' },
]
const VISTAS_MAS = [
  { id: 'docentes', label: 'Teacher questions' },
  { id: 'urgentes', label: 'Urgent' },
  { id: 'vencidos', label: 'Overdue' },
  { id: 'estancados', label: 'Stalled' },
  { id: 'archivados', label: 'Archived' },
]
// Franja de resumen: cada motivo lleva a la vista «Needs my attention» filtrada por ese motivo.
const MOTIVOS = [
  { id: 'comentarios', texto: (n) => `${n} with new comments`, color: 'bg-brand-600 text-white' },
  { id: 'nuevos', texto: (n) => `${n} new for you`, color: 'bg-brand-100 text-brand-800' },
  { id: 'vencidos', texto: (n) => `${n} overdue`, color: 'bg-rose-100 text-rose-700' },
  { id: 'porVencer', texto: (n) => `${n} due soon`, color: 'bg-peach-100 text-peach-700' },
  { id: 'estancados', texto: (n) => `${n} stalled`, color: 'bg-slate-200 text-slate-700' },
]
const SIN_FILTROS = { estado: '', prioridad: '', tipo: '', area: '', responsable: '', texto: '' }

// Task Board: tablero Kanban compartido por el personal administrativo. `notif` viene del panel (contador del menú).
export default function TaskBoard({ miId, notif }) {
  // El personal casi no cambia: se lee una sola vez. Los tickets se vuelven a leer con cada cambio en vivo (sin repetir la consulta del personal).
  const { datos: listaPersonal, cargando: cargandoPersonal, error: errorPersonal } = useCarga(personalTickets, null)
  const { datos: listaTickets, cargando: cargandoTickets, error: errorTickets, recargar } = useCarga(listarTickets, null)
  // Novedades (comentarios sin leer, asignados sin abrir). Si la migración aún no está aplicada, falla en silencio y el tablero sigue funcionando.
  const { datos: listaNovedades, recargar: recargarNovedades } = useCarga(misNovedades, null)
  const novedades = useMemo(() => Object.fromEntries((listaNovedades ?? []).map((n) => [n.ticket_id, n])), [listaNovedades])
  // Equipos (las áreas con sus cuentas integrantes). Si la migración aún no está aplicada, falla en silencio y no hay equipos.
  const { datos: listaEquipos, recargar: recargarEquipos } = useCarga(equiposTickets, null)
  const equipos = useMemo(() => listaEquipos ?? [], [listaEquipos])
  const misEquipos = useMemo(() => equiposDe(equipos, miId), [equipos, miId])
  const datos = listaTickets && listaPersonal ? { tickets: listaTickets, personal: listaPersonal } : null
  const cargando = cargandoPersonal || cargandoTickets
  const error = errorTickets || errorPersonal
  const [tickets, setTickets] = useState([])
  const [vista, setVista] = useState('atencion')
  const [motivo, setMotivo] = useState('')
  const [desde, setDesde] = useState(null) // última visita al ticket abierto: lo posterior se marca como nuevo en el detalle
  const [modo, setModo] = useState('tablero') // tablero | calendario
  const [verFiltros, setVerFiltros] = useState(false)
  const [filtros, setFiltros] = useState(SIN_FILTROS)
  const [abierto, setAbierto] = useState(null)
  const [nuevo, setNuevo] = useState(false)
  const [verEquipos, setVerEquipos] = useState(false)
  const [campana, setCampana] = useState(false)
  const [paso, setPaso] = useState(null) // al pasar a «in progress / on hold» sin próximo paso: { id, estado, texto }
  const [aviso, setAviso] = useState('')
  const moviendo = useRef(0) // arrastres en curso: mientras haya uno, un refresco no pisa el movimiento optimista

  useEffect(() => {
    if (listaTickets && moviendo.current === 0) setTickets(listaTickets)
  }, [listaTickets])

  // Actualización en vivo entre usuarios (con un pequeño retraso para agrupar ráfagas de cambios).
  useEffect(() => {
    let t
    const off = suscribirTickets(['tickets'], () => {
      clearTimeout(t)
      t = setTimeout(() => {
        recargar()
        recargarNovedades()
      }, 250)
    })
    return () => {
      clearTimeout(t)
      off()
    }
  }, [recargar, recargarNovedades])

  const personal = useMemo(() => listaPersonal ?? [], [listaPersonal])
  const mapa = useMemo(() => Object.fromEntries(personal.map((p) => [p.user_id, p])), [personal])
  const nombre = (id) => mapa[id]?.correo
  const activos = personal.filter((p) => p.activo)

  const visibles = useMemo(() => filtrarTickets(tickets, { vista, ...filtros, novedades, motivo, equipos: misEquipos }, miId), [tickets, vista, filtros, novedades, motivo, misEquipos, miId])
  const conteo = (id) => filtrarTickets(tickets, { vista: id, novedades, equipos: misEquipos }, miId).length
  const resumen = useMemo(() => resumenAtencion(tickets, miId, novedades, undefined, undefined, misEquipos), [tickets, miId, novedades, misEquipos])
  const hayResumen = MOTIVOS.some((m) => resumen[m.id] > 0)
  const grupos = useMemo(() => agruparNotificaciones(notif.items), [notif.items])

  const mover = async (id, estado, proximoPaso = '') => {
    const antes = tickets
    setTickets((p) => p.map((t) => (t.id === id ? { ...t, estado, ...(proximoPaso ? { proximo_paso: proximoPaso } : {}) } : t)))
    moviendo.current++
    setAviso('')
    try {
      await actualizarTicket(id, { estado, ...(proximoPaso ? { proximo_paso: proximoPaso } : {}) })
    } catch (e) {
      setTickets(antes)
      setAviso(e.message)
    } finally {
      moviendo.current--
      recargar()
    }
  }

  // Al empezar o poner en espera un ticket sin «próximo paso», se pregunta qué sigue (se puede omitir).
  const pedirMover = (id, estado) => {
    const t = tickets.find((x) => x.id === id)
    if ((estado === 'en_proceso' || estado === 'en_espera') && t && !t.proximo_paso) setPaso({ id, estado, texto: '' })
    else mover(id, estado)
  }

  if (error) return <p className="text-sm text-red-600">Could not load the Task Board: {error}</p>
  if (cargando || !datos) return <p className="py-4 text-sm text-slate-400">Loading…</p>

  const ticketAbierto = tickets.find((t) => t.id === abierto)
  const esAdmin = personal.find((p) => p.user_id === miId)?.rol === 'admin'
  const setF = (k) => (e) => setFiltros((p) => ({ ...p, [k]: e.target.value }))
  const nFiltros = Object.values(filtros).filter(Boolean).length
  const etiquetaFiltro = {
    estado: (v) => ESTADOS.find((o) => o.value === v)?.label,
    prioridad: (v) => `${PRIORIDADES.find((o) => o.value === v)?.label} priority`,
    tipo: (v) => TIPOS.find((o) => o.value === v)?.label,
    area: (v) => (v === 'sin' ? 'No area' : etiquetaArea(v)),
    responsable: (v) => (v === 'sin' ? 'Unassigned' : nombreCorto(nombre(v), 'Someone')),
    texto: (v) => `“${v}”`,
  }
  const chipsFiltros = Object.entries(filtros).filter(([, v]) => v).map(([k, v]) => [k, etiquetaFiltro[k](v)])

  // Abrir un ticket lo deja visto y marca como leídos sus avisos; al cerrarlo se vuelve a marcar (por si llegó algo mientras estaba abierto).
  const abrir = (id) => {
    const t = tickets.find((x) => x.id === id)
    const n = novedades[id]
    setDesde(t && n?.sin_leer > 0 ? n.visto_at ?? t.created_at : null)
    setAbierto(id)
    marcarVisto(id).then(recargarNovedades).catch(() => {})
    const ids = notif.items.filter((x) => x.ticket_id === id && !x.leida).map((x) => x.id)
    if (ids.length) notif.leer(ids).catch(() => {})
  }
  const cerrar = () => {
    if (abierto) marcarVisto(abierto).then(recargarNovedades).catch(() => {})
    setAbierto(null)
    setDesde(null)
  }
  const irAMotivo = (id) => {
    setVista('atencion')
    setMotivo((m) => (m === id && vista === 'atencion' ? '' : id))
  }
  const abrirDesdeNotificacion = async (g) => {
    setCampana(false)
    if (tickets.some((t) => t.id === g.ticket_id)) abrir(g.ticket_id)
    else if (!g.leida) await notif.leer(g.ids).catch(() => {})
  }

  return (
    <div>
      <BannerSalon
        titulo="Task Board"
        acciones={
          <div className="relative flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setCampana((v) => !v)} aria-label={`Notifications (${notif.pendientes} unread)`} aria-expanded={campana} className="relative inline-flex min-h-11 items-center gap-2 rounded-full border border-brand-200 bg-white px-4 text-base font-semibold text-brand-700 hover:bg-brand-50">
              <Icon name="alert" className="h-5 w-5" /> Notifications
              {notif.pendientes > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-peach-500 px-1.5 text-center text-xs font-semibold text-brand-900">{notif.pendientes}</span>}
            </button>
            {esAdmin && (
              <Button variant="secondary" className="min-h-11 text-base" onClick={() => setVerEquipos(true)}>
                <Icon name="users" className="h-4 w-4" /> Teams
              </Button>
            )}
            <Button className="min-h-11 text-base" onClick={() => setNuevo(true)}>
              <Icon name="plus" className="h-4 w-4" /> New ticket
            </Button>
            {campana && (
              <Card className="absolute left-0 top-14 z-40 sm:left-auto sm:right-0 w-80 max-w-[85vw] p-3 shadow-lg">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">Notifications</h2>
                  {notif.pendientes > 0 && (
                    <button type="button" className="text-xs font-medium text-brand-700 hover:underline" onClick={() => notif.leer().catch(() => {})}>
                      Mark all as read
                    </button>
                  )}
                </div>
                <ul className="max-h-72 space-y-1 overflow-y-auto">
                  {grupos.map((g) => (
                    <li key={g.clave}>
                      <button type="button" onClick={() => abrirDesdeNotificacion(g)} className={`w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-50 ${g.leida ? 'text-slate-500' : 'bg-brand-50 font-medium text-brand-900'}`}>
                        {textoNotificacion(g, tickets.find((t) => t.id === g.ticket_id), nombre)}
                        <span className="block text-xs font-normal text-slate-400">{new Date(g.created_at).toLocaleString('en-US', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' })}</span>
                      </button>
                    </li>
                  ))}
                  {grupos.length === 0 && <li className="px-3 py-4 text-center text-xs text-slate-400">No notifications.</li>}
                </ul>
              </Card>
            )}
          </div>
        }
      >
        <p className="text-slate-600">Who is doing what, and what is next.</p>
      </BannerSalon>

      {/* Fila 1: modo, búsqueda y filtros. Fila 2: vistas. Los filtros se abren solo cuando se necesitan. */}
      <div className="vidrio mb-3 flex flex-wrap items-center gap-3 rounded-2xl p-3">
        <div className="flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Layout">
          {[['tablero', 'Board'], ['calendario', 'Calendar']].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={modo === id} onClick={() => setModo(id)} className={`rounded-lg px-5 py-2 text-base font-semibold ${modo === id ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="relative min-w-52 flex-1">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input type="search" aria-label="Search by title or code" placeholder="Search tickets…" className={`${inputClass} min-h-11 !text-base`} style={{ paddingLeft: '2.25rem' }} value={filtros.texto} onChange={setF('texto')} />
        </div>
        <button type="button" onClick={() => setVerFiltros((v) => !v)} aria-expanded={verFiltros} className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-base font-semibold ${verFiltros || nFiltros > 0 ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}>
          <Icon name="filter" className="h-4 w-4" /> Filters
          {nFiltros > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-[11px] font-semibold text-white">{nFiltros}</span>}
        </button>
      </div>
      {verFiltros && (
        <div className="mb-3 grid gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Status" options={[{ value: '', label: 'All statuses' }, ...ESTADOS]} value={filtros.estado} onChange={setF('estado')} />
          <Field label="Priority" options={[{ value: '', label: 'Any priority' }, ...PRIORIDADES]} value={filtros.prioridad} onChange={setF('prioridad')} />
          <Field label="Type" options={[{ value: '', label: 'All types' }, ...TIPOS]} value={filtros.tipo} onChange={setF('tipo')} />
          <Field label="Area" options={[{ value: '', label: 'All areas' }, ...AREAS.map((a) => ({ value: a.value, label: a.label })), { value: 'sin', label: 'No area' }]} value={filtros.area} onChange={setF('area')} />
          <Field
            label="Assignee"
            options={[{ value: '', label: 'All assignees' }, { value: 'sin', label: 'Unassigned' }, ...personal.map((p) => ({ value: p.user_id, label: `${nombreCorto(p.correo)}${p.activo ? '' : ' (inactive)'}` }))]}
            value={filtros.responsable}
            onChange={setF('responsable')}
          />
        </div>
      )}
      {nFiltros > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs">
          {chipsFiltros.map(([clave, texto]) => (
            <span key={clave} className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-0.5 pl-2.5 pr-1.5 font-medium text-brand-800">
              {texto}
              <button type="button" aria-label={`Remove filter: ${texto}`} onClick={() => setFiltros((p) => ({ ...p, [clave]: '' }))} className="rounded-full px-1 text-brand-500 hover:text-brand-900">
                ×
              </button>
            </span>
          ))}
          <span className="text-slate-500">{visibles.length} result(s)</span>
          <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => setFiltros(SIN_FILTROS)}>
            Clear all
          </button>
        </div>
      )}

      <div className="mb-3">
        <Tabs
          grande
          etiqueta="Views"
          activa={vista}
          onCambiar={(id) => {
            setVista(id)
            setMotivo('')
          }}
          tabs={VISTAS.map((v) => ({ ...v, conteo: conteo(v.id), alerta: v.id === 'atencion' && conteo(v.id) > 0 }))}
          mas={VISTAS_MAS}
        />
      </div>

      {hayResumen && vista === 'atencion' && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm" aria-label="What needs your attention">
          <span className="font-semibold text-slate-500">Filter:</span>
          {MOTIVOS.filter((m) => resumen[m.id] > 0).map((m) => (
            <button key={m.id} type="button" onClick={() => irAMotivo(m.id)} aria-pressed={vista === 'atencion' && motivo === m.id} className={`rounded-full px-4 py-2 font-semibold transition hover:opacity-80 ${m.color} ${vista === 'atencion' && motivo === m.id ? 'ring-2 ring-brand-400 ring-offset-1' : ''}`}>
              {m.texto(resumen[m.id])}
            </button>
          ))}
        </div>
      )}

      {aviso && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{aviso}</p>}

      {vista === 'archivados' ? (
        <Card className="divide-y divide-slate-100">
          {visibles.map((t) => (
            <button key={t.id} type="button" onClick={() => abrir(t.id)} className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-slate-50">
              <span className="text-sm text-slate-900">
                <span className="mr-2 text-xs font-semibold text-slate-400">{t.codigo}</span>
                {t.titulo}
              </span>
              <Badge color="slate">{ESTADOS.find((e) => e.value === t.estado)?.label}</Badge>
            </button>
          ))}
          {visibles.length === 0 && <p className="px-4 py-6 text-center text-sm text-slate-400">There are no archived tickets.</p>}
        </Card>
      ) : vista === 'atencion' && visibles.length === 0 && nFiltros === 0 ? (
        <Card className="px-4 py-10 text-center">
          <p className="text-base font-semibold text-slate-900">You are all caught up</p>
          <p className="mt-1 text-sm text-slate-500">No new comments, overdue, due-soon or stalled tickets of yours.</p>
          <Button className="mt-4" variant="secondary" onClick={() => { setVista('todos'); setMotivo('') }}>
            See all tickets
          </Button>
        </Card>
      ) : modo === 'calendario' ? (
        <TicketCalendario tickets={visibles} onAbrir={abrir} />
      ) : (
        <TicketTablero tickets={visibles} nombre={nombre} onAbrir={abrir} onMover={pedirMover} novedades={novedades} />
      )}

      {nuevo && (
        <TicketNuevo
          personal={activos}
          miId={miId}
          equipos={equipos.filter((e) => e.miembros.length > 0)}
          urgentes={urgentesAbiertos(tickets, miId)}
          onCerrar={() => setNuevo(false)}
          onCreado={() => {
            setNuevo(false)
            recargar()
          }}
        />
      )}
      {verEquipos && esAdmin && <EquiposAdmin equipos={equipos} personal={activos} miId={miId} onCerrar={() => setVerEquipos(false)} onGuardado={recargarEquipos} />}
      {paso && (
        <Modal title={paso.estado === 'en_proceso' ? 'Starting this ticket' : 'Putting this ticket on hold'} subtitulo="What happens next, and when?" onClose={() => setPaso(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!paso.texto.trim()) return
              mover(paso.id, paso.estado, paso.texto.trim())
              setPaso(null)
            }}
            className="space-y-4"
          >
            <input autoFocus value={paso.texto} onChange={(e) => setPaso((p) => ({ ...p, texto: e.target.value }))} maxLength={200} aria-label="Next step" placeholder={paso.estado === 'en_proceso' ? 'E.g.: Calling the teacher today, answer by Friday' : "E.g.: Waiting for the student's payment"} className={inputClass} />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  mover(paso.id, paso.estado)
                  setPaso(null)
                }}
              >
                Skip
              </Button>
              <Button type="submit" disabled={!paso.texto.trim()}>
                Save and move
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {ticketAbierto && <TicketDetalle ticket={ticketAbierto} personal={personal} nombre={nombre} miId={miId} equipos={equipos} desde={desde} onCerrar={cerrar} onCambio={recargar} />}
    </div>
  )
}
