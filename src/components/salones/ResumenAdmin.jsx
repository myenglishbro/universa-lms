import { useState } from 'react'
import Badge from '../ui/Badge'
import Icon from '../ui/Icon'
import { descripcionPlan, textoCiclos } from '../../lib/catalogo'
import { estructuraTexto } from '../../lib/frecuencias'
import { fechaFinSalon, formatFecha } from '../../lib/salones'

const TONO = {
  rose: 'bg-rose-50 text-rose-700 ring-rose-200',
  peach: 'bg-peach-50 text-peach-700 ring-peach-200',
  slate: 'bg-slate-50 text-slate-600 ring-slate-200',
}

// Franja «Por atender»: un aviso por línea, cada uno con acceso directo a la pestaña donde se resuelve.
export function PorAtender({ alertas, onIr, aviso = '' }) {
  const [copiado, setCopiado] = useState(false)
  const [abierto, setAbierto] = useState(false)
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(aviso)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2500)
    } catch {
      window.prompt('Copy the message:', aviso)
    }
  }
  if (alertas.length === 0)
    return (
      <div id="por-atender" className="mb-5 flex items-center gap-3 rounded-2xl border border-brand-100 bg-white px-4 py-2.5 text-sm text-slate-600 shadow-sm">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-100 text-brand-600">
          <Icon name="check" className="h-4 w-4" />
        </span>
        All good: this classroom has nothing pending.
      </div>
    )
  // Plegable: cerrada es una sola línea con el primer aviso; abierta muestra cada aviso con su acceso directo.
  return (
    <section id="por-atender" aria-label="To review" className="mb-5 rounded-2xl border border-peach-200 bg-peach-50/60">
      <div className="flex flex-wrap items-center gap-2 px-4 py-2.5">
        <button type="button" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} className="flex min-w-0 flex-1 basis-64 items-center gap-2 text-left text-base">
          <Icon name="alert" className="h-4 w-4 shrink-0 text-peach-700" />
          <span className="shrink-0 font-semibold text-slate-900">To review ({alertas.length})</span>
          {!abierto && (
            <span className="min-w-0 truncate text-peach-800">
              {alertas[0].texto}
              {alertas.length > 1 ? ` · +${alertas.length - 1} more` : ''}
            </span>
          )}
          <Icon name="back" className={`ml-auto h-4 w-4 shrink-0 text-peach-700 transition-transform ${abierto ? 'rotate-90' : '-rotate-90'}`} />
        </button>
        <button type="button" onClick={() => onIr(alertas[0].ir)} className="min-h-10 rounded-full bg-brand-600 px-5 py-1.5 text-sm font-semibold text-white transition hover:bg-brand-700">
          {alertas[0].ir === 'asistencia' ? 'Record now' : 'Review'}
        </button>
        {aviso && (
          <button
            type="button"
            onClick={copiar}
            className="inline-flex items-center min-h-10 gap-1.5 rounded-full bg-white px-4 py-1 text-sm font-medium text-peach-700 ring-1 ring-inset ring-peach-200 hover:bg-peach-50"
          >
            <Icon name={copiado ? 'check' : 'copy'} className="h-3.5 w-3.5" /> {copiado ? 'Message copied' : 'Copy notice for the teacher'}
          </button>
        )}
      </div>
      {abierto && (
        <ul className="space-y-1.5 px-4 pb-4">
          {alertas.map((a) => (
            <li key={a.texto}>
              <button
                type="button"
                onClick={() => onIr(a.ir)}
                className={`flex w-full flex-wrap items-center gap-x-3 rounded-xl px-3 py-2 text-left text-sm ring-1 ring-inset transition hover:brightness-95 ${TONO[a.tono]}`}
              >
                <span className="font-medium">{a.texto}</span>
                {a.ayuda && <span className="text-xs opacity-80">{a.ayuda}</span>}
                <Icon name="back" className="ml-auto h-4 w-4 rotate-180" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Dato({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-1 text-sm text-ink">{children}</dd>
    </div>
  )
}

// Datos académicos del salón, plegados al pie de la portada. Los opcionales vacíos no se muestran.
export default function DetallesCurso({ salon }) {
  return (
    <details className="mt-8 border-t border-brand-100 pt-4">
      <summary className="cursor-pointer text-sm font-semibold text-brand-700">Course details</summary>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Dato label="Academic level">{salon.nivel || <span className="text-peach-700">No level assigned</span>}</Dato>
        {salon.curso && <Dato label="Course">{salon.curso}</Dato>}
        {salon.plan && (
          <Dato label="Academic plan">
            {descripcionPlan({ ...salon.plan, tipoAlumno: ['nuevo', 'continuo'].includes(salon.plan.tipoAlumno) ? salon.plan.tipoAlumno : '' })}
            <span className="mt-1 flex flex-wrap gap-1.5">
              <Badge color="slate">{textoCiclos(salon.cicloDesde, salon.cicloHasta)}</Badge>
              <Badge color="slate">{salon.plan.sesionesSemana} classes per week</Badge>
            </span>
          </Dato>
        )}
        {salon.frecuencia && (
          <Dato label="Class frequency">
            {salon.frecuencia.nombre}
            <span className="block text-xs text-slate-500">
              {estructuraTexto(salon.frecuencia.minutos)} per week{salon.frecuencia.intensidad ? ` · ${salon.frecuencia.intensidad}` : ''}
            </span>
          </Dato>
        )}
        <Dato label="Start">{formatFecha(salon.fechaInicio)}</Dato>
        <Dato label="Estimated end">{formatFecha(fechaFinSalon(salon))}</Dato>
      </dl>
      {salon.observaciones && <p className="mt-4 whitespace-pre-line text-sm text-slate-700">{salon.observaciones}</p>}
    </details>
  )
}
