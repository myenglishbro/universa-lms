// Qué se hace en una clase, tal cual el Course Advance: unidad (o sección), actividades con su parte y minutos, y notas.
export default function ContenidoClase({ item, className = '' }) {
  if (!item) return null
  const { clase } = item
  return (
    <div className={`space-y-0.5 text-xs text-slate-600 ${className}`}>
      {clase.titulo && <p className="font-semibold text-brand-700">{clase.titulo}</p>}
      {clase.lines.map((l, i) => (
        <p key={i} className="flex justify-between gap-3">
          <span className={l.fw >= 700 ? 'font-semibold text-slate-800' : ''}>{l.t}</span>
          {l.m && <span className="whitespace-nowrap font-mono text-slate-400">{l.m}</span>}
        </p>
      ))}
    </div>
  )
}
