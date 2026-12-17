import { useCallback } from 'react'
import Badge from '../ui/Badge'
import Card from '../ui/Card'
import Icon from '../ui/Icon'
import useCarga from '../../hooks/useCarga'
import { ELEMENTOS, aCien, nota2 } from '../../lib/formativeBanco'
import * as servicioReal from '../../services/ejercicios'

// «Mi Formative»: el estudiante ve en vivo sus 5 elementos por unidad (siempre sobre 100), su avance y la nota de la unidad cuando ya se completó.
// Lo pendiente se muestra como pendiente, nunca como cero.
const entero = (n) => String(Math.round(n * 10) / 10)
const colorNota = (n) => (n >= 70 ? 'bg-emerald-500' : n >= 40 ? 'bg-peach-500' : 'bg-rose-400')

const ICONOS = { listening: 'headphones', writing: 'pen', reading: 'book', speaking: 'mic', spark: 'sparkle' }

function Unidad({ u }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 lg:flex-row lg:items-center">
      <div className="flex items-center justify-between gap-2 lg:w-44 lg:shrink-0 lg:flex-col lg:items-start lg:justify-center">
        <h4 className="text-sm font-semibold text-slate-900">{u.unidad}</h4>
        {u.oficial != null ? (
          <Badge color="brand">Unit grade {nota2(u.oficial)}</Badge>
        ) : u.provisional != null ? (
          <Badge color="peach">
            Progress {nota2(u.provisional)} · {u.completos}/5
          </Badge>
        ) : (
          <Badge color="slate">No grades yet</Badge>
        )}
      </div>
      <ul className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-5">
        {ELEMENTOS.map((h) => {
          const n = aCien(u.elementos?.[h.id]?.valor)
          return (
            <li key={h.id} className={`rounded-lg px-2.5 py-1.5 ${n == null ? 'bg-slate-50 text-slate-400' : 'bg-brand-50 text-slate-900'}`}>
              <span className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Icon name={ICONOS[h.id] ?? 'doc'} className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{h.label}</span>
              </span>
              <span className="block text-base font-bold leading-tight">{n == null ? '—' : entero(n)}</span>
              <span className="block h-1 overflow-hidden rounded-full bg-slate-200">
                {n != null && <span className={`block h-full rounded-full ${colorNota(n)}`} style={{ width: `${Math.max(0, Math.min(100, n))}%` }} />}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const conNotas = (m) => m.unidades.some((u) => u.oficial != null || u.provisional != null)

export default function MiFormative({ salonId, servicio = servicioReal }) {
  const cargar = useCallback(() => servicio.miFormative(salonId), [servicio, salonId])
  const { datos, error } = useCarga(cargar, null)
  // Sin módulos con Formative (o si no carga) no se muestra nada: no estorba a la lista de ejercicios.
  if (error || !datos || datos.length === 0) return null
  // Solo se abren los módulos con notas (o el primero si aún no hay ninguna): los vacíos no alargan la pantalla.
  const hayNotas = datos.some(conNotas)
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
          <Icon name="chart" className="h-4 w-4" />
        </span>
        My Formative grades
      </h2>
      <p className="mb-3 mt-1 text-xs text-slate-500">Scores are over 100. When the 5 elements of a unit are complete, the grade is published in “My grades”.</p>
      <div className="space-y-2">
        {datos.map((m, i) => (
          <details key={m.evaluacion_id} open={hayNotas ? conNotas(m) : i === 0} className="group rounded-xl border border-brand-100">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-sm font-semibold text-brand-700">
              {m.modulo}
              <span className="flex items-center gap-2 text-xs font-normal text-slate-400">
                {m.unidades.length} units <Icon name="down" className="h-4 w-4 transition group-open:rotate-180" />
              </span>
            </summary>
            <div className="space-y-2 px-2 pb-2">
              {m.unidades.map((u) => (
                <Unidad key={u.unidad} u={u} />
              ))}
            </div>
          </details>
        ))}
      </div>
    </Card>
  )
}
