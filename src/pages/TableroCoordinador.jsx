import { useMemo, useState } from 'react'
import Badge from '../components/ui/Badge'
import Card from '../components/ui/Card'
import PageHeader from '../components/ui/PageHeader'
import { Anillo } from '../components/ui/Anillo'
import useCarga from '../hooks/useCarga'
import { CONTEXTO_DE, atencion, evaluarMes, fmtKpi, nombreMesKpi, veredicto } from '../lib/kpiCoordinador'
import * as servicioReal from '../services/kpiCoordinador'

const MESES = 12

const SEMAFORO = {
  verde: { punto: 'bg-emerald-500', texto: 'On track', chip: 'bg-emerald-50 text-emerald-800', borde: 'border-emerald-200' },
  ambar: { punto: 'bg-amber-400', texto: 'Slightly below', chip: 'bg-amber-50 text-amber-800', borde: 'border-amber-200' },
  rojo: { punto: 'bg-rose-500', texto: 'Needs work', chip: 'bg-rose-50 text-rose-800', borde: 'border-rose-200' },
  sin: { punto: 'bg-slate-300', texto: 'Not scored', chip: 'bg-slate-100 text-slate-500', borde: 'border-slate-200' },
}
const COLOR_NOTA = (n) => (n == null ? 'var(--color-brand-500)' : n >= 75 ? '#059669' : n >= 50 ? '#d97706' : '#e11d48')


// Diferencia frente a la base, con el signo leído en términos de «mejor/peor» (no de «más/menos»).
function diferencia(f) {
  if (f.valor == null || f.base == null) return null
  const d = f.valor - f.base
  if (Math.abs(d) < 0.05) return { texto: 'same as baseline', tono: 'text-slate-500' }
  const mejor = f.mejor === 'alto' ? d > 0 : d < 0
  const n = Math.round(Math.abs(d) * 10) / 10
  return { texto: `${d > 0 ? '▲' : '▼'} ${n}${f.unidad.trim() === '%' ? ' pts' : f.unidad} ${mejor ? 'better' : 'worse'} than baseline`, tono: mejor ? 'text-emerald-700' : 'text-rose-700' }
}

// Barra de 0 a 100 con la línea base marcada: se ve de un vistazo si el mes quedó por encima o por debajo.
function BarraBase({ valor, base, estado }) {
  if (valor == null) return null
  const color = { verde: 'bg-emerald-500', ambar: 'bg-amber-400', rojo: 'bg-rose-500', sin: 'bg-brand-600' }[estado]
  return (
    <div className="relative mt-2 h-2 rounded-full bg-slate-100" role="img" aria-label={`${Math.round(valor)} percent${base != null ? `, baseline ${Math.round(base)} percent` : ''}`}>
      <div className={`h-2 rounded-full ${color}`} style={{ width: `${Math.max(0, Math.min(100, valor))}%` }} />
      {base != null && <div className="absolute -top-1 h-4 w-0.5 rounded bg-slate-700" style={{ left: `${Math.max(0, Math.min(100, base))}%` }} title={`Baseline ${fmtKpi(base, '%')}`} />}
    </div>
  )
}

// Mini gráfica de la serie de meses; el último punto resaltado es el mes elegido. Los meses sin dato dejan un hueco.
function Tendencia({ serie, indice }) {
  const num = serie.filter((v) => v != null)
  if (num.length < 2) return <span className="text-xs text-slate-300">no trend yet</span>
  const min = Math.min(...num)
  const max = Math.max(...num)
  const x = (i) => (i / Math.max(serie.length - 1, 1)) * 96 + 2
  const y = (v) => (max === min ? 12 : 22 - ((v - min) / (max - min)) * 20)
  const pts = serie.map((v, i) => (v == null ? null : [x(i), y(v)]))
  const d = pts.map((p, i) => (p ? `${pts[i - 1] ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}` : '')).join(' ')
  const sel = pts[indice]
  return (
    <svg viewBox="0 0 100 24" className="h-6 w-24" role="img" aria-label="Trend over the last months">
      <path d={d} fill="none" stroke="#a78bfa" strokeWidth="1.5" strokeLinejoin="round" />
      {sel && <circle cx={sel[0]} cy={sel[1]} r="2.5" className="fill-brand-600" />}
    </svg>
  )
}

