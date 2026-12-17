import { useMemo, useRef, useState } from 'react'
import Icon from '../ui/Icon'
import EditorClase from './EditorClase'
import OrganizarClases from './OrganizarClases'

// Temario del Course Advance en pantalla: resumen, salto por mes, filtro de evaluaciones y una tarjeta por clase.
const TIPOS = {
  intro: { etiqueta: 'Introduction', borde: 'border-l-brand-300', chip: 'bg-brand-50 text-brand-700' },
  unit: { etiqueta: '', borde: 'border-l-brand-100', chip: '' },
  project: { etiqueta: 'Project & tests', borde: 'border-l-brand-600', chip: 'bg-brand-600 text-white', evaluacion: true },
  eval: { etiqueta: 'Evaluation', borde: 'border-l-brand-600', chip: 'bg-brand-600 text-white', evaluacion: true },
  rc: { etiqueta: 'Module review', borde: 'border-l-peach-500', chip: 'bg-peach-100 text-peach-700', evaluacion: true },
  final: { etiqueta: 'Final module', borde: 'border-l-peach-700', chip: 'bg-peach-700 text-white', evaluacion: true },
}

// La lista plana del generador (mes, sección, clase, nota) → meses → bloques de sección con sus clases.
function agrupar(filas, soloEvaluaciones) {
  const meses = []
  let mes = null
  let bloque = null
  for (const f of filas) {
    if (f.tipo === 'mes') {
      meses.push((mes = { titulo: f.text, bloques: [] }))
      bloque = null
    } else if (f.tipo === 'seccion') {
      mes?.bloques.push((bloque = { titulo: f.title, sub: f.sub, items: [] }))
    } else if (!soloEvaluaciones || (f.tipo === 'clase' && TIPOS[f.kind]?.evaluacion)) {
      if (!bloque) mes?.bloques.push((bloque = { titulo: '', sub: '', items: [] }))
      bloque.items.push(f)
    }
  }
  return meses.map((m) => ({ ...m, bloques: m.bloques.filter((b) => b.items.length) })).filter((m) => m.bloques.length)
}

function Clase({ f, onEditar }) {
  const tipo = TIPOS[f.kind] ?? TIPOS.unit
  return (
    <article className={`flex flex-col rounded-2xl border border-l-4 border-slate-200 bg-white p-4 shadow-sm ${tipo.borde}`}>
      <header className="mb-3 flex items-center gap-2">
        <span className="flex h-10 min-w-10 items-center justify-center rounded-xl bg-brand-50 px-2 text-sm font-bold text-brand-700">{f.numero}</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">
            Class {f.numero}
            {f.editado && <span className="ml-2 rounded-full bg-peach-100 px-2 py-0.5 text-[10px] font-semibold text-peach-700">Updated</span>}
          </p>
          <p className="text-xs text-slate-400">Week {f.semana}</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          <Icon name="clock" className="h-3.5 w-3.5" /> {f.min}
        </span>
        {onEditar && (
          <button type="button" onClick={() => onEditar(f.numero)} className="rounded-full border border-brand-200 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50">
            Edit
          </button>
        )}
      </header>
      {tipo.etiqueta && <span className={`mb-2 self-start rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tipo.chip}`}>{tipo.etiqueta}</span>}
      <ul className="space-y-1.5">
        {f.lines.map((l, i) => (
          <li key={i} className="flex items-start justify-between gap-3 text-sm leading-snug">
            <span className={l.t.startsWith('(') ? 'text-xs italic text-slate-500' : l.fw >= 700 ? 'font-semibold text-slate-900' : 'text-slate-700'}>{l.t}</span>
            {l.m && <span className="shrink-0 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-medium text-brand-700">{l.m}</span>}
          </li>
        ))}
      </ul>
      {f.minSub && <p className="mt-auto pt-3 text-[11px] text-slate-400">{f.minSub}</p>}
    </article>
  )
}

