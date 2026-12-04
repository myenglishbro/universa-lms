import { useState } from 'react'
import Modal from '../ui/Modal'
import { liquidar, tramoDe } from '../../lib/bonificaciones'
import { fmtSoles } from '../../lib/horasDocentes'

// Casos explicados. Los montos se calculan con las reglas vigentes (puntos, porcentajes y tope), así nunca quedan desactualizados.
// Supuesto común: S/ 14 por hora y 80 horas programadas.
const CASOS = [
  {
    titulo: 'Perfect month',
    historia: 'The teacher taught the 80 hours and had no incidents.',
    horas: 80,
    incidencias: [],
    pasos: ['Nothing to record: the hours come from Teacher hours.', 'Open the teacher and press “Save settlement”.'],
  },
  {
    titulo: 'Administrative faults',
    historia: '3 attendances not recorded, 2 recordings not uploaded, grades late once and course progress not updated once.',
    horas: 80,
    incidencias: [['sin_asistencia', 3], ['sin_grabacion', 2], ['notas_tarde', 1], ['sin_avance', 1]],
    pasos: ['Open the teacher → “Add incident”.', 'Choose the reason, date and classroom. Set “How many times” under More options.', 'Repeat for each type. Base pay does not change: only the bonus.'],
  },
  {
    titulo: 'Missed one class without notice',
    historia: 'A 60-minute class was not taught, so 79 hours were taught.',
    horas: 79,
    incidencias: [['inasistencia', 1, 60]],
    pasos: ['The missed class is already unpaid because it has no entry mark.', 'Add “Unjustified absence without notice” with 60 minutes. Those minutes are not subtracted again.'],
  },
  {
    titulo: 'Missed four classes',
    historia: 'Four 60-minute classes without notice: the bonus is lost completely.',
    horas: 76,
    incidencias: [['inasistencia', 4, 240]],
    pasos: ['Record one incident with “How many times” 4 and 240 minutes.'],
  },
  {
    titulo: 'Arrived 15 minutes late',
    historia: 'The class counts as taught, but 15 minutes were not worked.',
    horas: 80,
    incidencias: [['tarde_11_15', 1, 15, true]],
    pasos: ['Add the lateness reason, choose the classroom and type 15 minutes: they are subtracted from base pay.', 'If you typed that classroom’s hours by hand, they are not subtracted again.'],
  },
  {
    titulo: 'Justified, or UNIVERSA’s fault',
    historia: 'The platform failed and the recording could not be uploaded.',
    horas: 80,
    incidencias: [['sin_grabacion', 1, 0, false, 'universa']],
    pasos: ['Record it with status “UNIVERSA’s fault” (or “Justified”) and explain it in the observations.', 'It stays in the history but takes no points or money.'],
  },
]
const PRECIO = 14

function calcular(caso, datos) {
  const incidencias = caso.incidencias.map(([id, cantidad, minutos = 0, descontar = false, estado = 'aprobada']) => {
    const t = datos.tipos.find((x) => x.id === id)
    return { nombre: t.nombre, categoria: t.categoria, puntos_unidad: t.puntos, pct_unidad: t.pct, cantidad, minutos, descontar, estado, precio_hora: PRECIO, curso: '' }
  })
  const lineas = [{ nombre: 'Course', minutos_programados: 4800, minutos_dictados: caso.horas * 60, precio_hora: PRECIO, manual: false }]
  return { incidencias, t: liquidar(lineas, incidencias, datos.config) }
}

const Cifra = ({ titulo, valor, fuerte }) => (
  <div className={`rounded-xl px-3 py-2 ${fuerte ? 'bg-brand-600 text-white' : 'bg-slate-50'}`}>
    <p className={`text-xs ${fuerte ? 'text-brand-100' : 'text-slate-500'}`}>{titulo}</p>
    <p className={`font-semibold ${fuerte ? 'text-lg' : 'text-slate-900'}`}>{valor}</p>
  </div>
)

