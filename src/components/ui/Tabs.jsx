import { useRef, useState } from 'react'
import Icon from './Icon'

// Pestañas accesibles (flechas ← → para moverse). `tabs`: [{ id, label, icon?, conteo?, alerta? }]; `mas` (mismo formato) va en el menú «More».
// El contenido lo pinta quien la usa.
export default function Tabs({ tabs, mas = [], activa, onCambiar, etiqueta = 'Secciones', grande = false }) {
  const refs = useRef({})
  const [abierto, setAbierto] = useState(false)
  const mover = (e, i) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const t = tabs[(i + d + tabs.length) % tabs.length]
    onCambiar(t.id)
    refs.current[t.id]?.focus()
  }
  const enMas = mas.find((t) => t.id === activa)
  const clase = (on) => `inline-flex shrink-0 items-center gap-1.5 ${grande ? 'rounded-2xl sm:flex-auto' : 'rounded-lg'} font-medium transition ${grande ? 'min-h-16 flex-col justify-center px-2 py-1.5 text-center text-sm leading-tight sm:min-h-14 sm:flex-row sm:gap-2 sm:px-4 sm:text-base xl:text-lg' : 'px-3 py-1.5 text-sm'} ${on ? 'bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-600/30' : 'text-slate-600 hover:bg-brand-50 hover:text-brand-700'}`
  return (
    <div className={`flex gap-1 vidrio relative z-20 ${grande ? 'flex-col rounded-3xl p-2 sm:flex-row sm:items-center' : 'items-center rounded-xl p-1'}`}>
      <div role="tablist" aria-label={etiqueta} className={grande ? 'grid min-w-0 grid-cols-3 gap-1 sm:flex sm:flex-1 sm:flex-wrap' : 'flex min-w-0 gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'}>
        {tabs.map((t, i) => {
          const on = t.id === activa
          return (
            <button
              key={t.id}
              ref={(el) => (refs.current[t.id] = el)}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={on}
              aria-controls={`panel-${t.id}`}
              tabIndex={on || (enMas && i === 0) ? 0 : -1}
              onClick={() => onCambiar(t.id)}
              onKeyDown={(e) => mover(e, i)}
              className={clase(on)}
            >
              {t.icon && <Icon name={t.icon} className={grande ? 'h-5 w-5' : 'h-4 w-4'} />}
              {t.label}
              {t.conteo != null && (
                <span className={`rounded-full px-1.5 text-xs tabular-nums ${t.alerta ? 'bg-peach-500 text-brand-900' : on ? 'bg-white/20' : 'bg-brand-50 text-slate-500'}`}>{t.conteo}</span>
              )}
            </button>
          )
        })}
      </div>
      {mas.length > 0 && (
        <div className={`relative ml-auto shrink-0 ${grande ? 'w-full sm:w-auto [&>button]:w-full [&>button]:min-h-12 [&>button]:flex-row' : ''}`} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setAbierto(false)}>
          <button type="button" aria-expanded={abierto} onClick={() => setAbierto(!abierto)} className={clase(!!enMas)}>
            {enMas ? enMas.label : 'More'}
            <Icon name="down" className="h-4 w-4" />
          </button>
          {abierto && (
            <div className="absolute right-0 top-full z-20 mt-2 w-48 rounded-2xl border border-brand-100 bg-white p-1 shadow-lg">
              {mas.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  id={`tab-${t.id}`}
                  aria-current={t.id === activa ? 'page' : undefined}
                  onClick={() => {
                    onCambiar(t.id)
                    setAbierto(false)
                  }}
                  className={`block w-full rounded-xl px-3 text-left ${grande ? 'py-3 text-base' : 'py-2 text-sm'} ${t.id === activa ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-600 hover:bg-slate-50'}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