export default function VistaCourseAdvance({ ca, salonId, puedeEditar = false }) {
  const [editando, setEditando] = useState(null) // número de clase
  const [organizando, setOrganizando] = useState(false)
  const [soloEvaluaciones, setSoloEvaluaciones] = useState(false)
  const meses = useMemo(() => agrupar(ca.filas, soloEvaluaciones), [ca, soloEvaluaciones])
  const anclas = useRef([])
  const datos = [
    ['Hours', ca.horas],
    ['Weeks', ca.semanas],
    ['Classes', ca.clases.length],
  ]

  return (
    <div>
      <div className="mb-4 grid grid-cols-3 gap-3 rounded-2xl bg-gradient-to-br from-brand-600 to-brand-900 p-4 text-white sm:p-5">
        {datos.map(([nombre, valor]) => (
          <div key={nombre} className="text-center">
            <p className="text-2xl font-bold sm:text-3xl">{valor}</p>
            <p className="text-xs uppercase tracking-wide text-white/75">{nombre}</p>
          </div>
        ))}
      </div>

      <div className="sticky -top-5 z-10 -mx-1 flex flex-wrap items-center justify-between gap-2 bg-white/95 px-1 py-2 backdrop-blur sm:-top-6">
        <nav className="flex gap-1 overflow-x-auto" aria-label="Jump to month">
          {meses.map((m, i) => (
            <button key={m.titulo} type="button" onClick={() => anclas.current[i]?.scrollIntoView({ behavior: 'smooth' })} className="whitespace-nowrap rounded-full border border-brand-200 px-3 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50">
              {m.titulo}
            </button>
          ))}
        </nav>
        {puedeEditar && (
          <button type="button" onClick={() => setOrganizando(true)} className="inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-900">
            <Icon name="switch" className="h-3.5 w-3.5" /> Organize classes
          </button>
        )}
        <div className="flex rounded-full bg-slate-100 p-0.5 text-xs font-medium">
          {[
            [false, 'All classes'],
            [true, 'Evaluations'],
          ].map(([valor, texto]) => (
            <button key={texto} type="button" aria-pressed={soloEvaluaciones === valor} onClick={() => setSoloEvaluaciones(valor)} className={`rounded-full px-3 py-1 ${soloEvaluaciones === valor ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'}`}>
              {texto}
            </button>
          ))}
        </div>
      </div>

      {meses.map((m, i) => (
        <section key={m.titulo} ref={(el) => (anclas.current[i] = el)} className="scroll-mt-14 pt-5">
          <h3 className="mb-3 flex items-center gap-3 text-xs font-bold tracking-[0.2em] text-brand-700">
            {m.titulo} <span className="h-px flex-1 bg-brand-100" />
          </h3>
          {m.bloques.map((b, j) => (
            <div key={j} className="mb-5">
              {b.titulo && (
                <div className="mb-2">
                  <p className="text-lg font-bold text-slate-900">{b.titulo}</p>
                  <p className="text-[11px] tracking-wide text-slate-500">{b.sub}</p>
                </div>
              )}
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {b.items.map((f, k) =>
                  f.tipo === 'nota' ? (
                    <div key={k} className="col-span-full rounded-2xl border border-dashed border-peach-500 bg-peach-50 px-4 py-3">
                      <p className="text-sm font-semibold text-slate-900">{f.text}</p>
                      {f.sub && <p className="text-xs text-slate-600">{f.sub}</p>}
                    </div>
                  ) : (
                    <Clase key={f.numero} f={f} onEditar={puedeEditar ? setEditando : null} />
                  ),
                )}
              </div>
            </div>
          ))}
        </section>
      ))}
      {organizando && <OrganizarClases ca={ca} salonId={salonId} onClose={() => setOrganizando(false)} />}
      {editando && <EditorClase salonId={salonId} numero={editando} clase={ca.clases[editando - 1]} onClose={() => setEditando(null)} />}
    </div>
  )
}
