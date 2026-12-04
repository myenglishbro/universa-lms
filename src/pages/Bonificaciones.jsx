import { useCallback, useState } from 'react'
import Ejemplos from '../components/bonificaciones/Ejemplos'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Field, { inputClass } from '../components/ui/Field'
import Icon from '../components/ui/Icon'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import useCarga from '../hooks/useCarga'
import { liquidacionCsv, penalizacionDe, puntosDe, seDescuenta, tablaMensual, valorMinutos } from '../lib/bonificaciones'
import { etiquetaPeriodo, fmtMinutos, fmtSoles, hoyLima, moverPeriodo, periodoDe } from '../lib/horasDocentes'
import * as servicioReal from '../services/bonificaciones'

const ESTADOS = [
  { value: 'pendiente', label: 'Pending review (does not count)' },
  { value: 'aprobada', label: 'Approved (counts)' },
  { value: 'justificada', label: 'Justified (no penalty)' },
  { value: 'universa', label: 'UNIVERSA’s fault (no penalty)' },
  { value: 'anulada', label: 'Voided' },
]
const COLOR_ESTADO = { pendiente: 'peach', aprobada: 'brand', justificada: 'slate', universa: 'slate', anulada: 'slate' }
const horas = (min) => fmtMinutos(min)

// Ejecuta una acción mostrando el estado y el error.
function useAccion() {
  const [ocupado, setOcupado] = useState(false)
  const [falla, setFalla] = useState('')
  const ejecutar = async (accion) => {
    setOcupado(true)
    setFalla('')
    try {
      await accion()
      return true
    } catch (e) {
      setFalla(e.message)
      return false
    } finally {
      setOcupado(false)
    }
  }
  return { ocupado, falla, ejecutar }
}
const Falla = ({ texto }) =>
  texto ? (
    <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
      {texto}
    </p>
  ) : null

