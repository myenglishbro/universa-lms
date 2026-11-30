import { useCallback, useEffect, useRef, useState } from 'react'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Field from '../../components/ui/Field'
import Icon from '../../components/ui/Icon'
import Modal from '../../components/ui/Modal'
import PageHeader from '../../components/ui/PageHeader'
import useCarga from '../../hooks/useCarga'
import ResponsablesPicker from '../../components/tickets/ResponsablesPicker'
import { Opcion, SelectorArea, Seccion } from '../../components/tickets/TicketNuevo'
import { ESTADO_CONSULTA, GUIA_PRIORIDAD, GUIA_TIPO, PLANTILLAS, PRIORIDADES, TIPOS, areaDe, hoyLima } from '../../lib/tickets'
import { crearConsulta, mensajesConsulta, misConsultas, personalConsultas, responderConsulta } from '../../services/tickets'

const fechaHora = (iso) => new Date(iso).toLocaleString('en-US', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' })

// Mismo formulario que el Task Board del equipo: área, tipo, urgencia y plantilla, para que el ticket llegue bien clasificado.
function NuevaConsulta({ onCerrar, onCreada }) {
  const [f, setF] = useState({ titulo: '', descripcion: PLANTILLAS.solicitud, tipo: 'solicitud', area: '', prioridad: 'media', fecha_limite: '', responsables: [] })
  const personal = useCarga(personalConsultas, [])
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const hoy = hoyLima()
  const poner = (k, v) => setF((p) => ({ ...p, [k]: v }))
  const cambiar = (k) => (e) => poner(k, e.target.value)
  const cambiarTipo = (tipo) => setF((p) => ({ ...p, tipo, descripcion: !p.descripcion.trim() || p.descripcion === PLANTILLAS[p.tipo] ? PLANTILLAS[tipo] ?? '' : p.descripcion }))
  const sinCompletar = !f.descripcion.trim() || f.descripcion.trim() === (PLANTILLAS[f.tipo] ?? '').trim()
  const enviar = async (e) => {
    e.preventDefault()
    if (guardando || sinCompletar) return
    setGuardando(true)
    setError('')
    try {
      await crearConsulta(f)
      onCreada()
    } catch (err) {
      setError(err.message)
      setGuardando(false)
    }
  }
  return (
    <Modal title="New question" subtitulo="Fill it in like a ticket: the team receives it already sorted" wide="xl" onClose={onCerrar}>
      <form onSubmit={enviar} className="space-y-4">
        <Seccion numero="1" titulo="What do you need?">
          <Field label="Title" value={f.titulo} onChange={cambiar('titulo')} maxLength={200} required autoFocus placeholder="E.g.: A student cannot join the Tuesday class" />
        </Seccion>
        <Seccion numero="2" titulo="Which area is it for?">
          <SelectorArea valor={f.area} onChange={(v) => poner('area', v)} />
        </Seccion>
        <div className="grid gap-4 lg:grid-cols-2">
          <Seccion numero="3" titulo="Type of ticket">
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Type of ticket">
              {TIPOS.map((t) => (
                <Opcion key={t.value} activo={f.tipo === t.value} onClick={() => cambiarTipo(t.value)} icono={GUIA_TIPO[t.value].icono} titulo={t.label} texto={GUIA_TIPO[t.value].cuando} />
              ))}
            </div>
          </Seccion>
          <Seccion numero="4" titulo="How urgent is it?">
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Priority">
              {PRIORIDADES.slice()
                .reverse()
                .map((p) => (
                  <Opcion key={p.value} activo={f.prioridad === p.value} onClick={() => poner('prioridad', p.value)} icono={GUIA_PRIORIDAD[p.value].icono} colorIcono={GUIA_PRIORIDAD[p.value].color} titulo={p.label} texto={GUIA_PRIORIDAD[p.value].cuando} />
                ))}
            </div>
          </Seccion>
        </div>
        <Seccion numero="5" titulo="Details">
          <Field as="textarea" rows={6} label="Description" value={f.descripcion} onChange={cambiar('descripcion')} maxLength={5000} hint="A template is suggested: fill it in. Include the classroom or student name and the date." />
        </Seccion>
        <Seccion numero="6" titulo="Who and when">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field type="date" label="Needed by (optional)" min={hoy} value={f.fecha_limite} onChange={cambiar('fecha_limite')} />
            <ResponsablesPicker personal={personal.datos.map((p) => ({ user_id: p.user_id, correo: p.nombre, activo: true }))} valor={f.responsables} onChange={(r) => poner('responsables', r)} />
          </div>
          <p className="mt-1 text-xs text-slate-500">Optional. If you do not choose anyone, the whole team is notified.</p>
        </Seccion>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          {!f.area && <span className="mr-auto text-xs text-peach-700">Choose the area this question is for.</span>}
          <Button type="button" variant="ghost" onClick={onCerrar}>
            Cancel
          </Button>
          <Button type="submit" disabled={guardando || !f.titulo.trim() || !f.area || sinCompletar}>
            {guardando ? 'Sending…' : 'Send question'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function Conversacion({ consulta, onCerrar, onCambio }) {
  const cargar = useCallback(() => mensajesConsulta(consulta.id), [consulta.id])
  const mensajes = useCarga(cargar, [])
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const fin = useRef(null)
  const { recargar } = mensajes
  const yaAvisado = useRef(false)
  // Abrirla marca la respuesta como leída: se actualiza la lista (y el punto del menú) una sola vez.
  useEffect(() => {
    if (consulta.con_aviso && !mensajes.cargando && !yaAvisado.current) {
      yaAvisado.current = true
      onCambio()
    }
  }, [consulta.con_aviso, mensajes.cargando, onCambio])
  useEffect(() => {
    fin.current?.scrollIntoView?.({ block: 'nearest' })
  }, [mensajes.datos.length])

  const estado = ESTADO_CONSULTA[consulta.estado] ?? ESTADO_CONSULTA.pendiente
  const area = areaDe(consulta.area)
  const enviar = async (e) => {
    e.preventDefault()
    if (ocupado || !texto.trim()) return
    setOcupado(true)
    setError('')
    try {
      await responderConsulta(consulta.id, texto)
      setTexto('')
      await Promise.all([recargar(), onCambio()])
    } catch (err) {
      setError(err.message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Modal title={consulta.titulo} subtitulo={`${consulta.codigo} · sent ${fechaHora(consulta.created_at)}`} wide onClose={onCerrar}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge color={estado.color}>{estado.label}</Badge>
        {area && <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${area.chip}`}>{area.label}</span>}
      </div>
      <p className="whitespace-pre-wrap break-words rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-800">{consulta.descripcion}</p>

      <h3 className="mt-5 text-sm font-semibold text-slate-900">Conversation</h3>
      <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto">
        {mensajes.datos.map((m) => (
          <li key={m.id} className={`max-w-[85%] rounded-2xl px-3.5 py-2 ${m.del_docente ? 'ml-auto bg-brand-50 text-brand-900' : 'bg-slate-100 text-slate-800'}`}>
            <p className="text-[11px] text-slate-500">
              <span className="font-medium">{m.del_docente ? 'You' : 'Support'}</span> · {fechaHora(m.created_at)}
            </p>
            <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{m.texto}</p>
          </li>
        ))}
        {!mensajes.cargando && mensajes.datos.length === 0 && <li className="text-xs text-slate-400">No answer yet. We will reply here as soon as we can.</li>}
        <li ref={fin} />
      </ul>

      <form onSubmit={enviar} className="mt-3 space-y-2">
        <Field as="textarea" rows={3} aria-label="Your message" placeholder={consulta.estado === 'realizado' ? 'Still need help? Write here and we will reopen it…' : 'Write a message…'} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={2000} />
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end">
          <Button type="submit" disabled={ocupado || !texto.trim()}>
            {ocupado ? 'Sending…' : 'Send'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

// Soporte del docente: sus consultas al equipo (antes por WhatsApp), con estado y respuestas en un solo lugar.
export default function ConsultasDocente({ onCambio }) {
  const lista = useCarga(misConsultas, [])
  const [nueva, setNueva] = useState(false)
  const [abierta, setAbierta] = useState(null)
  const { recargar } = lista
  const refrescar = useCallback(async () => {
    await recargar()
    onCambio?.()
  }, [recargar, onCambio])
  const actual = lista.datos.find((c) => c.id === abierta)

  return (
    <>
      <PageHeader
        title="Support"
        description="Send your questions to the team and follow the answers here"
        action={
          <Button onClick={() => setNueva(true)}>
            <Icon name="plus" className="h-4 w-4" /> New question
          </Button>
        }
      />
      {lista.error && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{lista.error}</p>}
      <Card className="divide-y divide-slate-100">
        {lista.datos.map((c) => {
          const estado = ESTADO_CONSULTA[c.estado] ?? ESTADO_CONSULTA.pendiente
          return (
            <button key={c.id} type="button" onClick={() => setAbierta(c.id)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-900">{c.titulo}</span>
                <span className="block text-xs text-slate-500">
                  {c.codigo} · updated {fechaHora(c.updated_at)} · {c.n_mensajes} {c.n_mensajes === 1 ? 'message' : 'messages'}
                </span>
              </span>
              {c.con_aviso && <span className="rounded-full bg-peach-500 px-2 py-0.5 text-xs font-semibold text-brand-900">New answer</span>}
              <Badge color={estado.color}>{estado.label}</Badge>
            </button>
          )
        })}
        {!lista.cargando && lista.datos.length === 0 && (
          <div className="px-4 py-10 text-center">
            <p className="text-sm font-medium text-slate-700">You have not sent any questions yet.</p>
            <p className="mt-1 text-sm text-slate-500">Use “New question” instead of WhatsApp: you will see the status and the answer here.</p>
          </div>
        )}
        {lista.cargando && <p className="px-4 py-6 text-sm text-slate-500">Loading…</p>}
      </Card>
      {nueva && (
        <NuevaConsulta
          onCerrar={() => setNueva(false)}
          onCreada={async () => {
            setNueva(false)
            await refrescar()
          }}
        />
      )}
      {actual && <Conversacion key={actual.id} consulta={actual} onCerrar={() => setAbierta(null)} onCambio={refrescar} />}
    </>
  )
}
