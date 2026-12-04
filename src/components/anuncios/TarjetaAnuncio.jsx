import Icon from '../ui/Icon'

const fecha = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Lima' })

// Contenido de un anuncio, igual para el docente y en la vista previa de administración.
export default function TarjetaAnuncio({ anuncio }) {
  const { titulo, mensaje, imagen_url, enlace_url, importante, creado_en } = anuncio
  return (
    <div className="space-y-3">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          {importante && <span className="rounded-full bg-peach-500 px-2.5 py-0.5 text-xs font-semibold text-brand-900">Important</span>}
          {creado_en && <span className="text-xs text-slate-500">{fecha(creado_en)}</span>}
        </div>
        <h3 className="mt-1 break-words text-lg font-semibold text-slate-900">{titulo}</h3>
      </div>
      {mensaje && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">{mensaje}</p>}
      {imagen_url && (
        <a href={imagen_url} target="_blank" rel="noreferrer" title="Open full size">
          <img src={imagen_url} alt={titulo} className="mx-auto max-h-[60vh] w-auto max-w-full rounded-2xl ring-1 ring-slate-200" />
        </a>
      )}
      {enlace_url && (
        <a href={enlace_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:underline">
          <Icon name="external" className="h-4 w-4" /> Open link
        </a>
      )}
    </div>
  )
}
