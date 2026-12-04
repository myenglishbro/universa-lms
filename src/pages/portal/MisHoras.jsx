import { useCallback, useState } from 'react'
import EstadoAdicional from '../../components/docentes/EstadoAdicional'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Field from '../../components/ui/Field'
import Icon from '../../components/ui/Icon'
import Modal from '../../components/ui/Modal'
import PageHeader from '../../components/ui/PageHeader'
import useCarga from '../../hooks/useCarga'
import { etiquetaPeriodo, fmtMinutos, fmtSoles, hoyLima, minutosPagados, montoClase, moverPeriodo, periodoDe, sePaga, totales } from '../../lib/horasDocentes'
import { formatFecha } from '../../lib/salones'
import * as servicio from '../../services/horas'

function Registrar({ tipos, onClose, onGuardado }) {
  const [form, setForm] = useState({ tipo: tipos[0]?.id ?? '', fecha: hoyLima(), hora: '', minutos: '30', descripcion: '' })
  const [guardando, setGuardando] = useState(false)
  const [falla, setFalla] = useState('')
  const tipo = tipos.find((t) => t.id === form.tipo)
  const minutos = Number(form.minutos)
  const campo = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) })
  const enviar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    setFalla('')
    try {
      await servicio.registrarHoraAdicional({ ...form, minutos })
      await onGuardado(form.fecha)
      onClose()
    } catch (err) {
      setFalla(err.message)
      setGuardando(false)
    }
  }
  return (
    <Modal title="Add additional hours" subtitulo="Work done outside your scheduled classes" onClose={onClose}>
      <form onSubmit={enviar} className="space-y-4">
        <Field label="Activity" options={tipos.map((t) => ({ value: t.id, label: t.nombre }))} {...campo('tipo')} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Date" type="date" max={hoyLima()} required {...campo('fecha')} />
          <Field label="Start time" type="time" required {...campo('hora')} />
          <Field label="Minutes" type="number" min={5} max={tipo?.max_minutos} required {...campo('minutos')} />
        </div>
        <Field label="What did you do?" as="textarea" rows={3} minLength={3} maxLength={300} required placeholder="E.g. Tutoring with a student before the exam" {...campo('descripcion')} />
        {tipo && minutos > 0 && (
          <p className="text-sm text-slate-600">
            Estimated: <strong>{fmtSoles((minutos / 60) * tipo.precio_hora)}</strong> ({fmtSoles(tipo.precio_hora)} / h). It counts once administration approves it.
          </p>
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
          <Button type="submit" disabled={guardando}>
            {guardando ? 'Sending…' : 'Send for approval'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

// Todo lo que el docente ha trabajado en el periodo de pago: clases y horas adicionales, con su monto.
export default function MisHoras() {
  const [periodo, setPeriodo] = useState(() => periodoDe(hoyLima()))
  const [registrando, setRegistrando] = useState(false)
  const [falla, setFalla] = useState('')
  const cargar = useCallback(async () => {
    const { desde, hasta } = periodo
    const info = await servicio.misHorasInfo(desde)
    const [resumen, detalle, adicionales] = await Promise.all([servicio.resumenHoras(desde, hasta), servicio.detalleHoras(desde, hasta, info.docente_id), servicio.horasAdicionales(desde, hasta, true)])
    // Quien además es de administración recibe a todos los docentes: aquí solo lo propio.
    return { desde, info, resumen: resumen.filter((f) => f.docente_id === info.docente_id), detalle, adicionales }
  }, [periodo])
  const carga = useCarga(cargar, null)
  const datos = carga.datos?.desde === periodo.desde ? carga.datos : null
  const hoy = hoyLima()
  const t = totales(datos?.resumen ?? [])
  const pago = datos?.info.pago
  const precioDe = (f) => datos.resumen.find((s) => s.salon_id === f.salon_id)?.precio_hora
  const clases = (datos?.detalle ?? []).filter((f) => f.estado !== 'cancelada' && f.fecha <= hoy)
  const pendientes = (datos?.adicionales ?? []).filter((a) => a.estado === 'pendiente').length

  const quitar = async (id) => {
    setFalla('')
    try {
      await servicio.eliminarHoraAdicional(id)
      await carga.recargar()
    } catch (e) {
      setFalla(e.message)
    }
  }

  return (
    <>
      <PageHeader title="My hours" description="Your classes and additional hours by payment period (from the 28th to the 27th)" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center rounded-full border border-slate-200 bg-white">
          <button type="button" onClick={() => setPeriodo(moverPeriodo(periodo, -1))} className="rounded-full p-2 text-slate-500 hover:text-brand-700" aria-label="Previous period">
            <Icon name="back" className="h-4 w-4" />
          </button>
          <span className="px-2 text-sm font-semibold text-slate-900">{etiquetaPeriodo(periodo)}</span>
          <button type="button" onClick={() => setPeriodo(moverPeriodo(periodo, 1))} className="rounded-full p-2 text-slate-500 hover:text-brand-700" aria-label="Next period">
            <Icon name="back" className="h-4 w-4 rotate-180" />
          </button>
        </div>
        <Button type="button" className="ml-auto" onClick={() => setRegistrando(true)} disabled={!datos}>
          Add additional hours
        </Button>
      </div>
      {falla && <p className="mb-3 text-sm text-rose-700">{falla}</p>}
      {carga.error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">Could not load your hours: {carga.error}</p>
      ) : !datos ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="p-4">
              <p className="text-xs font-medium uppercase text-slate-500">{pago ? 'Paid' : 'Estimated amount'}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{fmtSoles(pago ? pago.monto : t.monto)}</p>
              <p className="text-xs text-slate-500">{pago ? 'This period is closed' : 'Before bonuses or deductions; may change until paid'}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium uppercase text-slate-500">Hours counted</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{fmtMinutos(pago ? pago.minutos : t.minutos_pagables)}</p>
              <p className="text-xs text-slate-500">{pendientes} request(s) waiting for approval</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium uppercase text-slate-500">Classes without entry mark</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{t.sin_marca}</p>
              <p className="text-xs text-slate-500">They are not paid: tell administration if you taught them</p>
            </Card>
          </div>

          <Card className="p-4">
            <h2 className="text-sm font-semibold text-slate-900">Additional hours</h2>
            {datos.adicionales.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No additional hours in this period.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100">
                {datos.adicionales.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">{a.tipo}</p>
                      <p className="text-xs text-slate-500">
                        {formatFecha(a.fecha)} {a.hora_inicio.slice(0, 5)} · {fmtMinutos(a.minutos)} · {a.descripcion}
                      </p>
                      {a.motivo_revision && <p className="text-xs italic text-slate-500">Administration: {a.motivo_revision}</p>}
                      {a.fecha_pago && periodoDe(a.fecha_pago).desde !== periodoDe(a.fecha).desde && <p className="text-xs text-peach-700">Counted in the period {etiquetaPeriodo(periodoDe(a.fecha_pago))}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <EstadoAdicional fila={a} />
                      {a.estado === 'pendiente' && (
                        <Button type="button" variant="ghost" className="px-3 py-1 text-xs" onClick={() => quitar(a.id)}>
                          Remove
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="overflow-x-auto p-4">
            <h2 className="text-sm font-semibold text-slate-900">Everything worked</h2>
            {clases.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">Nothing yet in this period.</p>
            ) : (
              <table className="mt-2 w-full text-sm">
                <thead className="text-left text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-2">Date</th>
                    <th className="px-2 py-2">Classroom / activity</th>
                    <th className="px-2 py-2 text-right">Time</th>
                    <th className="px-2 py-2 text-right">Amount</th>
                    <th className="px-2 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clases.map((f) => (
                    <tr key={f.sesion_id}>
                      <td className="whitespace-nowrap py-2 pr-2">
                        {formatFecha(f.fecha)} {f.hora_inicio.slice(0, 5)}
                      </td>
                      <td className="px-2 py-2">{f.salon}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-right">{sePaga(f) ? fmtMinutos(minutosPagados(f)) : '—'}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-right">{sePaga(f) ? fmtSoles(montoClase(f, precioDe(f))) : '—'}</td>
                      <td className="px-2 py-2">
                        {sePaga(f) ? <Badge color="brand">Counted</Badge> : f.excluida ? <Badge>Not paid</Badge> : <Badge color="peach">Not marked</Badge>}
                        {(f.motivo_exclusion || f.motivo_minutos) && <span className="ml-2 text-xs italic text-slate-500">{f.motivo_exclusion || f.motivo_minutos}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      )}
      {registrando && (
        <Registrar
          tipos={datos.info.tipos}
          onClose={() => setRegistrando(false)}
          onGuardado={async (fecha) => {
            const p = periodoDe(fecha)
            if (p.desde === periodo.desde) await carga.recargar()
            else setPeriodo(p)
          }}
        />
      )}
    </>
  )
}