function Pasos({ f }) {
  return (
    <div className="space-y-3 text-sm">
      <p className="text-slate-600"><strong className="text-slate-800">Why it is the coordinator’s:</strong> {f.porque}</p>
      <div>
        <p className="font-semibold text-slate-800">What to do</p>
        <ol className="mt-1 list-decimal space-y-1 pl-5 text-slate-600">
          {f.pasos.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ol>
      </div>
      <p className="text-slate-600"><strong className="text-slate-800">Where in the platform:</strong> {f.donde}</p>
      <p className="text-xs text-slate-400">How it is calculated: {f.formula} Source: {f.fuente}.</p>
    </div>
  )
}

function TarjetaKpi({ f, indice, semaforos, contexto }) {
  const ctx = (CONTEXTO_DE[f.id] ?? []).map((id) => contexto.find((c) => c.id === id)).filter((c) => c && c.valor != null)
  const ui = SEMAFORO[semaforos ? f.estado : 'sin']
  const dif = diferencia(f)
  return (
    <Card className={`p-4 ${semaforos && f.estado !== 'sin' ? `border-2 ${ui.borde}` : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-sm font-semibold leading-snug text-slate-800">{f.nombre}</h4>
        {semaforos && (
          <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs ${ui.chip}`}>
            <span className={`h-2 w-2 rounded-full ${ui.punto}`} />
            {ui.texto}
          </span>
        )}
      </div>
      <div className="mt-2 flex items-end justify-between gap-3">
        <div>
          <p className="text-3xl font-bold leading-none text-slate-900">{fmtKpi(f.valor, f.unidad)}</p>
          <p className="mt-1 text-xs text-slate-500">baseline {fmtKpi(f.base, f.unidad)} · weight {f.peso}%</p>
        </div>
        <Tendencia serie={f.serie} indice={indice} />
      </div>
      {f.unidad.trim() === '%' && <BarraBase valor={f.valor} base={f.base} estado={semaforos ? f.estado : 'sin'} />}
      {dif && <p className={`mt-2 text-xs font-medium ${dif.tono}`}>{dif.texto}</p>}
      {f.pocos && (
        <p className="mt-2 rounded-lg bg-slate-50 px-2 py-1 text-xs text-slate-500">
          Only {f.casos} {f.muestra.texto} this month (at least {f.muestra.min} needed): shown, but not scored.
        </p>
      )}
      {ctx.length > 0 && (
        <p className="mt-2 text-xs text-slate-500" title="Context: not scored, it helps you read the number">
          {ctx.map((c) => `${c.nombre}: ${fmtKpi(c.valor, c.unidad)}`).join(' · ')}
        </p>
      )}
      <details className="mt-3 border-t border-slate-100 pt-2">
        <summary className="cursor-pointer text-xs font-medium text-brand-700">How to improve this</summary>
        <div className="mt-2">
          <Pasos f={f} />
        </div>
      </details>
    </Card>
  )
}

function Prioridad({ f, n, abierta, semaforos }) {
  const ui = SEMAFORO[f.estado]
  const dif = diferencia(f)
  return (
    <details open={abierta} className="group rounded-xl border border-slate-200 bg-white">
      <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{n}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900">{f.nombre}</span>
          <span className="block text-xs text-slate-500">
            {fmtKpi(f.valor, f.unidad)} now · baseline {fmtKpi(f.base, f.unidad)}
            {dif && <span className={`ml-2 font-medium ${dif.tono}`}>{dif.texto}</span>}
          </span>
        </span>
        {semaforos && <span className={`rounded-full px-2 py-0.5 text-xs ${ui.chip}`}>{ui.texto}</span>}
        <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700" title="Score points you could gain by getting this indicator back to its baseline">
          up to +{f.recuperable} pts
        </span>
      </summary>
      <div className="border-t border-slate-100 px-4 py-3">
        <Pasos f={f} />
      </div>
    </details>
  )
}