// Qué son los puntos, qué tope de bono deja cada tramo y cuánto vale cada incumplimiento (todo con las reglas vigentes).
function Puntos({ datos }) {
  const tramos = [...datos.config.tramos].sort((a, b) => a.desde - b.desde)
  const base = 1120
  return (
    <section className="space-y-3 rounded-2xl border border-brand-100 p-4">
      <h3 className="text-base font-semibold text-slate-900">Points: what they are for</h3>
      <p>
        Every approved incident does <strong>two separate things</strong>: it takes money from the bonus (a percentage of one hour) and it adds points. Points are not money: their total for the month sets the <strong>highest bonus the teacher can receive</strong>. The teacher gets whichever result is lower, so the
        two are never added together. Points go back to zero every period; past months stay in the history.
      </p>
      <table className="w-full">
        <thead className="text-left text-xs uppercase text-slate-500">
          <tr>
            <th className="py-1">Points in the month</th>
            <th className="px-2 text-right">Maximum bonus</th>
            <th className="px-2 text-right">On {fmtSoles(base)}</th>
            <th className="pl-3">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tramos.map((tramo, i) => {
            const { pct } = tramoDe(tramo.desde, datos.config)
            return (
              <tr key={tramo.desde}>
                <td className="py-1.5 font-medium">{tramos[i + 1] ? `${tramo.desde} to ${tramos[i + 1].desde - 1}` : `${tramo.desde} or more`}</td>
                <td className="px-2 text-right">{pct}%</td>
                <td className="px-2 text-right">{fmtSoles((base * pct) / 100)}</td>
                <td className="pl-3">{tramo.medida}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="rounded-xl bg-brand-50 px-3 py-2 text-brand-900">
        <strong>For example:</strong> 3 attendances not recorded cost only 3 × 10% of one hour (S/ 4.20), but they add 3 points, and 3 points lower the maximum bonus to {tramoDe(3, datos.config).pct}%.
      </p>
      <details>
        <summary className="cursor-pointer font-semibold text-brand-700">See points and penalty of every incident</summary>
        <table className="mt-2 w-full">
          <thead className="text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="py-1">Incident</th>
              <th className="px-2 text-right">Points</th>
              <th className="px-2 text-right">% of one hour</th>
              <th className="px-2 text-right">At S/ {PRECIO}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {datos.tipos.map((t) => (
              <tr key={t.id}>
                <td className="py-1.5">{t.nombre}</td>
                <td className="px-2 text-right">{t.puntos}</td>
                <td className="px-2 text-right">{Number(t.pct)}%</td>
                <td className="px-2 text-right">{fmtSoles(Math.round(PRECIO * t.pct) / 100)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}

export default function Ejemplos({ datos, onClose }) {
  const [n, setN] = useState(0)
  const caso = CASOS[n]
  const { incidencias, t } = calcular(caso, datos)
  const pctMax = Number(datos.config.pct_max)

  return (
    <Modal title="How it works" subtitulo="Examples with S/ 14 per hour and 80 scheduled hours, using your current rules. Nothing is saved." onClose={onClose} wide="xl">
      <div className="space-y-5 text-sm text-slate-700">
        <ol className="grid gap-2 sm:grid-cols-3">
          {[
            ['1. Base pay', 'Hours actually taught × rate, minus unworked time not yet discounted.'],
            ['2. Bonus', `Lower of A (${pctMax}% of base pay − penalties) and B (the limit allowed by the points). Never below zero.`],
            ['3. Total', 'Base pay + bonus. Administrative faults never reduce base pay.'],
          ].map(([titulo, texto]) => (
            <li key={titulo} className="rounded-xl border border-brand-100 px-3 py-2">
              <p className="font-semibold text-brand-700">{titulo}</p>
              <p className="text-xs text-slate-600">{texto}</p>
            </li>
          ))}
        </ol>

        <Puntos datos={datos} />

        <h3 className="text-base font-semibold text-slate-900">Cases</h3>
        <div className="flex flex-wrap gap-2">
          {CASOS.map((c, i) => (
            <button
              key={c.titulo}
              type="button"
              aria-pressed={i === n}
              onClick={() => setN(i)}
              className={`rounded-full border px-3 py-1.5 transition ${i === n ? 'border-brand-600 bg-brand-600 font-semibold text-white' : 'border-brand-200 text-brand-700 hover:bg-brand-50'}`}
            >
              {c.titulo}
            </button>
          ))}
        </div>

        <section className="space-y-3">
          <p className="text-base font-medium text-slate-900">{caso.historia}</p>

          {incidencias.length > 0 && (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-3">
              {incidencias.map((i) => (
                <li key={i.nombre} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>
                    {i.nombre} × {i.cantidad}
                  </span>
                  <span className="text-slate-500">
                    {i.estado !== 'aprobada' ? 'No points, no penalty' : `${i.cantidad * i.puntos_unidad} points · ${fmtSoles(i.cantidad * Math.round(PRECIO * i.pct_unidad) / 100)} penalty`}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <p className="rounded-xl bg-peach-50 px-3 py-2 text-peach-700">
            {t.puntos} points → maximum bonus {t.pct_tramo}%. {t.bono_b < t.bono_a ? 'The points limit (B) is lower than A, so B is paid.' : t.bono_a < t.bono_b ? 'The money penalties leave A lower than B, so A is paid.' : 'A and B give the same amount.'}
          </p>

          <div className="grid gap-2 sm:grid-cols-3">
            <Cifra titulo={`Base pay (${caso.horas} h taught${t.descuento_extra ? ` − ${fmtSoles(t.descuento_extra)}` : ''})`} valor={fmtSoles(t.base)} />
            <Cifra titulo="Points · action" valor={`${t.puntos} · ${t.medida}`} />
            <Cifra titulo="Incentive penalties" valor={fmtSoles(t.penalizaciones)} />
            <Cifra titulo={`A: ${fmtSoles(t.potencial)} − penalties`} valor={fmtSoles(t.bono_a)} />
            <Cifra titulo={`B: ${t.pct_tramo}% of base pay`} valor={fmtSoles(t.bono_b)} />
            <Cifra titulo="Bonus (the lower one)" valor={fmtSoles(t.bono)} />
          </div>
          <Cifra fuerte titulo="Total pay" valor={fmtSoles(t.total)} />

          <div>
            <p className="font-semibold text-slate-900">How to record it</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {caso.pasos.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </Modal>
  )
}
