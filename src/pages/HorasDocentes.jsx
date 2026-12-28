import { useCallback, useEffect, useState } from 'react'
import AgregarAdicional from '../components/docentes/AgregarAdicional'
import MarcarDictadas from '../components/docentes/MarcarDictadas'
import ReasignarClases from '../components/docentes/ReasignarClases'
import RevisionAdicionales from '../components/docentes/RevisionAdicionales'
import RevisionPagos from '../components/docentes/RevisionPagos'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Field, { inputClass } from '../components/ui/Field'
import Icon from '../components/ui/Icon'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import Tabs from '../components/ui/Tabs'
import useCarga from '../hooks/useCarga'
import { aInputLima, deInputLima, etiquetaPeriodo, fmtMinutos, fmtSoles, hoyLima, sinTerminar, horaLima, moverPeriodo, periodoDe, porDocente, minutosPagados, montoClase, reportePagoHtml, resumenCsv, sePaga, totales } from '../lib/horasDocentes'
import { formatFecha } from '../lib/salones'
import * as servicioReal from '../services/horas'

function Dato({ titulo, valor, detalle, alerta = false }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium text-slate-500">{titulo}</p>
      <p className={`mt-1 text-xl font-bold tabular-nums ${alerta ? 'text-peach-700' : 'text-slate-900'}`}>{valor}</p>
      {detalle && <p className="mt-0.5 text-xs text-slate-500">{detalle}</p>}
    </Card>
  )
}

const iniciales = (nombre) => nombre.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('')

