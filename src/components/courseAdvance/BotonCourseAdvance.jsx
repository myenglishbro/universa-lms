import { useState } from 'react'
import Icon from '../ui/Icon'
import Modal from '../ui/Modal'
import useCourseAdvance from '../../hooks/useCourseAdvance'

const fondo = { project: 'bg-brand-50', eval: 'bg-brand-50', rc: 'bg-peach-50', final: 'bg-peach-50' }

// Botón «Course Advance» del aula: abre el documento completo, clase por clase. Sin Course Advance para el aula, no se muestra.
export default function BotonCourseAdvance({ salonId, className = '' }) {
  const ca = useCourseAdvance(salonId)
  const [abierto, setAbierto] = useState(false)
  if (!ca) return null
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={className || 'inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2 text-sm font-medium text-brand-700 shadow-sm transition hover:bg-brand-50'}
      >
        <Icon name="book" className="h-4 w-4" /> Course Advance
      </button>
      {abierto && (
        <Modal wide="xl" title={ca.titulo} subtitulo={`${ca.modalidad} · ${ca.horas} hours · ${ca.semanas} weeks · ${ca.clases.length} classes`} onClose={() => setAbierto(false)}>
          <div className="space-y-0.5">
            {ca.filas.map((f, i) =>
              f.tipo === 'mes' ? (
                <p key={i} className="pt-5 text-xs font-medium tracking-widest text-brand-700">{f.text}</p>
              ) : f.tipo === 'seccion' ? (
                <div key={i} className="border-b border-slate-200 pb-1 pt-3">
                  <p className="text-base font-bold text-brand-700">{f.title}</p>
                  <p className="text-[11px] tracking-wide text-slate-500">{f.sub}</p>
                </div>
              ) : f.tipo === 'nota' ? (
                <div key={i} className="border-b border-slate-200 py-2">
                  <p className="text-sm font-semibold text-brand-700">{f.text}</p>
                  {f.sub && <p className="text-xs text-slate-600">{f.sub}</p>}
                </div>
              ) : (
                <div key={i} className={`grid grid-cols-[2.5rem_2.5rem_minmax(0,1fr)_5rem] gap-x-2 border-b border-slate-100 px-1 py-2 text-sm ${fondo[f.kind] ?? ''}`}>
                  <span className="text-xs text-slate-400">Wk {f.semana}</span>
                  <span className="font-mono text-xs font-medium">#{f.numero}</span>
                  <div className="space-y-0.5">
                    {f.lines.map((l, j) => (
                      <div key={j} className="flex justify-between gap-3">
                        <span className={l.fw >= 700 ? 'font-semibold' : ''}>{l.t}</span>
                        {l.m && <span className="whitespace-nowrap font-mono text-xs text-brand-700">{l.m}</span>}
                      </div>
                    ))}
                  </div>
                  <span className="text-right font-mono text-xs text-slate-600">
                    {f.min}
                    {f.minSub && <span className="block text-[10px] text-slate-400">{f.minSub}</span>}
                  </span>
                </div>
              ),
            )}
          </div>
        </Modal>
      )}
    </>
  )
}
