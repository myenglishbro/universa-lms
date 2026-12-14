import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import Field from '../ui/Field'
import Icon from '../ui/Icon'
import useCarga from '../../hooks/useCarga'
import {
  AREAS,
  ESTADOS,
  IMPACTOS,
  TIPOS,
  areaDe,
  colorAvatar,
  diasSinMovimiento,
  enlaceWhatsapp,
  estancado,
  haceCuanto,
  mensajeUpdateConsulta,
  nombreCorto,
  responsablesDe,
  textoHistorial,
  vencido,
} from '../../lib/tickets'
import ChecklistTicket from './ChecklistTicket'
import Asignar from './Asignar'
import { actualizarTicket, archivarTicket, comentarTicket, comentariosDe, historialDe, pedirNovedades, suscribirTickets } from '../../services/tickets'
import { perfilesDocentes } from '../../services/registros'

const fechaHora = (iso) => new Date(iso).toLocaleString('en-US', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' })

const COLOR_ESTADO = { pendiente: 'bg-slate-500', en_proceso: 'bg-brand-600', en_espera: 'bg-peach-500', realizado: 'bg-emerald-600' }

// Texto que se guarda solo al salir del campo (o con Enter en una línea). Se vuelve a montar con `key` cuando cambia el valor guardado.
function Texto({ valor, onGuardar, multilinea = false, obligatorio = false, className = '', ...props }) {
  const [v, setV] = useState(valor ?? '')
  const terminar = () => {
    const nuevo = v.trim()
    if (obligatorio && !nuevo) return setV(valor ?? '')
    if (nuevo !== (valor ?? '').trim()) onGuardar(nuevo)
  }
  const Tag = multilinea ? 'textarea' : 'input'
  return (
    <Tag
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={terminar}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !multilinea) {
          e.preventDefault()
          e.currentTarget.blur()
        }
      }}
      className={className}
      {...props}
    />
  )
}