// Una fila por docente: quién es, qué hay que revisar y cuánto se le paga. Al abrirla se ve el detalle.
function FilaDocente({ d, abierto, pagado, onAlternar, children }) {
  const grupos = d.salones.length
  return (
    <Card className={`overflow-hidden transition ${abierto ? 'ring-2 ring-brand-500/30' : 'hover:border-brand-200'}`}>
      <button type="button" onClick={onAlternar} aria-expanded={abierto} className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-left">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">{iniciales(d.docente)}</span>
        <span className="min-w-40 flex-1">
          <span className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
            {d.docente}
            {pagado && <Badge color="brand">Paid</Badge>}
          </span>
          <span className="mt-0.5 block text-xs text-slate-500">
            {d.dictadas} of {d.programadas} classes held · {grupos} group{grupos === 1 ? '' : 's'}
          </span>
        </span>
        <span className="flex flex-wrap gap-1.5">
          {d.sin_marca > 0 && <Badge color="peach">{d.sin_marca} without entry</Badge>}
          {d.minutos_tarde > 0 && <Badge color="slate">{d.minutos_tarde} min late</Badge>}
        </span>
        <span className="w-32 text-right">
          <span className="block text-sm font-semibold tabular-nums text-slate-700">{fmtMinutos(d.minutos_pagables)}</span>
          <span className="block text-xs text-slate-500">of {fmtMinutos(d.minutos_programados)}</span>
        </span>
        <span className="w-28 text-right text-lg font-bold tabular-nums text-brand-700">{fmtSoles(d.monto)}</span>
        <Icon name="down" className={`h-4 w-4 text-slate-400 transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>
      {abierto && <div className="border-t border-slate-100">{children}</div>}
    </Card>
  )
}

// Enlace de Zoom único para todas las clases. Lo abre el botón de entrada del docente.
function EnlaceZoom({ puedeEditar, servicio }) {
  const cargar = useCallback(() => servicio.zoomClase(), [servicio])
  const zoom = useCarga(cargar, '')
  const [valor, setValor] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [falla, setFalla] = useState('')
  const [listo, setListo] = useState(false)
  const actual = valor ?? zoom.datos ?? ''

  const guardar = async () => {
    setGuardando(true)
    setFalla('')
    setListo(false)
    try {
      await servicio.guardarZoom(actual)
      await zoom.recargar()
      setValor(null)
      setListo(true)
    } catch (e) {
      setFalla(e.message)
    } finally {
      setGuardando(false)
    }
  }
  return (
    <details className="mt-6 rounded-2xl border border-brand-100 bg-white p-4 shadow-sm">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-900">
        <Icon name="play" className="h-4 w-4 text-brand-600" /> Zoom link for classes
        {!zoom.cargando && !zoom.error && !actual && <Badge color="peach">Not set</Badge>}
      </summary>
      <p className="my-3 text-xs text-slate-500">The same link opens when a teacher taps “Join class and mark entry”.</p>
      {zoom.error ? (
        <p className="text-sm text-red-600">Could not load the link: {zoom.error}</p>
      ) : (
        <div className="flex flex-wrap items-start gap-2">
          <input value={actual} onChange={(e) => setValor(e.target.value)} readOnly={!puedeEditar} placeholder="https://us06web.zoom.us/j/…" className={`${inputClass} min-w-64 flex-1`} aria-label="Zoom link" />
          {puedeEditar && (
            <Button type="button" onClick={guardar} disabled={guardando || valor === null}>
              {guardando ? 'Saving…' : 'Save link'}
            </Button>
          )}
        </div>
      )}
      {falla && <p className="mt-2 text-sm text-rose-700">{falla}</p>}
      {listo && <p className="mt-2 text-sm text-emerald-700">Link saved.</p>}
      {!zoom.cargando && !zoom.error && !actual && <p className="mt-2 text-xs text-peach-700">No link yet: teachers can mark entry, but no Zoom will open.</p>}
    </details>
  )
}

function AjustarMarca({ fila, onClose, onGuardado, servicio }) {
  const [entrada, setEntrada] = useState(aInputLima(fila.entrada) || `${fila.fecha}T${fila.hora_inicio.slice(0, 5)}`)
  const [salida, setSalida] = useState(aInputLima(fila.salida) || '')
  const [nota, setNota] = useState(fila.nota ?? '')
  const [guardando, setGuardando] = useState(false)
  const [falla, setFalla] = useState('')
  const ejecutar = async (borrar) => {
    setGuardando(true)
    setFalla('')
    try {
      await servicio.ajustarMarca(fila.sesion_id, borrar ? null : deInputLima(entrada), borrar ? null : deInputLima(salida), nota)
      await onGuardado()
      onClose()
    } catch (e) {
      setFalla(e.message)
      setGuardando(false)
    }
  }
  return (
    <Modal title="Correct entry and exit" subtitulo={`${fila.salon} · ${formatFecha(fila.fecha)} · ${fila.hora_inicio.slice(0, 5)}–${fila.hora_fin.slice(0, 5)}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Entry (Lima time)" type="datetime-local" value={entrada} onChange={(e) => setEntrada(e.target.value)} />
          <Field label="Exit (optional)" type="datetime-local" value={salida} onChange={(e) => setSalida(e.target.value)} />
        </div>
        <Field label="Reason (optional)" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="E.g. The teacher forgot to mark; confirmed in the Zoom report" />
        {falla && (
          <p role="alert" className="text-sm text-rose-700">
            {falla}
          </p>
        )}
        <div className="flex flex-wrap justify-between gap-2">
          {fila.entrada ? (
            <Button type="button" variant="ghost" onClick={() => ejecutar(true)} disabled={guardando}>
              Remove mark
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" onClick={() => ejecutar(false)} disabled={guardando || !entrada}>
              {guardando ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

// Servicio de pago de un salón (define la tarifa) y marca de docente nativo. Solo administración cambia; RR. HH. ve el resultado.
function SelectorServicio({ salon, servicios, puedeEditar, servicio, onCambio }) {
  const [ocupado, setOcupado] = useState(false)
  const [falla, setFalla] = useState('')
  if (!puedeEditar) return <span>{salon.servicio ?? '—'}</span>
  const cambiar = async (valor) => {
    setOcupado(true)
    setFalla('')
    try {
      await servicio.asignarServicioSalon(salon.salon_id, valor)
      await onCambio()
    } catch (e) {
      setFalla(e.message)
    } finally {
      setOcupado(false)
    }
  }
  return (
    <span className="inline-flex flex-col">
      <select value={salon.servicio_codigo} onChange={(e) => cambiar(e.target.value)} disabled={ocupado} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-ink" aria-label={`Service of ${salon.salon}`}>
        {servicios.map(([codigo, nombre]) => (
          <option key={codigo} value={codigo}>
            {nombre}
          </option>
        ))}
      </select>
      {falla && <span className="text-xs text-rose-700">{falla}</span>}
    </span>
  )
}

function MarcaNativo({ docente, puedeEditar, servicio, onCambio }) {
  const [ocupado, setOcupado] = useState(false)
  const [falla, setFalla] = useState('')
  if (!puedeEditar) return docente.nativo ? <Badge color="brand">Native</Badge> : null
  const cambiar = async (valor) => {
    setOcupado(true)
    setFalla('')
    try {
      await servicio.marcarNativo(docente.docente_id, valor)
      await onCambio()
    } catch (e) {
      setFalla(e.message)
    } finally {
      setOcupado(false)
    }
  }
  return (
    <label className="inline-flex items-center gap-2 text-xs font-normal text-slate-600" onClick={(e) => e.stopPropagation()}>
      <input type="checkbox" checked={docente.nativo} onChange={(e) => cambiar(e.target.checked)} disabled={ocupado} />
      Native speaker (Flex Signature Premium pays S/ 30 instead of S/ 18)
      {falla && <span className="text-rose-700">{falla}</span>}
    </label>
  )
}

// Pide el motivo para sacar una clase del pago.
function MotivoExclusion({ fila, onClose, onConfirmar }) {
  const [motivo, setMotivo] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [falla, setFalla] = useState('')
  const confirmar = async () => {
    setGuardando(true)
    setFalla('')
    try {
      await onConfirmar(motivo)
      onClose()
    } catch (e) {
      setFalla(e.message)
      setGuardando(false)
    }
  }
  return (
    <Modal title="Do not pay this class" subtitulo={`${fila.salon} · ${formatFecha(fila.fecha)} · ${fila.hora_inicio.slice(0, 5)}–${fila.hora_fin.slice(0, 5)}`} onClose={onClose}>
      <div className="space-y-4">
        <Field label="Reason" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="E.g. Teacher joined 20 minutes late; class repeated" maxLength={300} autoFocus />
        <p className="text-xs text-slate-500">The amount is recalculated and the reason appears in the teacher’s payment report. You can tick the class again at any time.</p>
        {falla && (
          <p role="alert" className="text-sm text-rose-700">
            {falla}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" onClick={confirmar} disabled={guardando || motivo.trim().length < 3}>
            {guardando ? 'Saving…' : 'Exclude from payment'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

// Corrige los minutos que se pagan de una clase (p. ej. 30 en vez de 60). Vacío o «Use scheduled time» vuelve a lo programado.
function MinutosClase({ fila, onClose, onGuardar }) {
  const [minutos, setMinutos] = useState(String(minutosPagados(fila)))
  const [motivo, setMotivo] = useState(fila.motivo_minutos ?? '')
  const [guardando, setGuardando] = useState(false)
  const [falla, setFalla] = useState('')
  const ejecutar = async (quitar) => {
    setGuardando(true)
    setFalla('')
    try {
      await onGuardar(quitar ? null : Number(minutos), motivo)
      onClose()
    } catch (e) {
      setFalla(e.message)
      setGuardando(false)
    }
  }
  const n = Number(minutos)
  return (
    <Modal title="Change the paid time" subtitulo={`${fila.salon} · ${formatFecha(fila.fecha)} · scheduled ${fila.hora_inicio.slice(0, 5)}–${fila.hora_fin.slice(0, 5)} (${fmtMinutos(fila.minutos_programados)})`} onClose={onClose}>
      <div className="space-y-4">
        <Field label="Minutes to pay" type="number" min={1} max={720} value={minutos} onChange={(e) => setMinutos(e.target.value)} autoFocus />
        <Field label="Reason" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="E.g. The class only lasted 30 minutes" maxLength={300} />
        {falla && (
          <p role="alert" className="text-sm text-rose-700">
            {falla}
          </p>
        )}
        <div className="flex flex-wrap justify-between gap-2">
          {fila.motivo_minutos ? (
            <Button type="button" variant="ghost" onClick={() => ejecutar(true)} disabled={guardando}>
              Use scheduled time
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" onClick={() => ejecutar(false)} disabled={guardando || !(n >= 1 && n <= 720) || motivo.trim().length < 3}>
              {guardando ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

// Tarifa por hora propia de este docente en un salón o paquete, solo para el periodo mostrado.
function TarifaGrupo({ grupo, onClose, onGuardar }) {
  const [precio, setPrecio] = useState(grupo.precio_hora == null ? '' : String(grupo.precio_hora))
  const [motivo, setMotivo] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [falla, setFalla] = useState('')
  const ejecutar = async (quitar) => {
    setGuardando(true)
    setFalla('')
    try {
      await onGuardar(quitar ? null : Number(precio), motivo)
      onClose()
    } catch (e) {
      setFalla(e.message)
      setGuardando(false)
    }
  }
  const n = Number(precio)
  return (
    <Modal title="Change the rate per hour" subtitulo={`${grupo.salon} · standard rate ${fmtSoles(grupo.precio_base ?? grupo.precio_hora)} / h`} onClose={onClose}>
      <div className="space-y-4">
        <Field label="Rate per hour (S/)" type="number" min={0} max={1000} step="0.01" value={precio} onChange={(e) => setPrecio(e.target.value)} autoFocus />
        <Field label="Reason" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="E.g. Agreed rate for this classroom" maxLength={300} />
        <p className="text-xs text-slate-500">It only applies to this teacher in this classroom during the selected period. All its classes are recalculated.</p>
        {falla && (
          <p role="alert" className="text-sm text-rose-700">
            {falla}
          </p>
        )}
        <div className="flex flex-wrap justify-between gap-2">
          {grupo.precio_ajustado ? (
            <Button type="button" variant="ghost" onClick={() => ejecutar(true)} disabled={guardando}>
              Use the standard rate
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" onClick={() => ejecutar(false)} disabled={guardando || precio === '' || !(n >= 0 && n <= 1000) || motivo.trim().length < 3}>
              {guardando ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

// Marca el periodo de un docente como pagado (con el monto a la vista) o lo reabre.
function PagarPeriodo({ docente, periodo, pago, pendientes = 0, onClose, onConfirmar }) {
  const [nota, setNota] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [falla, setFalla] = useState('')
  const confirmar = async () => {
    setGuardando(true)
    setFalla('')
    try {
      await onConfirmar(!pago, nota)
      onClose()
    } catch (e) {
      setFalla(e.message)
      setGuardando(false)
    }
  }
  return (
    <Modal title={pago ? 'Reopen this period' : 'Mark as paid'} subtitulo={`${docente.docente} · ${etiquetaPeriodo(periodo)}`} onClose={onClose}>
      <div className="space-y-4">
        {pago ? (
          <p className="text-sm text-slate-700">
            Paid on {new Date(pago.pagado_at).toLocaleDateString('en-GB', { timeZone: 'America/Lima' })}: <strong>{fmtSoles(pago.monto)}</strong> for {fmtMinutos(pago.minutos)}. Reopening lets you correct classes, minutes, rates and marks again.
          </p>
        ) : (
          <>
            <p className="text-sm text-slate-700">
              You are about to mark <strong>{fmtSoles(docente.monto)}</strong> for {fmtMinutos(docente.minutos_pagables)} as paid. Its classes will show <strong>Paid</strong> in the classroom calendar and this period will be locked for this teacher until you reopen it.
            </p>
            {pendientes > 0 && (
              <p role="alert" className="rounded-xl bg-peach-100 px-3 py-2 text-sm text-peach-700">
                {pendientes} additional hour request(s) of this teacher are still pending. If you pay now, they will move to the next period when approved.
              </p>
            )}
            <Field label="Note (optional)" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="E.g. Bank transfer 04/12" maxLength={300} />
          </>
        )}
        {falla && (
          <p role="alert" className="text-sm text-rose-700">
            {falla}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" onClick={confirmar} disabled={guardando}>
            {guardando ? 'Saving…' : pago ? 'Reopen period' : 'Mark as paid'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

// Motivo por el que una clase no se paga.
function motivoNoPaga(f, hoy) {
  if (f.excluida) return <Badge color="slate">Excluded</Badge>
  if (f.estado === 'cancelada') return <Badge color="slate">Cancelled</Badge>
  if (f.fecha < hoy) return <Badge color="peach">{f.es_paquete ? 'Not marked as held' : 'No entry mark'}</Badge>
  return <Badge color="slate">Upcoming</Badge>
}

// Clase por clase de un docente en el periodo, agrupadas por salón o paquete. Solo se listan las que se pagan, salvo que se pida ver las demás.
function DetalleDocente({ periodo, docente, puedeEditar: puedeEditarBase, bloqueado = false, servicio, servicios, mostrarNoPagadas, onCambio, listaDocentes = [] }) {
  const [reasignando, setReasignando] = useState(null)
  const puedeEditar = puedeEditarBase && !bloqueado
  const cargar = useCallback(() => servicio.detalleHoras(periodo.desde, periodo.hasta, docente.docente_id), [servicio, periodo, docente.docente_id])
  const detalle = useCarga(cargar, [])
  const [editando, setEditando] = useState(null)
  const [excluyendo, setExcluyendo] = useState(null)
  const [minutando, setMinutando] = useState(null)
  const [tarifando, setTarifando] = useState(null)
  const [marcando, setMarcando] = useState(false)
  const [falla, setFalla] = useState('')
  const hoy = hoyLima()
  if (detalle.error) return <p className="px-4 py-3 text-sm text-red-600">Could not load the classes: {detalle.error}</p>
  if (detalle.cargando) return <p className="px-4 py-3 text-sm text-slate-500">Loading…</p>

  const grupos = docente.salones.map((s) => {
    const todas = detalle.datos.filter((f) => f.salon_id === s.salon_id)
    const pagadas = todas.filter(sePaga)
    return { s, todas, pagadas, noPagadas: todas.filter((f) => !pagadas.includes(f)) }
  })
  const grupoPrecio = (f) => docente.salones.find((x) => x.salon_id === f.salon_id)?.precio_hora
  const actualizar = () => Promise.all([detalle.recargar(), onCambio()])
  // Clases de salón ya terminadas que no cuentan porque no tienen marca de entrada.
  const sinMarca = detalle.datos.filter((f) => !f.es_paquete && f.tipo !== 'adicional' && f.estado !== 'cancelada' && !f.entrada && !f.dictada && !sinTerminar(f.fecha, f.hora_inicio, f.minutos_programados))
  const alternar = async (f, excluir, motivo) => {
    setFalla('')
    try {
      await servicio.excluirClasePago(f.sesion_id, f.es_paquete ? 'paquete' : 'salon', excluir, motivo)
      await actualizar()
    } catch (e) {
      if (excluir) throw e
      setFalla(e.message)
    }
  }
  const guardarMinutos = async (f, minutos, motivo) => {
    await servicio.ajustarMinutosClase(f.sesion_id, f.es_paquete ? 'paquete' : 'salon', minutos, motivo)
    await actualizar()
  }
  const guardarTarifa = async (g, precio, motivo) => {
    await servicio.fijarTarifaGrupo(docente.docente_id, g.salon_id, periodo.desde, precio, motivo)
    await actualizar()
  }
  const abrirReporte = () => {
    const ventana = window.open('', '_blank')
    if (!ventana) return setFalla('Allow pop-ups to open the report.')
    ventana.document.write(reportePagoHtml(docente, periodo, grupos.map(({ s, todas }) => ({ s, clases: todas }))))
    ventana.document.close()
    ventana.focus()
    ventana.print()
  }
  return (
    <div className="space-y-3 bg-slate-50/60 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">{bloqueado ? 'This period is paid: reopen it to change anything.' : puedeEditar ? 'Untick a class to leave it out of the payment; the amount updates.' : 'Classes counted in the payment.'}</p>
        <div className="flex flex-wrap gap-2">
          {puedeEditar && sinMarca.length > 0 && (
            <Button type="button" onClick={() => setMarcando(true)}>
              Add classes without mark ({sinMarca.length})
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={abrirReporte}>
            <Icon name="copy" className="h-4 w-4" /> Payment report
          </Button>
        </div>
      </div>
      {falla && <p className="text-sm text-rose-700">{falla}</p>}
      {grupos.map(({ s, todas, pagadas, noPagadas }) => {
        const filas = mostrarNoPagadas ? todas : todas.filter((f) => f.dictada ?? !!f.entrada)
        return (
          <section key={s.salon_id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
              <div>
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  {s.salon} {s.es_paquete && <Badge color="slate">Package</Badge>}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                  {s.es_paquete || s.servicio_codigo === 'adicional' ? <span>{s.servicio ?? '—'}</span> : <SelectorServicio salon={s} servicios={servicios} puedeEditar={puedeEditar} servicio={servicio} onCambio={onCambio} />}
                  <span>
                    {s.servicio_codigo === 'adicional' ? '' : `${s.alumnos} student${s.alumnos === 1 ? '' : 's'} · `}{s.precio_hora == null ? 'no rate' : `${fmtSoles(s.precio_hora)} / h`}
                  </span>
                  {s.precio_ajustado && <Badge color="peach">Adjusted rate · standard {fmtSoles(s.precio_base)}</Badge>}
                  {puedeEditar && !s.es_paquete && s.servicio_codigo !== 'adicional' && (
                    <button type="button" onClick={() => setReasignando(s)} className="font-semibold text-brand-700 hover:underline">
                      Change who taught
                    </button>
                  )}
                  {puedeEditar && (
                    <button type="button" onClick={() => setTarifando(s)} className="rounded-md p-1 text-slate-400 hover:bg-brand-50 hover:text-brand-700" aria-label={`Change the rate of ${s.salon}`} title="Change the rate per hour">
                      <Icon name="pencil" className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-right text-xs text-slate-500">
                <span className="block text-base font-bold tabular-nums text-brand-700">{fmtSoles(s.monto)}</span>
                {pagadas.length} counted · {fmtMinutos(s.minutos_pagables)}
                {noPagadas.length > 0 && <span className="block">{noPagadas.length} not counted{s.excluidas > 0 ? ` (${s.excluidas} excluded)` : ''}</span>}
              </p>
            </header>
            {filas.length === 0 ? (
              <p className="px-3 py-3 text-sm text-slate-500">No paid classes in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-slate-500">
                    <tr>
                      <th className="w-10 px-3 py-2">Pay</th>
                      <th className="px-2 py-2">Date</th>
                      <th className="px-2 py-2">Scheduled</th>
                      <th className="px-2 py-2">To pay</th>
                      <th className="px-2 py-2">Entry → exit</th>
                      <th className="px-2 py-2">Status</th>
                      {puedeEditar && <th className="px-2 py-2" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filas.map((f) => {
                      const paga = sePaga(f)
                      const elegible = f.dictada ?? !!f.entrada
                      return (
                        <tr key={f.sesion_id} className={paga ? '' : 'bg-slate-50 text-slate-400'}>
                          <td className="px-3 py-2">
                            {elegible && (
                              <input type="checkbox" checked={paga} disabled={!puedeEditar || f.tipo === 'adicional'} onChange={(e) => (e.target.checked ? alternar(f, false) : setExcluyendo(f))} aria-label={`Pay the class of ${formatFecha(f.fecha)}`} />
                            )}
                          </td>
                          <td className="whitespace-nowrap px-2 py-2">
                            {formatFecha(f.fecha)} {f.tipo === 'recuperacion' && <Badge color="slate">Make-up</Badge>}
                          </td>
                          <td className="whitespace-nowrap px-2 py-2">
                            {f.hora_inicio.slice(0, 5)}–{f.hora_fin.slice(0, 5)} <span className="text-xs text-slate-400">({fmtMinutos(f.minutos_programados)})</span>
                          </td>
                          <td className="whitespace-nowrap px-2 py-2">
                            {paga ? (
                              <span className="inline-flex items-center gap-1.5">
                                <span className={f.motivo_minutos ? 'font-semibold text-peach-700' : ''} title={f.motivo_minutos ?? undefined}>
                                  {fmtMinutos(minutosPagados(f))}
                                </span>
                                <span className="text-xs text-slate-500">{fmtSoles(montoClase(f, grupoPrecio(f)))}</span>
                                {puedeEditar && f.tipo !== 'adicional' && (
                                  <button type="button" onClick={() => setMinutando(f)} className="rounded-md p-1 text-slate-400 hover:bg-brand-50 hover:text-brand-700" aria-label="Change the paid time" title="Change the paid time">
                                    <Icon name="pencil" className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="whitespace-nowrap px-2 py-2 tabular-nums">
                            {f.entrada ? (
                              <>
                                {horaLima(f.entrada)} → {horaLima(f.salida) || <span className="text-xs text-peach-700">no exit</span>}
                                {f.minutos_tarde > 0 && <span className="ml-2 text-xs font-medium text-peach-700">{f.minutos_tarde} min late</span>}
                              </>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-2 py-2">{paga ? <Badge color="brand">{f.tipo === 'adicional' ? 'Approved' : `${bloqueado ? 'Paid' : 'Counted'}${f.ajustada ? ' · corrected' : !f.entrada ? ' · by attendance' : ''}`}</Badge> : motivoNoPaga(f, hoy)}
                            {f.excluida && <span className="ml-2 text-xs italic text-slate-500">{f.motivo_exclusion}</span>}</td>
                          {puedeEditar && (
                            <td className="px-2 py-2 text-right">
                              {!f.es_paquete && f.tipo !== 'adicional' && f.estado !== 'cancelada' && (
                                <button type="button" onClick={() => setEditando(f)} className="rounded-md p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-700" aria-label="Correct the mark" title="Correct the mark">
                                  <Icon name="pencil" className="h-4 w-4" />
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )
      })}
      {reasignando && (
        <ReasignarClases
          salon={reasignando}
          docentes={listaDocentes}
          onClose={() => {
            setReasignando(null)
            actualizar()
          }}
          onGuardar={(docenteId, hasta) => servicio.asignarDocenteClases(reasignando.salon_id, docenteId, hasta)}
        />
      )}
      {marcando && (
        <MarcarDictadas
          docente={docente.docente}
          clases={sinMarca}
          onClose={() => setMarcando(false)}
          onGuardar={async (sesiones, motivo) => {
            await servicio.marcarClasesDictadas(docente.docente_id, sesiones, motivo)
            await actualizar()
          }}
        />
      )}
      {editando && <AjustarMarca fila={editando} servicio={servicio} onClose={() => setEditando(null)} onGuardado={actualizar} />}
      {minutando && <MinutosClase fila={minutando} onClose={() => setMinutando(null)} onGuardar={(m, motivo) => guardarMinutos(minutando, m, motivo)} />}
      {tarifando && <TarifaGrupo grupo={tarifando} onClose={() => setTarifando(null)} onGuardar={(precio, motivo) => guardarTarifa(tarifando, precio, motivo)} />}
      {excluyendo && <MotivoExclusion fila={excluyendo} onClose={() => setExcluyendo(null)} onConfirmar={(motivo) => alternar(excluyendo, true, motivo)} />}
    </div>
  )
}

// Horas de los docentes por periodo de pago (del 28 al 27). Se pagan las horas programadas de las clases en las que el docente marcó entrada.
export default function HorasDocentes({ puedeEditar = false, docentes: listaDocentes = [], servicio = servicioReal }) {
  const [agregando, setAgregando] = useState(false)
  const [pestana, setPestana] = useState('horas')
  const [periodo, setPeriodo] = useState(() => periodoDe(hoyLima()))
  const [abierto, setAbierto] = useState(null) // docente_id con el detalle abierto
  const cargar = useCallback(() => servicio.resumenHoras(periodo.desde, periodo.hasta), [servicio, periodo])
  const resumen = useCarga(cargar, [])
  const cargarTarifas = useCallback(() => servicio.tarifasPago(), [servicio])
  const tarifas = useCarga(cargarTarifas, [])
  const servicios = [...new Map(tarifas.datos.map((r) => [r.servicio, r.servicio_nombre])).entries()]
  const [salonFiltro, setSalonFiltro] = useState('')
  const [mostrarNoPagadas, setMostrarNoPagadas] = useState(false)
  const [pagando, setPagando] = useState(null) // docente cuyo pago se confirma
  const cargarPagos = useCallback(() => servicio.pagosPeriodo(periodo.desde), [servicio, periodo])
  const pagos = useCarga(cargarPagos, [])
  const pagoDe = (id) => pagos.datos.find((p) => p.docente_id === id) ?? null
  useEffect(() => setAbierto(null), [periodo])
  const cargarAdicionales = useCallback(() => servicio.horasAdicionales(periodo.desde, periodo.hasta), [servicio, periodo])
  const adicionales = useCarga(cargarAdicionales, [])

  const [busqueda, setBusqueda] = useState('')
  const texto = busqueda.trim().toLowerCase()
  const filas = resumen.datos.filter((f) => (!salonFiltro || f.salon_id === salonFiltro) && (!texto || f.docente.toLowerCase().includes(texto)))
  const docentes = porDocente(filas)
  const t = totales(filas)
  const salones = [...new Map(resumen.datos.map((f) => [f.salon_id, f.salon])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
  const sinTarifa = filas.filter((f) => f.precio_hora == null).length
  const esActual = periodo.desde === periodoDe(hoyLima()).desde

  const exportar = () => {
    const blob = new Blob([resumenCsv(filas, periodo)], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `teacher-hours-${periodo.desde}_${periodo.hasta}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <>
      <PageHeader
        title="Teacher hours"
        description="Classes and additional hours by payment period (from the 28th to the 27th)"
        action={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={exportar} disabled={filas.length === 0}>
              <Icon name="copy" className="h-4 w-4" /> Export CSV
            </Button>
            {puedeEditar && (
              <Button type="button" onClick={() => setAgregando(true)}>
                Add additional hours
              </Button>
            )}
          </div>
        }
      />
      {agregando && <AgregarAdicional docentes={listaDocentes} servicio={servicio} onClose={() => setAgregando(false)} onGuardado={() => Promise.all([adicionales.recargar(), resumen.recargar()])} />}

      {puedeEditar && (
        <div className="mb-4">
          <Tabs tabs={[{ id: 'horas', label: 'Hours and payment', icon: 'clock' }, { id: 'revision', label: 'Payment review', icon: 'check' }]} activa={pestana} onCambiar={setPestana} etiqueta="Teacher hours views" />
        </div>
      )}

      {pestana === 'revision' && puedeEditar ? (
        <RevisionPagos servicio={servicio} />
      ) : (
        <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="inline-flex h-10 items-center rounded-full border border-brand-200 bg-white">
          <button type="button" onClick={() => setPeriodo(moverPeriodo(periodo, -1))} className="rounded-full p-2 text-slate-500 hover:text-brand-700" aria-label="Previous period">
            <Icon name="back" className="h-4 w-4" />
          </button>
          <span className="min-w-44 px-2 text-center text-sm font-semibold text-slate-900">{etiquetaPeriodo(periodo)}</span>
          <button type="button" onClick={() => setPeriodo(moverPeriodo(periodo, 1))} className="rounded-full p-2 text-slate-500 hover:text-brand-700" aria-label="Next period">
            <Icon name="back" className="h-4 w-4 rotate-180" />
          </button>
        </div>
        {!esActual && (
          <Button type="button" variant="ghost" onClick={() => setPeriodo(periodoDe(hoyLima()))}>
            Current period
          </Button>
        )}
        <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Search teacher…" aria-label="Search teacher" className="h-10 w-48 rounded-xl border border-slate-200 bg-white px-3 text-sm text-ink" />
        <select value={salonFiltro} onChange={(e) => setSalonFiltro(e.target.value)} className="h-10 max-w-56 rounded-xl border border-slate-200 bg-white px-3 text-sm text-ink" aria-label="Classroom">
          <option value="">All classrooms</option>
          {salones.map(([id, nombre]) => (
            <option key={id} value={id}>
              {nombre}
            </option>
          ))}
        </select>
        <label className="ml-auto inline-flex h-10 items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={mostrarNoPagadas} onChange={(e) => setMostrarNoPagadas(e.target.checked)} />
          Show classes not counted
        </label>
      </div>

      <RevisionAdicionales lista={adicionales} puedeEditar={puedeEditar} servicio={servicio} onCambio={() => Promise.all([adicionales.recargar(), resumen.recargar()])} />

      {resumen.error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">Could not load the report: {resumen.error}</p>
      ) : (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
            <div className="rounded-2xl bg-brand-700 p-4 text-white shadow-sm">
              <p className="text-xs font-medium text-brand-100">Amount to pay</p>
              <p className="mt-1 text-3xl font-bold tabular-nums">{fmtSoles(t.monto)}</p>
              <p className="mt-0.5 text-xs text-brand-100">
                {docentes.length} teacher{docentes.length === 1 ? '' : 's'} · {docentes.filter((d) => pagoDe(d.docente_id)).length} paid
                {sinTarifa > 0 && ` · ${sinTarifa} classroom(s) without a rate`}
              </p>
            </div>
            <Dato titulo="Hours to pay" valor={fmtMinutos(t.minutos_pagables)} detalle={`${fmtMinutos(t.minutos_programados)} scheduled`} />
            <Dato titulo="Without entry mark" valor={t.sin_marca} detalle={`${t.dictadas} of ${t.programadas} classes held`} alerta={t.sin_marca > 0} />
            <Dato titulo="Late minutes" valor={t.minutos_tarde} detalle="Entries after the start time" />
          </div>

          {resumen.cargando ? (
            <p className="px-4 py-8 text-center text-sm text-slate-500">Loading…</p>
          ) : docentes.length === 0 ? (
            <Card className="px-4 py-8 text-center text-sm text-slate-500">{resumen.datos.length ? 'No teacher matches the filters.' : 'There are no classes in this period.'}</Card>
          ) : (
            <div className="space-y-2">
              {docentes.map((d) => {
                const pagado = !!pagoDe(d.docente_id)
                return (
                  <FilaDocente key={d.docente_id} d={d} abierto={abierto === d.docente_id} pagado={pagado} onAlternar={() => setAbierto(abierto === d.docente_id ? null : d.docente_id)}>
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/60 px-4 pt-3">
                      <MarcaNativo docente={d} puedeEditar={puedeEditar && !pagado} servicio={servicio} onCambio={resumen.recargar} />
                      {puedeEditar && (
                        <Button type="button" variant={pagado ? 'secondary' : 'primary'} className="ml-auto" onClick={() => setPagando(porDocente(resumen.datos).find((x) => x.docente_id === d.docente_id))}>
                          {pagado ? 'Paid · reopen' : 'Mark as paid'}
                        </Button>
                      )}
                    </div>
                    <DetalleDocente listaDocentes={listaDocentes} periodo={periodo} docente={d} puedeEditar={puedeEditar} bloqueado={pagado} servicio={servicio} servicios={servicios} mostrarNoPagadas={mostrarNoPagadas} onCambio={resumen.recargar} />
                  </FilaDocente>
                )
              })}
            </div>
          )}
        </>
      )}
      <EnlaceZoom puedeEditar={puedeEditar} servicio={servicio} />
        </>
      )}
      {pagando && (
        <PagarPeriodo
          docente={pagando}
          periodo={periodo}
          pendientes={adicionales.datos.filter((a) => a.estado === 'pendiente' && a.docente_id === pagando.docente_id && a.fecha <= periodo.hasta).length}
          pago={pagoDe(pagando.docente_id)}
          onClose={() => setPagando(null)}
          onConfirmar={async (pagar, nota) => {
            await servicio.marcarPeriodoPagado(pagando.docente_id, periodo.desde, periodo.hasta, pagar, nota)
            await pagos.recargar()
          }}
        />
      )}
    </>
  )
}
