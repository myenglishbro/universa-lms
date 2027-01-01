import Icon from '../ui/Icon'

// «Needs attention»: cada pendiente es una tarjeta grande con su conteo que filtra la lista (otra vez para quitar el filtro).
// `acciones`: botón extra por clave de grupo, p. ej. { sin_docente: { texto, onClick } }. Sin pendientes, lo dice.
const TONO = {
  rose: { caja: 'bg-rose-100 text-rose-700', numero: 'text-rose-700', icono: 'teacher' },
  peach: { caja: 'bg-peach-100 text-peach-700', numero: 'text-peach-700', icono: 'alert' },
}
const ICONO = { grabacion: 'camera', por_finalizar: 'flag', asistencia: 'checksquare', sin_nivel: 'box' }

export default function FranjaAtencion({ grupos, activo, onElegir, acciones = {} }) {
  const conteo = grupos.filter((g) => g.n > 0)
  if (conteo.length === 0)
    return (
      <section aria-label="Needs attention" className="vidrio mb-4 flex items-center gap-2 rounded-3xl px-6 py-4 text-base font-semibold text-emerald-700">
        <Icon name="check" className="h-5 w-5" /> Everything is up to date
      </section>
    )
  return (
    <section aria-label="Needs attention" className="mb-4">
      <h2 className="mb-2 text-base font-bold text-ink">Needs attention</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
        {conteo.map((g) => {
          const t = TONO[g.tono]
          const on = activo === g.clave
          const accion = acciones[g.clave]
          return (
            <div key={g.clave} className={`vidrio flex flex-wrap items-center gap-3 rounded-3xl p-3 transition ${on ? '!border-brand-500 ring-2 ring-brand-500' : 'hover:-translate-y-0.5'}`}>
              <button type="button" aria-pressed={on} onClick={() => onElegir(on ? '' : g.clave)} title={g.ayuda} className="flex min-w-0 flex-1 basis-52 items-center gap-4 rounded-2xl p-2 text-left focus-visible:ring-2 focus-visible:ring-brand-500">
                <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${t.caja}`}>
                  <Icon name={ICONO[g.clave] ?? t.icono} className="h-6 w-6" />
                </span>
                <span className="min-w-0">
                  <span className={`block text-3xl font-extrabold leading-none tabular-nums ${t.numero}`}>{g.n}</span>
                  <span className="mt-1 block text-base font-semibold text-ink">{g.etiqueta}</span>
                  <span className="block text-sm text-slate-600">{g.ayuda}</span>
                </span>
              </button>
              {accion && (
                <button type="button" onClick={accion.onClick} className="min-h-12 w-full rounded-full bg-brand-600 px-5 text-base font-semibold text-white hover:bg-brand-700 sm:w-auto">
                  {accion.texto}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