function Fila({ etiqueta, children }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-[7rem_1fr] sm:items-start sm:gap-3">
      <p className="pt-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">{etiqueta}</p>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

// Panel lateral del ticket: todo se edita en el lugar y se guarda solo. Abajo, una sola línea de tiempo (comentarios y cambios) y el cuadro para comentar.
// `desde`: momento de la última visita (si hay comentarios sin leer). Lo que otros escribieron después se marca como nuevo.
export default function TicketDetalle({ ticket, personal, nombre, miId, equipos = [], desde = null, onCerrar, onCambio }) {
  const cargarComentarios = useCallback(() => comentariosDe(ticket.id), [ticket.id])
  const cargarHistorial = useCallback(() => historialDe(ticket.id), [ticket.id])
  const comentarios = useCarga(cargarComentarios, [])
  const historial = useCarga(cargarHistorial, [])
  const [texto, setTexto] = useState('')
  // En una consulta de docente, el equipo puede responderle al docente o dejar una nota interna.
  const [alDocente, setAlDocente] = useState(true)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [cambio, setCambio] = useState(null) // cambio de prioridad a medias: { a, texto }
  const fin = useRef(null)
  const marcaNuevo = useRef(null)
  const archivado = ticket.archivado

  // Celular del docente (de su registro) para avisarle por WhatsApp. Solo en consultas de docentes.
  const [celular, setCelular] = useState('')
  useEffect(() => {
    if (ticket.origen !== 'docente' || !ticket.docente_id) return undefined
    let vigente = true
    perfilesDocentes()
      .then((lista) => vigente && setCelular(lista.find((p) => p.docente_id === ticket.docente_id)?.celular ?? ''))
      .catch(() => {})
    return () => {
      vigente = false
    }
  }, [ticket.origen, ticket.docente_id])
  const whatsapp = ticket.origen === 'docente' ? enlaceWhatsapp(celular, mensajeUpdateConsulta(ticket, `${window.location.origin}/docente/soporte`)) : ''

  const { recargar: recargarComentarios } = comentarios
  const { recargar: recargarHistorial } = historial
  // Comentarios e historial de este ticket en vivo (otro usuario comenta o cambia algo).
  useEffect(
    () =>
      suscribirTickets(['ticket_comentarios', 'ticket_historial'], () => {
        recargarComentarios()
        recargarHistorial()
      }),
    [recargarComentarios, recargarHistorial],
  )
  useEffect(() => {
    const alEscape = (e) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', alEscape)
    return () => window.removeEventListener('keydown', alEscape)
  }, [onCerrar])

  // Línea de tiempo: comentarios y cambios mezclados por fecha. El avance del checklist ya se ve en su propio anillo.
  const eventos = useMemo(() => {
    const c = comentarios.datos.map((x) => ({ tipo: 'comentario', id: x.id, at: x.created_at, c: x }))
    const h = historial.datos.filter((x) => x.accion !== 'comentó' && x.accion !== 'respondió al docente' && x.campo !== 'checklist').map((x) => ({ tipo: 'cambio', id: x.id, at: x.created_at, h: x }))
    return [...c, ...h].sort((a, b) => a.at.localeCompare(b.at))
  }, [comentarios.datos, historial.datos])
  const primeroNuevo = desde ? comentarios.datos.find((c) => c.autor_id !== miId && c.created_at > desde)?.id : null
  const antes = useRef(0)
  useEffect(() => {
    // Al abrir, el panel empieza arriba (estado y próximo paso). Solo baja hasta el primer comentario nuevo si lo hay,
    // o hasta lo último cuando llega algo después (por ejemplo, el comentario que acabas de enviar).
    if (marcaNuevo.current && antes.current === 0) marcaNuevo.current.scrollIntoView?.({ block: 'center' })
    else if (antes.current > 0 && eventos.length > antes.current) fin.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' })
    antes.current = eventos.length
  }, [eventos.length, primeroNuevo])

  const refrescar = async () => {
    await Promise.all([onCambio(), recargarComentarios(), recargarHistorial()])
  }
  // Cualquier acción: bloquea mientras corre, muestra el error y refresca.
  const ejecutar = async (accion) => {
    if (ocupado) return false
    setOcupado(true)
    setError('')
    setAviso('')
    try {
      await accion()
      await refrescar()
      return true
    } catch (err) {
      setError(err.message)
      return false
    } finally {
      setOcupado(false)
    }
  }
  const guardar = (cambios) => ejecutar(() => actualizarTicket(ticket.id, cambios))

  const enviar = async (e) => {
    e.preventDefault()
    if (!texto.trim()) return
    if (await ejecutar(() => comentarTicket(ticket.id, texto, ticket.origen === 'docente' && alDocente))) setTexto('')
  }
  const archivar = async (valor) => {
    if ((await ejecutar(() => archivarTicket(ticket.id, valor))) && valor) onCerrar()
  }
  const pedir = async () => {
    if (await ejecutar(() => pedirNovedades(ticket.id))) setAviso('Done: the assignees were notified.')
  }

  const elegirPrioridad = (valor) => {
    if (valor === ticket.prioridad) return setCambio(null)
    if (valor === 'urgente' || ticket.prioridad === 'urgente') return setCambio({ a: valor, texto: '' })
    setCambio(null)
    guardar({ prioridad: valor })
  }
  const confirmarPrioridad = async () => {
    const cambios = cambio.a === 'urgente' ? { prioridad: 'urgente', motivo_urgencia: cambio.texto } : { prioridad: cambio.a, ...(cambio.texto.trim() ? { nota: cambio.texto } : {}) }
    if (await guardar(cambios)) setCambio(null)
  }

  const area = areaDe(ticket.area)
  const responsables = responsablesDe(ticket)
  const hecho = ticket.estado === 'realizado'
  const puedePedir = !archivado && !hecho && responsables.some((id) => id !== miId)
  const quienCreo = ticket.origen === 'docente' ? ticket.docente_nombre || 'a teacher' : nombreCorto(nombre(ticket.creado_por), 'someone')
  const impacto = IMPACTOS.find((i) => i.value === ticket.prioridad)
  const equiposConMiembros = equipos.filter((e) => e.miembros.length > 0 || e.area === ticket.equipo)
  const equipo = equipos.find((e) => e.area === ticket.equipo)

  return (
    <div className="fixed inset-0 z-50 bg-brand-900/40 backdrop-blur-[2px]" onClick={onCerrar}>
      <aside role="dialog" aria-modal="true" aria-label={`${ticket.codigo} details`} onClick={(e) => e.stopPropagation()} className="tk-lado absolute inset-y-0 right-0 flex w-full max-w-xl flex-col bg-white shadow-2xl">
        {/* Cabecera */}
        <header className="shrink-0 border-b border-slate-100 px-5 pb-3 pt-4 sm:px-6">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold text-slate-500">{ticket.codigo}</span>
            {area && (
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ring-1 ring-inset ${area.chip}`}>
                <Icon name={area.icono} className="h-3 w-3" /> {area.label}
              </span>
            )}
            {archivado && <Badge color="slate">Archived</Badge>}
            {vencido(ticket) && <Badge color="rose">Overdue</Badge>}
            {estancado(ticket) && <Badge color="peach">Stalled {diasSinMovimiento(ticket)}d</Badge>}
            {ticket.origen === 'docente' && <Badge color="brand">Teacher{ticket.docente_nombre ? ` · ${ticket.docente_nombre}` : ''}</Badge>}
            <button onClick={onCerrar} className="-mr-1.5 ml-auto flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
              <Icon name="close" />
            </button>
          </div>
          <Texto key={ticket.titulo} valor={ticket.titulo} obligatorio maxLength={200} disabled={archivado} onGuardar={(titulo) => guardar({ titulo })} aria-label="Title" className="-mx-1 mt-1 w-full rounded-lg border-0 bg-transparent px-1 py-1 text-xl font-semibold leading-snug text-slate-900 hover:bg-slate-50 focus:bg-white focus:ring-2 focus:ring-brand-500 disabled:hover:bg-transparent" />
          <p className="mt-0.5 text-xs text-slate-400">
            Created by {quienCreo} · {fechaHora(ticket.created_at)} · Updated {haceCuanto(ticket.updated_at)}
          </p>
        </header>

        {/* Cuerpo */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          {/* Estado */}
          <div role="radiogroup" aria-label="Status" className="grid grid-cols-4 gap-1 rounded-2xl bg-slate-100 p-1">
            {ESTADOS.map((e) => {
              const on = ticket.estado === e.value
              return (
                <button key={e.value} type="button" role="radio" aria-checked={on} disabled={archivado || ocupado} onClick={() => !on && guardar({ estado: e.value })} className={`flex items-center justify-center gap-1.5 rounded-xl px-1 py-2 text-xs font-semibold transition disabled:cursor-not-allowed ${on ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                  <span className={`h-2 w-2 rounded-full ${on ? COLOR_ESTADO[e.value] : 'bg-slate-300'}`} />
                  {e.label}
                </button>
              )
            })}
          </div>

          {/* Descripción: qué se pide. Siempre a la vista. */}
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Description</p>
            <Texto key={ticket.descripcion ?? ''} multilinea rows={3} valor={ticket.descripcion} maxLength={5000} disabled={archivado} onGuardar={(descripcion) => guardar({ descripcion })} placeholder="No description yet. Write what is being asked." aria-label="Description" className="max-h-80 w-full rounded-xl border-0 bg-white px-3 py-2 text-sm leading-relaxed text-slate-800 ring-1 ring-slate-200 [field-sizing:content] focus:ring-2 focus:ring-brand-500" />
          </div>

          {/* Próximo paso */}
          {!hecho && (
            <div className="rounded-2xl bg-brand-50/70 px-4 py-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-700">
                <Icon name="play" className="h-3 w-3" /> Next step
              </p>
              <Texto key={ticket.proximo_paso ?? ''} valor={ticket.proximo_paso} maxLength={200} disabled={archivado} onGuardar={(proximo_paso) => guardar({ proximo_paso })} placeholder="What happens next, and when? E.g.: Waiting for the teacher's reply, Friday" aria-label="Next step" className="mt-1 w-full border-0 bg-transparent p-0 text-sm text-slate-900 placeholder:text-slate-400 focus:ring-0 disabled:opacity-70" />
            </div>
          )}

          {/* Datos */}
          <div className="space-y-4">
            <Fila etiqueta="Assigned to">
              <Asignar personal={personal} equipos={equiposConMiembros} personas={responsables} equipo={ticket.equipo ?? ''} miId={miId} conservar={responsables} deshabilitado={archivado || ocupado} onPersonas={(r) => guardar({ responsables: r })} onEquipo={(e) => guardar({ equipo: e })} />
            </Fila>
            {equipo && equipo.personas.length > 0 && (
              <Fila etiqueta="Taken by">
                <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Taken by">
                  {equipo.personas.map((n) => {
                    const on = ticket.tomado_por === n
                    return (
                      <button key={n} type="button" role="radio" aria-checked={on} disabled={archivado || ocupado} onClick={() => guardar({ tomado_por: on ? '' : n })} className={`inline-flex items-center gap-1.5 rounded-full py-1 pl-1 pr-3 text-sm font-medium transition disabled:opacity-60 ${on ? 'bg-emerald-600 text-white shadow-sm' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-emerald-50'}`}>
                        <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold uppercase ${on ? 'bg-white/25' : colorAvatar(n)}`}>{n.charAt(0)}</span>
                        {n}
                      </button>
                    )
                  })}
                  {!ticket.tomado_por && <span className="text-xs text-slate-400">Nobody yet: the whole team sees it as theirs.</span>}
                </div>
              </Fila>
            )}
            <Fila etiqueta="Due date">
              <div className="flex items-center gap-2">
                <input type="date" aria-label="Due date" value={ticket.fecha_limite ?? ''} disabled={archivado || ocupado} onChange={(e) => guardar({ fecha_limite: e.target.value })} className="rounded-xl border-0 bg-white px-3 py-1.5 text-sm text-slate-800 ring-1 ring-slate-200 focus:ring-2 focus:ring-brand-500" />
                {ticket.fecha_limite && !archivado && (
                  <button type="button" onClick={() => guardar({ fecha_limite: '' })} className="text-xs font-medium text-slate-500 hover:text-slate-800">
                    Clear
                  </button>
                )}
              </div>
            </Fila>
            <Fila etiqueta="Importance">
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Importance">
                {IMPACTOS.map((o) => {
                  const on = ticket.prioridad === o.value
                  return (
                    <button key={o.value} type="button" role="radio" aria-checked={on} disabled={archivado || ocupado} onClick={() => elegirPrioridad(o.value)} title={o.label} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed ${on ? `${o.color} ring-2 ring-current` : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
                      <Icon name={o.icono} className="h-4 w-4" /> {o.corto}
                    </button>
                  )
                })}
              </div>
              {cambio && (
                <div className={`mt-2 rounded-xl px-3 py-2.5 ${cambio.a === 'urgente' ? 'bg-rose-50' : 'bg-slate-50'}`}>
                  <label className="block text-sm font-medium text-slate-800">
                    {cambio.a === 'urgente' ? 'What exactly is affected today?' : 'Why is it not urgent? (optional, the creator will see it)'}
                    <input autoFocus value={cambio.texto} onChange={(e) => setCambio((c) => ({ ...c, texto: e.target.value }))} maxLength={300} placeholder={cambio.a === 'urgente' ? 'E.g.: Level B2 class at 6 pm has no teacher' : 'E.g.: It can be done next week'} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-normal focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-200" />
                  </label>
                  <div className="mt-2 flex justify-end gap-2">
                    <Button type="button" variant="ghost" className="!min-h-8 !px-3 !py-1" onClick={() => setCambio(null)}>
                      Cancel
                    </Button>
                    <Button type="button" className="!min-h-8 !px-4 !py-1" disabled={ocupado || (cambio.a === 'urgente' && cambio.texto.trim().length < 5)} onClick={confirmarPrioridad}>
                      {cambio.a === 'urgente' ? 'Mark as urgent' : 'Change priority'}
                    </Button>
                  </div>
                </div>
              )}
              {ticket.prioridad === 'urgente' && ticket.motivo_urgencia && !cambio && (
                <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">
                  <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" /> {ticket.motivo_urgencia}
                </p>
              )}
              {impacto && ticket.prioridad !== 'urgente' && <p className="mt-1.5 text-xs text-slate-400">{impacto.label}</p>}
            </Fila>
          </div>

          <ChecklistTicket ticket={ticket} deshabilitado={archivado} onCambio={refrescar} />

          <details className="group rounded-2xl bg-slate-50 px-4 py-3">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-slate-700 marker:hidden">
              Type and area
              <Icon name="down" className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
            </summary>
            <div className="mt-3 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Type" options={TIPOS} value={ticket.tipo} disabled={archivado || ocupado} onChange={(e) => guardar({ tipo: e.target.value })} />
                <Field label="Area" options={[{ value: '', label: 'No area' }, ...AREAS.map((a) => ({ value: a.value, label: a.label }))]} value={ticket.area ?? ''} disabled={archivado || ocupado} onChange={(e) => guardar({ area: e.target.value })} />
              </div>
            </div>
          </details>

          {/* Línea de tiempo */}
          <section aria-label="Activity">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Activity</h3>
            <ul className="space-y-2.5">
              {eventos.map((ev) => {
                if (ev.tipo === 'cambio')
                  return (
                    <li key={`h-${ev.id}`} className="flex items-start gap-2.5 pl-1 text-xs text-slate-500">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-slate-300" aria-hidden />
                      <span>
                        {textoHistorial(ev.h, (id, vacio = 'Someone') => nombreCorto(nombre(id), vacio))} <span className="text-slate-400">· {fechaHora(ev.at)}</span>
                      </span>
                    </li>
                  )
                const c = ev.c
                const autor = ticket.origen === 'docente' && c.autor_id === ticket.docente_user_id ? ticket.docente_nombre || 'Teacher' : nombreCorto(nombre(c.autor_id), 'Someone')
                const esNuevo = Boolean(desde) && c.autor_id !== miId && c.created_at > desde
                return (
                  <Fragment key={`c-${c.id}`}>
                    {c.id === primeroNuevo && (
                      <li ref={marcaNuevo} className="flex items-center gap-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-brand-700">
                        <span className="h-px flex-1 bg-brand-200" /> New since your last visit <span className="h-px flex-1 bg-brand-200" />
                      </li>
                    )}
                    <li className="flex gap-2.5">
                      <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold uppercase ${colorAvatar(autor)}`} aria-hidden>
                        {autor.charAt(0)}
                      </span>
                      <div className={`min-w-0 flex-1 rounded-2xl rounded-tl-md px-3.5 py-2 ${esNuevo ? 'bg-brand-50 ring-1 ring-brand-200' : 'bg-slate-50'}`}>
                        <p className="text-xs text-slate-500">
                          <span className="font-semibold text-slate-700">{autor}</span> · {fechaHora(c.created_at)}
                          {ticket.origen === 'docente' && (c.visible_docente ? <span className="ml-1.5 rounded-full bg-brand-100 px-1.5 py-px text-[10px] font-semibold text-brand-700">Teacher sees this</span> : <span className="ml-1.5 rounded-full bg-slate-200 px-1.5 py-px text-[10px] font-semibold text-slate-600">Internal</span>)}
                        </p>
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-slate-800">{c.texto}</p>
                      </div>
                    </li>
                  </Fragment>
                )
              })}
              {!comentarios.cargando && eventos.length === 0 && <li className="text-xs text-slate-400">Nothing here yet.</li>}
              <li ref={fin} />
            </ul>

            {ticket.origen === 'docente' && (
              <div className="mt-4 rounded-xl bg-brand-50 px-3 py-2.5 text-xs text-brand-800">
                {whatsapp ? (
                  <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:underline">
                    <Icon name="mail" className="h-4 w-4" /> Send update via WhatsApp
                  </a>
                ) : (
                  <span>{celular ? 'The phone number on file does not look valid.' : 'This teacher has no phone number on file.'}</span>
                )}
                <p className="mt-1 text-brand-700/80">Opens WhatsApp with the message ready: you only press send. The answer itself stays in the ticket.</p>
              </div>
            )}
          </section>

          {/* Acciones */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-sm">
            {puedePedir && (
              <button type="button" disabled={ocupado} onClick={pedir} className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:underline disabled:opacity-50">
                <Icon name="mail" className="h-4 w-4" /> Ask for an update
              </button>
            )}
            {archivado ? (
              <button type="button" disabled={ocupado} onClick={() => archivar(false)} className="font-semibold text-brand-700 hover:underline disabled:opacity-50">
                Restore ticket
              </button>
            ) : (
              <button type="button" disabled={ocupado} onClick={() => archivar(true)} className="font-medium text-slate-500 hover:text-slate-800 disabled:opacity-50">
                Archive
              </button>
            )}
            <span className="text-xs text-slate-400">Tickets are never deleted: they are archived and can be restored.</span>
          </div>
        </div>

        {/* Pie: comentar */}
        <footer className="shrink-0 border-t border-slate-100 bg-white px-5 py-3 sm:px-6">
          {error && <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          {aviso && <p className="mb-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{aviso}</p>}
          {archivado ? (
            <p className="text-center text-xs text-slate-400">Restore the ticket to edit it or comment.</p>
          ) : (
            <form onSubmit={enviar} className="space-y-2">
              <div className="flex items-end gap-2">
                <Field as="textarea" rows={2} aria-label="New comment" placeholder={ticket.origen === 'docente' && alDocente ? 'Write your answer to the teacher…' : 'Write a comment…'} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={2000} className="flex-1" />
                <Button type="submit" disabled={ocupado || !texto.trim()}>
                  {ticket.origen === 'docente' && alDocente ? 'Reply' : 'Send'}
                </Button>
              </div>
              {ticket.origen === 'docente' && (
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" checked={alDocente} onChange={(e) => setAlDocente(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-600" />
                  Reply to the teacher (uncheck for an internal note)
                </label>
              )}
            </form>
          )}
        </footer>
      </aside>
    </div>
  )
}