// Registrar una incidencia: motivo, fecha y salón. Puntos, porcentaje y tarifa salen solos de las reglas y del salón elegido.
function FormIncidencia({ inicial, docenteId, periodo, tipos, lineas, tarifas, onClose, onGuardar }) {
  const hoy = hoyLima()
  const conTarifa = lineas.filter((l) => l.precio_hora != null)
  const [v, setV] = useState(() => ({
    tipo_id: inicial?.tipo_id ?? '',
    fecha: inicial?.fecha ?? (hoy >= periodo.desde && hoy <= periodo.hasta ? hoy : periodo.hasta),
    curso: inicial?.curso ?? (conTarifa.length === 1 ? conTarifa[0].nombre : ''),
    cantidad: inicial?.cantidad ?? 1,
    minutos: inicial?.minutos || '',
    estado: inicial?.estado ?? 'aprobada',
    evidencia: inicial?.evidencia ?? '',
    observaciones: inicial?.observaciones ?? '',
  }))
  const { ocupado, falla, ejecutar } = useAccion()
  const campo = (name) => ({ value: v[name], onChange: (e) => setV({ ...v, [name]: e.target.value }) })

  const tipo = tipos.find((t) => t.id === v.tipo_id)
  const mismoTipo = inicial?.tipo_id === v.tipo_id
  const conMinutos = tipo && (tipo.categoria !== 'administrativa' || tipo.id === 'fin_anticipado')
  // La tarifa es la del salón; sin salón, la primera del docente (o la más baja de la tabla si no tiene clases).
  const precio = Number(
    inicial && inicial.curso === v.curso
      ? inicial.precio_hora
      : (conTarifa.find((l) => l.nombre === v.curso)?.precio_hora ?? conTarifa[0]?.precio_hora ?? Math.min(...tarifas.map((t) => Number(t.precio_hora)))),
  )
  const incidencia = tipo && {
    id: inicial?.id ?? '',
    docente_id: docenteId,
    tipo_id: tipo.id,
    fecha: v.fecha,
    curso: v.curso,
    cantidad: Number(v.cantidad),
    precio_hora: precio,
    puntos_unidad: mismoTipo ? inicial.puntos_unidad : tipo.puntos,
    pct_unidad: Number(mismoTipo ? inicial.pct_unidad : tipo.pct),
    minutos: conMinutos ? Number(v.minutos) : 0,
    // Una inasistencia sin marca de entrada ya no se paga; una tardanza o un final anticipado sí hay que restarlos.
    descontar: !!conMinutos && tipo.categoria !== 'inasistencia' && Number(v.minutos) > 0,
    estado: v.estado,
    evidencia: v.evidencia,
    observaciones: v.observaciones,
  }
  const efecto = incidencia && { ...incidencia, estado: 'aprobada' }
  const resta = incidencia && seDescuenta(efecto, lineas) ? valorMinutos(incidencia.minutos, precio) : 0

  const guardar = async (e) => {
    e.preventDefault()
    if (await ejecutar(() => onGuardar(incidencia))) onClose()
  }

  return (
    <Modal title={inicial ? 'Edit incident' : 'New incident'} onClose={onClose}>
      <form onSubmit={guardar} className="space-y-3">
        <Field label="Reason" required autoFocus {...campo('tipo_id')} options={[{ value: '', label: 'Choose a reason…', disabled: true }, ...tipos.map((t) => ({ value: t.id, label: `${t.nombre} · ${t.puntos} pt` }))]} />
        <Field label="Date" type="date" min={periodo.desde} max={periodo.hasta} required {...campo('fecha')} />
        <Field label="Classroom" {...campo('curso')} options={[...lineas.map((l) => ({ value: l.nombre, label: l.nombre })), { value: '', label: 'General (no classroom)' }]} />
        {conMinutos && <Field label="Minutes not worked (optional)" type="number" min={0} {...campo('minutos')} />}

        <details open={!!inicial && (inicial.cantidad > 1 || inicial.estado !== 'aprobada')}>
          <summary className="cursor-pointer text-sm font-semibold text-brand-700">More options</summary>
          <div className="mt-3 space-y-3">
            <Field label="How many times" type="number" min={1} max={100} required {...campo('cantidad')} />
            <Field label="Status" options={ESTADOS} {...campo('estado')} />
            <Field label="Evidence (link or note)" maxLength={1000} {...campo('evidencia')} />
            <Field label="Observations" as="textarea" rows={2} maxLength={1000} required={v.estado === 'justificada' || v.estado === 'universa'} {...campo('observaciones')} />
          </div>
        </details>

        {incidencia && (
          <div className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">
            {v.estado !== 'aprobada' ? (
              'With this status it takes no points or money.'
            ) : (
              <>
                <p>
                  <strong>{puntosDe(efecto)} points</strong> · <strong>− {fmtSoles(penalizacionDe(efecto))}</strong> from the bonus
                </p>
                {resta > 0 && <p>− {fmtSoles(resta)} from base pay (time not worked)</p>}
                <p className="text-xs text-brand-700">Calculated at {fmtSoles(precio)} per hour.</p>
              </>
            )}
          </div>
        )}
        <Falla texto={falla} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={ocupado || !tipo}>
            {ocupado ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function FormLinea({ linea, onClose, onGuardar }) {
  const [v, setV] = useState(() => ({
    nombre: linea?.nombre ?? '',
    programadas: linea ? linea.minutos_programados / 60 : '',
    dictadas: linea ? linea.minutos_dictados / 60 : '',
    precio: linea?.precio_hora ?? '',
    motivo: linea?.motivo ?? '',
  }))
  const { ocupado, falla, ejecutar } = useAccion()
  const campo = (name) => ({ value: v[name], onChange: (e) => setV({ ...v, [name]: e.target.value }) })
  const clave = linea?.clave ?? `manual-${Date.now()}`
  const enviar = async (datos) => {
    if (await ejecutar(() => onGuardar(clave, datos))) onClose()
  }
  return (
    <Modal title={linea ? 'Hours and rate' : 'Add hours by hand'} subtitulo={linea?.nombre} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          enviar({ nombre: v.nombre, minutos_programados: Math.round(Number(v.programadas) * 60), minutos_dictados: Math.round(Number(v.dictadas) * 60), precio_hora: Number(v.precio), motivo: v.motivo })
        }}
      >
        {!linea && <Field label="Course or program" required maxLength={200} {...campo('nombre')} />}
        <Field label="Scheduled hours" type="number" min={0} step="any" required {...campo('programadas')} />
        <Field label="Hours actually taught" type="number" min={0} step="any" required {...campo('dictadas')} hint="Enter the net hours: absences and lateness will not be subtracted again." />
        <Field label="Rate per hour (S/)" type="number" min={0} step="0.01" required {...campo('precio')} />
        <Field label="Reason" required maxLength={500} {...campo('motivo')} />
        <Falla texto={falla} />
        <div className="flex flex-wrap justify-between gap-2">
          {linea?.manual ? (
            <Button type="button" variant="ghost" disabled={ocupado} onClick={() => enviar(null)}>
              {linea.clave.startsWith('manual-') ? 'Remove line' : 'Use system hours'}
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" disabled={ocupado}>
            {ocupado ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function Ficha({ fila, periodo, datos, puedeGuardar, onClose, onCambio, servicio }) {
  const [incidencia, setIncidencia] = useState(null) // 'nueva' o la fila a editar
  const [linea, setLinea] = useState(null)
  const { ocupado, falla, ejecutar } = useAccion()
  const t = fila.totales
  const cerrada = !!fila.guardada
  const nombreTipo = new Map(datos.tipos.map((x) => [x.id, x.nombre]))
  const recargar = async (accion) => {
    await accion()
    await onCambio()
  }
  const resumen = [
    ['Scheduled pay', fmtSoles(t.programado)],
    ['Base pay (hours taught)', fmtSoles(t.base)],
    [`Potential bonus`, fmtSoles(t.potencial)],
    ['A · potential − penalties', fmtSoles(t.bono_a)],
    [`B · limit for ${t.puntos} points (${t.pct_tramo}%)`, fmtSoles(t.bono_b)],
    ['Final bonus (lower of A and B)', fmtSoles(t.bono)],
  ]

  return (
    <Modal title={fila.nombre} subtitulo={`${etiquetaPeriodo(periodo)} · ${cerrada ? 'saved' : 'simulation'} · ${t.medida}`} onClose={onClose} wide="full">
      <div className="space-y-6">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {resumen.map(([titulo, valor]) => (
            <div key={titulo} className="rounded-xl border border-slate-200 px-3 py-2">
              <p className="text-xs text-slate-500">{titulo}</p>
              <p className="text-lg font-semibold text-slate-900">{valor}</p>
            </div>
          ))}
          <div className="rounded-xl bg-brand-600 px-3 py-2 text-white sm:col-span-2">
            <p className="text-xs text-brand-100">Total pay</p>
            <p className="text-2xl font-bold">{fmtSoles(t.total)}</p>
          </div>
        </div>

        <section>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-slate-900">Hours and rates</h3>
            {!cerrada && (
              <Button type="button" variant="secondary" onClick={() => setLinea('nueva')}>
                Add hours by hand
              </Button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-1 pr-3">Course</th>
                  <th className="px-2 text-right">Scheduled</th>
                  <th className="px-2 text-right">Taught</th>
                  <th className="px-2 text-right">Rate</th>
                  <th className="px-2 text-right">Pay</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fila.lineas.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-3 text-slate-500">
                      No classes in this period.
                    </td>
                  </tr>
                )}
                {fila.lineas.map((l) => (
                  <tr key={l.clave}>
                    <td className="py-2 pr-3">
                      {l.nombre} {l.manual && <Badge color="peach">By hand</Badge>}
                      <span className="block text-xs text-slate-500">{l.motivo || l.programa}</span>
                    </td>
                    <td className="px-2 text-right">{horas(l.minutos_programados)}</td>
                    <td className="px-2 text-right">{horas(l.minutos_dictados)}</td>
                    <td className="px-2 text-right">{l.precio_hora == null ? <Badge color="rose">No rate</Badge> : fmtSoles(l.precio_hora)}</td>
                    <td className="px-2 text-right font-semibold">{fmtSoles(valorMinutos(l.minutos_dictados, l.precio_hora))}</td>
                    <td className="text-right">
                      {!cerrada && (
                        <Button type="button" variant="ghost" onClick={() => setLinea(l)}>
                          Edit
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {t.descuento_extra > 0 && <p className="mt-1 text-sm text-rose-700">Unworked time subtracted from base pay: − {fmtSoles(t.descuento_extra)}</p>}
        </section>

        <section>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-slate-900">
              Incidents · {t.puntos} points · penalties {fmtSoles(t.penalizaciones)}
            </h3>
            {!cerrada && (
              <Button type="button" onClick={() => setIncidencia('nueva')}>
                Add incident
              </Button>
            )}
          </div>
          {fila.incidencias.length === 0 ? (
            <p className="text-sm text-slate-500">No incidents recorded.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {fila.incidencias.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900">
                      {nombreTipo.get(i.tipo_id)} × {i.cantidad} <Badge color={COLOR_ESTADO[i.estado]}>{ESTADOS.find((e) => e.value === i.estado)?.label.split(' (')[0]}</Badge>
                    </p>
                    <p className="text-xs text-slate-500">
                      {[i.fecha, i.curso || 'General', `${fmtSoles(i.precio_hora)} / h`, i.minutos ? `${i.minutos} min${seDescuenta(i, fila.lineas) ? ' subtracted' : ''}` : '', i.motivo_ajuste && `Override: ${i.motivo_ajuste}`, i.evidencia && `Evidence: ${i.evidencia}`, i.observaciones].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <span className="text-slate-700">
                    {puntosDe(i)} pts · {fmtSoles(penalizacionDe(i))}
                  </span>
                  {!cerrada && (
                    <span>
                      <Button type="button" variant="ghost" onClick={() => setIncidencia(i)}>
                        Edit
                      </Button>
                      <Button type="button" variant="ghost" disabled={ocupado} onClick={() => window.confirm('Delete this incident?') && ejecutar(() => recargar(() => servicio.borrarIncidencia(i.id)))}>
                        Delete
                      </Button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <Falla texto={falla} />
        <div className="flex flex-wrap items-center justify-end gap-3">
          {!cerrada && t.pendientes > 0 && <p className="text-sm text-peach-700">{t.pendientes} incident(s) still pending review.</p>}
          {cerrada ? (
            <Button
              type="button"
              variant="ghost"
              disabled={ocupado}
              onClick={() => window.confirm('Reopen this settlement? The saved values are discarded and recalculated with today’s data.') && ejecutar(() => recargar(() => servicio.guardarLiquidacion(fila.id, periodo.desde, periodo.hasta, null)))}
            >
              Reopen settlement
            </Button>
          ) : (
            <Button
              type="button"
              disabled={ocupado || !puedeGuardar || t.sin_tarifa > 0}
              onClick={() => ejecutar(() => recargar(() => servicio.guardarLiquidacion(fila.id, periodo.desde, periodo.hasta, { lineas: fila.lineas, incidencias: fila.incidencias, totales: t, config: datos.config })))}
            >
              Save settlement
            </Button>
          )}
        </div>
      </div>

      {incidencia && (
        <FormIncidencia
          inicial={incidencia === 'nueva' ? null : incidencia}
          docenteId={fila.id}
          periodo={periodo}
          tipos={datos.tipos}
          lineas={fila.lineas}
          tarifas={datos.tarifas}
          onClose={() => setIncidencia(null)}
          onGuardar={(x) => recargar(() => servicio.guardarIncidencia(x))}
        />
      )}
      {linea && <FormLinea linea={linea === 'nueva' ? null : linea} onClose={() => setLinea(null)} onGuardar={(clave, x) => recargar(() => servicio.guardarLinea(fila.id, periodo.desde, clave, x))} />}
    </Modal>
  )
}

function Reglas({ datos, onClose, onCambio, servicio }) {
  const [pctMax, setPctMax] = useState(datos.config.pct_max)
  const [tramos, setTramos] = useState(datos.config.tramos)
  const [plazos, setPlazos] = useState(datos.config.plazos)
  const [tipos, setTipos] = useState(datos.tipos)
  const [tarifas, setTarifas] = useState(datos.tarifas)
  const { ocupado, falla, ejecutar } = useAccion()
  const cambiar = (set, i, k, valor) => set((lista) => lista.map((x, j) => (j === i ? { ...x, [k]: valor } : x)))
  const numero = (set, lista, i, k, extra) => <input type="number" min={0} step="any" required className={`${inputClass} w-28`} value={lista[i][k]} onChange={(e) => cambiar(set, i, k, e.target.value)} {...extra} />

  const guardar = async (e) => {
    e.preventDefault()
    const ok = await ejecutar(async () => {
      await servicio.guardarReglas(
        Number(pctMax),
        tramos.map((t) => ({ ...t, desde: Number(t.desde), pct: Number(t.pct) })),
        plazos,
        tipos.map((t) => ({ id: t.id, puntos: Number(t.puntos), pct: Number(t.pct) })),
      )
      const cambiadas = tarifas.filter((t, i) => Number(t.precio_hora) !== Number(datos.tarifas[i].precio_hora))
      if (cambiadas.length) await servicio.guardarTarifas(cambiadas.map((t) => ({ id: t.id, precio_hora: Number(t.precio_hora) })))
      await onCambio()
    })
    if (ok) onClose()
  }
  const Seccion = 'mb-2 font-semibold text-slate-900'
  const filaCls = 'flex items-center gap-2 border-b border-slate-100 py-1.5 text-sm'

  return (
    <Modal title="Rules and rates" subtitulo="Saved settlements keep their original values" onClose={onClose} wide="xl">
      <form onSubmit={guardar} className="space-y-6">
        <Field label="Maximum bonus (% of base pay)" type="number" min={0} max={100} step="any" required value={pctMax} onChange={(e) => setPctMax(e.target.value)} hint="The limits by points shrink or grow in the same proportion." />
        <section>
          <h3 className={Seccion}>Rates per hour (S/)</h3>
          <p className="mb-2 text-xs text-slate-500">These are the same rates used by Teacher hours: changing them also recalculates unsaved and past periods there.</p>
          {tarifas.map((t, i) => (
            <div key={t.id} className={filaCls}>
              <span className="flex-1">
                {t.servicio_nombre} · {t.alumnos_max === t.alumnos_min ? t.alumnos_min : `${t.alumnos_min}–${t.alumnos_max ?? 'more'}`} student(s){t.nativo ? ' · native' : ''}
              </span>
              {numero(setTarifas, tarifas, i, 'precio_hora', { 'aria-label': `Rate ${t.servicio_nombre}` })}
            </div>
          ))}
        </section>
        <section>
          <h3 className={Seccion}>Incidents: points and % of one hour</h3>
          {tipos.map((t, i) => (
            <div key={t.id} className={filaCls}>
              <span className="flex-1">{t.nombre}</span>
              {numero(setTipos, tipos, i, 'puntos', { step: 1, 'aria-label': `Points ${t.nombre}` })}
              {numero(setTipos, tipos, i, 'pct', { 'aria-label': `Percent ${t.nombre}` })}
            </div>
          ))}
        </section>
        <section>
          <h3 className={Seccion}>Limits by points: from points · max % (on a 10% scale) · action</h3>
          {tramos.map((t, i) => (
            <div key={i} className={filaCls}>
              {numero(setTramos, tramos, i, 'desde', { step: 1, disabled: i === 0, 'aria-label': 'From points' })}
              {numero(setTramos, tramos, i, 'pct', { 'aria-label': 'Max percent' })}
              <input className={inputClass} value={t.medida} onChange={(e) => cambiar(setTramos, i, 'medida', e.target.value)} aria-label="Action" />
            </div>
          ))}
        </section>
        <section>
          <h3 className={Seccion}>Deadlines (reference)</h3>
          {plazos.map((p, i) => (
            <div key={p.nombre} className={filaCls}>
              <span className="flex-1">{p.nombre}</span>
              <input className={`${inputClass} max-w-56`} value={p.plazo} onChange={(e) => cambiar(setPlazos, i, 'plazo', e.target.value)} aria-label={p.nombre} />
            </div>
          ))}
        </section>
        <Falla texto={falla} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={ocupado}>
            {ocupado ? 'Saving…' : 'Save rules'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

// Color del nivel según el porcentaje de bonificación que todavía permiten sus puntos.
const colorNivel = (t, pctMax) => (t.pct_tramo >= Number(pctMax) ? 'brand' : t.pct_tramo >= Number(pctMax) / 2 ? 'peach' : 'rose')
const iniciales = (nombre) => nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase()
const conActividad = (f) => f.guardada || f.totales.minutos_programados > 0 || f.totales.minutos_dictados > 0 || f.incidencias.length > 0

function Indicador({ titulo, valor, detalle, destacado }) {
  return (
    <div className={`rounded-2xl px-4 py-3 ${destacado ? 'bg-brand-600 text-white' : 'border border-brand-100 bg-white'}`}>
      <p className={`text-xs ${destacado ? 'text-brand-100' : 'text-slate-500'}`}>{titulo}</p>
      <p className={`text-xl font-bold ${destacado ? '' : 'text-slate-900'}`}>{valor}</p>
      <p className={`text-xs ${destacado ? 'text-brand-100' : 'text-slate-500'}`}>{detalle}</p>
    </div>
  )
}

const Conteo = ({ n, texto, color }) => (n > 0 ? <Badge color={color}>{n} {texto}</Badge> : null)

function Tabla({ filas, pctMax, onAbrir }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-3">Teacher</th>
            <th className="px-3 py-3">Hours taught</th>
            <th className="px-3 py-3 text-right">Base pay</th>
            <th className="px-3 py-3">Incidents</th>
            <th className="px-3 py-3 text-right">Bonus</th>
            <th className="px-3 py-3 text-right">Total pay</th>
            <th className="w-10" />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {filas.map((f) => {
            const t = f.totales
            const avance = t.minutos_programados ? Math.min(100, (t.minutos_dictados / t.minutos_programados) * 100) : 0
            return (
              <tr key={f.id} onClick={() => onAbrir(f.id)} className="cursor-pointer transition-colors hover:bg-brand-50/50">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">{iniciales(f.nombre)}</span>
                    <div>
                      <button type="button" className="text-left font-semibold text-slate-900 hover:text-brand-700">
                        {f.nombre}
                      </button>
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        <Badge color={colorNivel(t, pctMax)}>{t.medida}</Badge>
                        {f.guardada && <Badge color="brand">Saved</Badge>}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="min-w-36 px-3 py-3">
                  <p className="font-medium text-slate-900">{horas(t.minutos_dictados)}</p>
                  <div className="my-1 h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-brand-500" style={{ width: `${avance}%` }} />
                  </div>
                  <p className="text-xs text-slate-500">of {horas(t.minutos_programados)} scheduled</p>
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right">
                  <p className="font-medium text-slate-900">{fmtSoles(t.base)}</p>
                  {t.descuento_tiempo > 0 && <p className="text-xs text-rose-700">{fmtSoles(t.descuento_tiempo)} unworked</p>}
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap gap-1">
                    <Conteo n={t.tardanzas} texto="late" color="peach" />
                    <Conteo n={t.inasistencias} texto="absent" color="rose" />
                    <Conteo n={t.administrativas} texto="other" color="slate" />
                    <Conteo n={t.pendientes} texto="to review" color="peach" />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {t.puntos} points{t.penalizaciones > 0 && <> · − {fmtSoles(t.penalizaciones)}</>}
                  </p>
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right">
                  <p className="font-medium text-slate-900">{fmtSoles(t.bono)}</p>
                  <p className="text-xs text-slate-500">of {fmtSoles(t.potencial)}</p>
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right text-base font-bold text-brand-700">{fmtSoles(t.total)}</td>
                <td className="pr-3 text-slate-400">
                  <Icon name="down" className="h-4 w-4 -rotate-90" />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default function Bonificaciones({ docentes, servicio = servicioReal }) {
  const [periodo, setPeriodo] = useState(() => periodoDe(hoyLima()))
  const [abierto, setAbierto] = useState(null)
  const [reglas, setReglas] = useState(false)
  const [ejemplos, setEjemplos] = useState(false)
  const [buscar, setBuscar] = useState('')
  const [todos, setTodos] = useState(false)
  const cargar = useCallback(() => servicio.cargarMes(periodo.desde, periodo.hasta).then((m) => ({ ...m, desde: periodo.desde })), [servicio, periodo])
  const mes = useCarga(cargar, null)
  const listo = mes.datos?.desde === periodo.desde ? mes.datos : null // nunca mezcla datos de otro mes
  const filas = listo ? tablaMensual({ docentes, resumen: listo.resumen, datos: listo.datos }) : []
  const fila = filas.find((f) => f.id === abierto)
  const suma = (k) => filas.reduce((a, f) => a + f.totales[k], 0)
  const activos = filas.filter(conActividad)
  const texto = buscar.trim().toLowerCase()
  // Buscar encuentra a cualquiera; sin búsqueda se ocultan los docentes sin clases ni incidencias en el mes.
  const visibles = texto ? filas.filter((f) => f.nombre.toLowerCase().includes(texto)) : todos ? filas : activos

  const exportar = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([liquidacionCsv(filas, periodo)], { type: 'text/csv;charset=utf-8' }))
    a.download = `bonuses-${periodo.desde}_${periodo.hasta}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <>
      <PageHeader title="Bonuses & Deductions" description="Monthly performance and settlement per teacher (from the 28th to the 27th)" />
      <p className="mb-4 rounded-xl bg-peach-50 px-4 py-2.5 text-sm text-peach-700">Simulation: its financial application is subject to management approval and contractual and legal validation. It does not change what Teacher hours pays.</p>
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
        <input type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Search teacher…" aria-label="Search teacher" className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-ink" />
        <label className="inline-flex h-10 items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} />
          Show teachers without activity
        </label>
        <Button type="button" className="ml-auto" onClick={() => setEjemplos(true)} disabled={!listo}>
          <Icon name="info" className="h-4 w-4" /> How it works
        </Button>
        <Button type="button" variant="secondary" onClick={() => setReglas(true)} disabled={!listo}>
          Rules and rates
        </Button>
        <Button type="button" variant="secondary" onClick={exportar} disabled={filas.length === 0}>
          <Icon name="copy" className="h-4 w-4" /> Export CSV
        </Button>
      </div>

      {mes.error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">Could not load the month: {mes.error}</p>
      ) : !listo ? (
        <Card>
          <p className="px-4 py-8 text-center text-sm text-slate-500">Loading…</p>
        </Card>
      ) : (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Indicador destacado titulo="Total to pay" valor={fmtSoles(suma('total'))} detalle={`${activos.length} teacher(s) with activity`} />
            <Indicador titulo="Base pay" valor={fmtSoles(suma('base'))} detalle={`${horas(suma('minutos_dictados'))} taught`} />
            <Indicador titulo="Bonuses" valor={fmtSoles(suma('bono'))} detalle={`of ${fmtSoles(suma('potencial'))} possible`} />
            <Indicador titulo="Incidents" valor={suma('tardanzas') + suma('inasistencias') + suma('administrativas')} detalle={`${suma('pendientes')} pending review`} />
          </div>
          <Card>
            {visibles.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-slate-500">{texto ? 'No teacher matches that search.' : 'No activity in this period. Tick “Show teachers without activity” to see everyone.'}</p>
            ) : (
              <Tabla filas={visibles} pctMax={listo.datos.config.pct_max} onAbrir={setAbierto} />
            )}
          </Card>
        </>
      )}

      {fila && listo && <Ficha key={`${fila.id}-${periodo.desde}`} fila={fila} periodo={periodo} datos={listo.datos} puedeGuardar={!mes.cargando} servicio={servicio} onCambio={mes.recargar} onClose={() => setAbierto(null)} />}
      {ejemplos && listo && <Ejemplos datos={listo.datos} onClose={() => setEjemplos(false)} />}
      {reglas && listo && <Reglas datos={listo.datos} servicio={servicio} onCambio={mes.recargar} onClose={() => setReglas(false)} />}
    </>
  )
}