const VEREDICTO = {
  bien: { barra: 'border-l-emerald-500', chip: 'bg-emerald-50 text-emerald-800' },
  atencion: { barra: 'border-l-amber-400', chip: 'bg-amber-50 text-amber-800' },
  accion: { barra: 'border-l-rose-500', chip: 'bg-rose-50 text-rose-800' },
  sin: { barra: 'border-l-slate-300', chip: 'bg-slate-100 text-slate-600' },
}

// Vista para quien dirige: el veredicto del mes, las cifras clave y qué decirle al coordinador, sin tener que leer el detalle.
function Resumen({ r, notaAnterior, alertas, conteo }) {
  const v = veredicto(r.nota)
  const ui = VEREDICTO[v.nivel]
  const delta = r.nota != null && notaAnterior != null ? r.nota - notaAnterior : null
  const clave = ['cumplimiento', 'sin_cerrar', 'recuperacion', 'satisfaccion'].map((id) => r.filas.find((f) => f.id === id))
  const bien = r.filas.filter((f) => f.estado === 'verde')
  const nopuntuan = r.filas.filter((f) => f.pocos)
  const top = r.prioridades.slice(0, 3)
  return (
    <div className="space-y-5">
      <Card className={`border-l-8 p-5 ${ui.barra}`}>
        <div className="flex flex-wrap items-center gap-5">
          <div className="text-center">
            <Anillo valor={r.nota} size={112} grosor={11} color={COLOR_NOTA(r.nota)} etiqueta="Weighted score out of 100" fondo="#f1f5f9">
              {r.nota ?? '—'}
            </Anillo>
            <p className="mt-1 text-xs text-slate-500">score out of 100</p>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-bold text-slate-900">{v.titulo}</h2>
              {delta != null && delta !== 0 && (
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${delta > 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
                  {delta > 0 ? '▲' : '▼'} {Math.abs(delta)} pts vs last month
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-600">{v.texto}</p>
            <p className="mt-2 text-sm text-slate-700">
              <strong>{conteo.rojo}</strong> need work · <strong>{conteo.ambar}</strong> slightly below · <strong>{conteo.verde}</strong> on track
              {conteo.sin > 0 && <> · <strong>{conteo.sin}</strong> not scored</>}
            </p>
          </div>
        </div>
        <details className="mt-3 border-t border-slate-100 pt-2 text-sm text-slate-600">
          <summary className="cursor-pointer text-xs font-medium text-brand-700">What does this score mean?</summary>
          <p className="mt-2">
            Each indicator is compared with its <strong>usual level</strong> (the average of the earlier months). At or above it earns 100 points, a little below (within 10%) earns 50, and clearly below earns 0.
            The score is the average of those points, weighted by the importance of each indicator. So <strong>100</strong> means everything is at or above the usual level, <strong>50</strong> means a mix, and <strong>31</strong> means most indicators are well below it.
            It is relative to this area’s own history, not to an absolute standard. Covers {r.cubierto}% of the total weight (indicators without enough data are left out).
          </p>
        </details>
      </Card>

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {clave.map((f) => {
          const ui2 = SEMAFORO[f.estado]
          const dif = diferencia(f)
          return (
            <Card key={f.id} className="p-4">
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><span className={`h-2 w-2 rounded-full ${ui2.punto}`} />{f.nombre}</p>
              <p className="mt-1 text-3xl font-bold text-slate-900">{fmtKpi(f.valor, f.unidad)}</p>
              <p className="text-xs text-slate-500">usual {fmtKpi(f.base, f.unidad)}</p>
              {dif && <p className={`mt-1 text-xs font-medium ${dif.tono}`}>{dif.texto}</p>}
            </Card>
          )
        })}
      </section>

      <section aria-label="What to tell the coordinator" className="space-y-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">What to bring up with the coordinator</h3>
          <p className="text-sm text-slate-500">The three issues that weigh most on the score, with what to say, what to ask and when to expect an answer.</p>
        </div>
        {top.length === 0 ? (
          <Card className="p-4 text-sm text-slate-600">
            {r.cubierto > 0 ? 'Every scored indicator is at or above its usual level. Nothing urgent to raise this month.' : 'No earlier month to compare against yet, so priorities cannot be ranked.'}
          </Card>
        ) : (
          top.map((f, i) => (
            <Card key={f.id} className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
                <h4 className="text-sm font-semibold text-slate-900">{f.nombre}</h4>
                <span className={`rounded-full px-2 py-0.5 text-xs ${SEMAFORO[f.estado].chip}`}>{SEMAFORO[f.estado].texto}</span>
                <span className="ml-auto text-xs text-slate-500">{fmtKpi(f.valor, f.unidad)} now · usual {fmtKpi(f.base, f.unidad)} · up to +{f.recuperable} pts</span>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-3">
                <div className="rounded-xl bg-brand-50 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">Say</p>
                  <p className="mt-1 text-sm text-slate-800">“{f.decir}”</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Ask</p>
                  <p className="mt-1 text-sm text-slate-800">{f.preguntar}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Expect</p>
                  <p className="mt-1 text-sm text-slate-800">{f.plazo}</p>
                  <p className="mt-1 text-xs text-slate-500">Where it is handled: {f.donde}</p>
                </div>
              </div>
            </Card>
          ))
        )}
      </section>

      {alertas.length > 0 && (
        <Card className="p-4">
          <h3 className="text-base font-semibold text-slate-900">Open items right now</h3>
          <ul className="mt-2 space-y-1.5">
            {alertas.map((a) => (
              <li key={a.id} className="flex items-start gap-3 text-sm">
                <span className="mt-0.5 min-w-8 rounded-full bg-amber-100 px-2 py-0.5 text-center text-xs font-bold text-amber-800">{a.n}</span>
                <span className="text-slate-700"><strong className="font-medium">{a.texto}.</strong> <span className="text-slate-500">{a.accion}</span></span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        <Card className="p-4">
          <h3 className="text-sm font-semibold text-slate-900">Going well</h3>
          {bien.length === 0 ? (
            <p className="mt-1 text-sm text-slate-500">No indicator is clearly on track yet.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm text-slate-700">
              {bien.map((f) => (
                <li key={f.id} className="flex justify-between gap-2"><span>✓ {f.nombre}</span><span className="text-slate-500">{fmtKpi(f.valor, f.unidad)}</span></li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-4">
          <h3 className="text-sm font-semibold text-slate-900">Can this month’s numbers be trusted?</h3>
          <ul className="mt-2 space-y-1 text-sm text-slate-600">
            {nopuntuan.map((f) => (
              <li key={f.id}>• <strong className="font-medium text-slate-800">{f.nombre}</strong> has only {f.casos} {f.muestra.texto} (needs {f.muestra.min}): not scored.</li>
            ))}
            <li>• Not measured yet: feedback given to teachers and improvements delivered.</li>
            <li>• Task indicators cover the whole team’s Task Board, not one person.</li>
          </ul>
        </Card>
      </div>
    </div>
  )
}

export default function TableroCoordinador({ servicio = servicioReal }) {
  const { datos: meses, cargando, error, recargar } = useCarga(() => servicio.kpiCoordinador(null, MESES), [])
  const [sel, setSel] = useState(null)
  const [semaforos, setSemaforos] = useState(true) // se puede apagar en el mes de traspaso (solo medir, sin calificar)
  const [vista, setVista] = useState('resumen') // resumen = para quien dirige; detalle = todos los indicadores
  const indice = meses.length ? Math.min(sel ?? meses.length - 1, meses.length - 1) : 0
  const r = useMemo(() => (meses.length ? evaluarMes(meses, indice) : null), [meses, indice])
  const notaAnterior = useMemo(() => (indice > 0 ? evaluarMes(meses, indice - 1).nota : null), [meses, indice])
  const alertas = useMemo(() => (meses.length ? atencion(meses[indice], indice === meses.length - 1) : []), [meses, indice])
  const conteo = useMemo(() => {
    const c = { verde: 0, ambar: 0, rojo: 0, sin: 0 }
    for (const f of r?.filas ?? []) c[f.estado]++
    return c
  }, [r])
  const grupos = useMemo(() => {
    const g = []
    for (const f of r?.filas ?? []) {
      let x = g.find((y) => y.nombre === f.grupo)
      if (!x) g.push((x = { nombre: f.grupo, filas: [] }))
      x.filas.push(f)
    }
    return g
  }, [r])

  return (
    <div className="space-y-5">
      <PageHeader
        title="Coordinator scorecard"
        description="Monthly indicators of the academic area, what to improve and how. Aggregates only: no student or teacher names."
        action={
          <button type="button" onClick={() => window.print()} className="rounded-xl bg-white px-3 py-2 text-sm font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50 print:hidden">
            Print / save as PDF
          </button>
        }
      />
      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Could not load the indicators: {error} <button className="underline" onClick={recargar}>Retry</button>
        </p>
      )}
      {cargando && <p className="py-6 text-center text-sm text-slate-500">Calculating…</p>}
      {r && (
        <>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button type="button" disabled={indice === 0} onClick={() => setSel(indice - 1)} aria-label="Previous month" className="rounded-lg bg-white px-3 py-1.5 text-sm ring-1 ring-slate-200 hover:ring-brand-300 disabled:opacity-40">←</button>
            <select value={indice} onChange={(e) => setSel(Number(e.target.value))} aria-label="Month" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium">
              {meses.map((m, i) => (
                <option key={m.mes} value={i}>
                  {nombreMesKpi(m.mes)}
                </option>
              ))}
            </select>
            <button type="button" disabled={indice === meses.length - 1} onClick={() => setSel(indice + 1)} aria-label="Next month" className="rounded-lg bg-white px-3 py-1.5 text-sm ring-1 ring-slate-200 hover:ring-brand-300 disabled:opacity-40">→</button>
            <div className="ml-2 flex rounded-xl bg-slate-100 p-0.5" role="group" aria-label="View">
              {[['resumen', 'Summary'], ['detalle', 'Detail']].map(([id, t]) => (
                <button key={id} type="button" aria-pressed={vista === id} onClick={() => setVista(id)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${vista === id ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'}`}>
                  {t}
                </button>
              ))}
            </div>
            <label className="ml-auto inline-flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={semaforos} onChange={(e) => setSemaforos(e.target.checked)} />
              Show traffic lights and score
            </label>
          </div>

          {vista === 'resumen' && semaforos ? (
            <Resumen r={r} notaAnterior={notaAnterior} alertas={alertas} conteo={conteo} />
          ) : (
          <>
          {vista === 'resumen' && !semaforos && (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">The summary for management needs the traffic lights on. Turn them on above, or use the detail below to measure without grading.</p>
          )}
          <Card className="p-5">
            <div className="flex flex-wrap items-center gap-5">
              {semaforos ? (
                <Anillo valor={r.nota} size={104} grosor={10} color={COLOR_NOTA(r.nota)} etiqueta="Weighted score" fondo="#f1f5f9">
                  {r.nota ?? '—'}
                </Anillo>
              ) : (
                <div className="flex h-[104px] w-[104px] shrink-0 items-center justify-center rounded-full bg-slate-50 text-center text-xs font-medium text-slate-400 ring-1 ring-slate-200">Measuring<br />only</div>
              )}
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-semibold text-slate-900">{nombreMesKpi(meses[indice].mes)}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {semaforos
                    ? r.nota == null
                      ? 'The score needs at least one earlier month with data to compare against.'
                      : `Score ${r.nota} out of 100: the average of the indicators’ points (on track 100, slightly below 50, needs work 0), weighted by importance. Covers ${r.cubierto}% of the total weight.`
                    : 'Traffic lights are off during the handover month: the numbers are measured but not graded. Turn them on when the provisional goals start.'}
                </p>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  {[['verde', 'on track'], ['ambar', 'slightly below'], ['rojo', 'need work'], ['sin', 'not scored']].map(([k, t]) => (
                    <span key={k} className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">
                      <span className={`h-2 w-2 rounded-full ${SEMAFORO[k].punto}`} />
                      <strong className="text-slate-900">{semaforos || k === 'sin' ? conteo[k] : '–'}</strong>
                      <span className="text-slate-500">{t}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          <section aria-label="Where to improve" className="space-y-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Where to improve</h3>
              <p className="text-sm text-slate-500">Indicators below their baseline, ordered by how many score points you can recover. Open each one for the steps.</p>
            </div>
            {r.prioridades.length > 0 ? (
              <div className="space-y-2">
                {r.prioridades.map((f, i) => (
                  <Prioridad key={f.id} f={f} n={i + 1} abierta={i === 0} semaforos={semaforos} />
                ))}
              </div>
            ) : (
              <Card className="p-4 text-sm text-slate-600">
                {r.cubierto > 0
                  ? 'Every scored indicator is at or above its baseline this month. Keep the daily routines below.'
                  : 'There is no earlier month to compare against yet, so priorities cannot be ranked. Meanwhile, use “What to check now” and open “How to improve this” on any indicator.'}
              </Card>
            )}
          </section>

          <Card className="p-4">
            <h3 className="text-base font-semibold text-slate-900">What to check now</h3>
            {alertas.length === 0 ? (
              <p className="mt-1 text-sm text-emerald-700">Nothing pending in this month. Keep it that way.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {alertas.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 text-sm">
                    <span className="mt-0.5 min-w-8 rounded-full bg-amber-100 px-2 py-0.5 text-center text-xs font-bold text-amber-800">{a.n}</span>
                    <span className="text-slate-700">
                      <strong className="font-medium">{a.texto}.</strong> <span className="text-slate-500">{a.accion}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-slate-400">Counts only, no names. Tasks past due and old draft grades are today’s picture, so they appear only for the current month.</p>
          </Card>

          {grupos.map((g) => (
            <section key={g.nombre} aria-label={g.nombre} className="space-y-2">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{g.nombre}</h3>
              <div className="grid gap-3 md:grid-cols-2">
                {g.filas.map((f) => (
                  <TarjetaKpi key={f.id} f={f} indice={indice} semaforos={semaforos} contexto={r.contexto} />
                ))}
              </div>
            </section>
          ))}

          <Card className="p-4">
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-slate-800">More data to read the numbers <Badge>not scored</Badge></summary>
              <p className="mt-2 text-xs text-slate-500">
                These figures do not change the score because they depend on more than the coordinator. They are here to explain an unusual month. For example, if satisfaction drops while only a few students answered, the drop may not mean much; if many classes were taught by substitutes, a lower rating is not only about the coordinator.
              </p>
              <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
                {r.contexto.map((c) => (
                  <div key={c.id} className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-1">
                    <dt className="text-xs text-slate-500">{c.nombre}</dt>
                    <dd className="text-sm font-semibold text-slate-800">{fmtKpi(c.valor, c.unidad)}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </Card>
          <p className="text-xs text-slate-400">
            Not measured yet (no data in the platform): feedback given to teachers and improvements delivered. Task Board indicators cover the whole team, not one person. Baseline = average of the earlier months shown; the first months come from the history already in the platform.
          </p>
          </>
          )}
        </>
      )}
    </div>
  )
}
