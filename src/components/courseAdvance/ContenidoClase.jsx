// Qué se hace en una clase, tal cual el Course Advance y sin omitir nada: unidad (o sección), cada actividad en su línea
// con sus minutos, las indicaciones para el docente y los avisos de la clase.
const TIPOS = {
  intro: { caja: 'border-brand-200 bg-brand-50/40', chip: 'bg-brand-100 text-brand-700', punto: 'bg-brand-300' },
  unit: { caja: 'border-slate-200 bg-white', chip: 'bg-brand-100 text-brand-700', punto: 'bg-brand-300' },
  project: { caja: 'border-brand-200 bg-brand-50/60', chip: 'bg-brand-600 text-white', punto: 'bg-brand-600' },
  eval: { caja: 'border-brand-200 bg-brand-50/60', chip: 'bg-brand-600 text-white', punto: 'bg-brand-600' },
  rc: { caja: 'border-peach-100 bg-peach-50', chip: 'bg-peach-100 text-peach-700', punto: 'bg-peach-500' },
  final: { caja: 'border-peach-100 bg-peach-50', chip: 'bg-peach-700 text-white', punto: 'bg-peach-700' },
}

// `plano`: sin caja propia, para ir dentro de una tarjeta.
export default function ContenidoClase({ item, className = '', plano = false }) {
  if (!item) return null
  const { clase } = item
  const tipo = TIPOS[clase.kind] ?? TIPOS.unit
  return (
    <div className={`${plano ? '' : `max-w-2xl rounded-xl border px-3 py-2.5 ${tipo.caja}`} ${className}`}>
      {(clase.titulo || clase.section?.sub || clase.editado) && (
        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
          {clase.titulo && <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${tipo.chip}`}>{clase.titulo}</span>}
          {clase.section?.sub && <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{clase.section.sub}</span>}
          {clase.editado && <span className="rounded-full bg-peach-100 px-2 py-0.5 text-[10px] font-semibold text-peach-700">Updated</span>}
        </div>
      )}
      <ul className="space-y-1.5">
        {clase.lines.map((l, i) =>
          l.t.startsWith('(') ? (
            <li key={i} className="pl-4 text-xs italic leading-snug text-slate-500">
              {l.t}
            </li>
          ) : (
            <li key={i} className="flex items-start gap-2 text-[13px] leading-snug">
              <span aria-hidden className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${tipo.punto}`} />
              <span className={`min-w-0 flex-1 ${l.fw >= 700 ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{l.t}</span>
              {l.m && <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-brand-700 ring-1 ring-brand-100">{l.m}</span>}
            </li>
          ),
        )}
      </ul>
      {clase.note && (
        <div className="mt-2 rounded-lg border border-dashed border-peach-500 bg-peach-50 px-2.5 py-1.5">
          <p className="text-xs font-semibold text-slate-800">{clase.note}</p>
          {clase.noteSub && <p className="text-[11px] text-slate-500">{clase.noteSub}</p>}
        </div>
      )}
    </div>
  )
}
