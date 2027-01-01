import Icon from '../ui/Icon'

// Cabecera de un salón: blanca, con el nombre y lo esencial; `children` son las acciones. El color se reserva para lo que se puede pulsar.
export function Cabecera({ chips, titulo, subtitulo, children }) {
  return (
    <header className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 vidrio rounded-2xl px-5 py-4 sm:px-6">
      <div className="min-w-0 flex-1 basis-72">
        {chips && <div className="mb-1 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-400">{chips}</div>}
        <h1 className="text-xl font-bold leading-tight tracking-tight text-ink sm:text-2xl">{titulo}</h1>
        {subtitulo && <div className="mt-1 text-sm text-slate-500">{subtitulo}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  )
}
export const Chip = ({ children }) => <span>{children}</span>

const TONOS = { brand: 'bg-brand-100 text-brand-600', peach: 'bg-peach-100 text-peach-700', verde: 'bg-emerald-100 text-emerald-700' }

// Indicador: un dato grande, su contexto debajo y, si se puede medir, una barra. Con `onClick` es un acceso directo.
export function Indicador({ icono, titulo, valor, detalle, pct, tono = 'brand', onClick, grande = false }) {
  const Raiz = onClick ? 'button' : 'div'
  return (
    <Raiz type={onClick ? 'button' : undefined} onClick={onClick} className={`flex flex-col vidrio ${grande ? 'rounded-3xl p-5' : 'rounded-2xl p-4'} text-left shadow-sm ${onClick ? 'transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md' : ''}`}>
      <span className={`flex items-center ${grande ? 'gap-3 text-base font-semibold text-slate-600' : 'gap-2 text-xs font-medium text-slate-500'}`}>
        <span className={`flex ${grande ? 'h-11 w-11' : 'h-8 w-8'} shrink-0 items-center justify-center rounded-xl ${TONOS[tono]}`}>
          <Icon name={icono} className="h-4 w-4" />
        </span>
        {titulo}
      </span>
      <span className={`block leading-tight tracking-tight text-ink ${grande ? 'mt-4 text-3xl font-extrabold' : 'mt-3 text-2xl font-bold'}`}>{valor}</span>
      {detalle && <span className={`mt-1 block ${grande ? 'text-sm text-slate-600' : 'text-xs text-slate-500'}`}>{detalle}</span>}
      {pct != null && (
        <span role="progressbar" aria-label={titulo} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className="mt-auto block pt-3">
          <span className="block h-1.5 overflow-hidden rounded-full bg-brand-50">
            <span className="block h-full rounded-full bg-gradient-to-r from-brand-600 to-brand-500 transition-all duration-700" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
          </span>
        </span>
      )}
    </Raiz>
  )
}
