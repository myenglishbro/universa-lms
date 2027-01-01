// Tarjeta del libro de clase: portada dibujada (no hay imágenes de los libros), título y unidades del módulo actual.
export default function Libro({ libro, className = '', grande = false }) {
  if (!libro) return null
  return (
    <div className={`flex items-center gap-4 ${className}`}>
      <span aria-hidden="true" className={`relative ${grande ? 'h-28 w-20' : 'h-16 w-12'} shrink-0 -rotate-3 overflow-hidden rounded-r-lg rounded-l-sm bg-gradient-to-br from-brand-500 via-brand-600 to-brand-900 shadow-lg shadow-brand-700/40`}>
        <span className="absolute inset-y-0 left-1.5 w-px bg-white/40" />
        <span className="absolute -right-3 -top-3 h-9 w-9 rounded-full bg-peach-500/90" />
        <span className="absolute bottom-3 left-3 right-1.5 h-0.5 rounded bg-white/80" />
        <span className="absolute bottom-1.5 left-3 right-4 h-0.5 rounded bg-white/50" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-600">Coursebook</p>
        <p className={`font-extrabold text-ink ${grande ? 'text-xl leading-7' : 'text-base leading-6'}`}>{libro.titulo}</p>
        <p className={`text-slate-600 ${grande ? 'mt-1 text-sm' : 'text-xs'}`}>{[libro.unidades, libro.nivel].filter(Boolean).join(' · ')}</p>
      </div>
    </div>
  )
}
