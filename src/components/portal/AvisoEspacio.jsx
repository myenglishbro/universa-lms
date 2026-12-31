import useCarga from '../../hooks/useCarga'
import { gb } from '../../lib/peso'
import { videosSubidos } from '../../services/grabaciones'
import TextoPocoEspacio from './TextoPocoEspacio'

// Aviso del panel para la administración. Si la función no está publicada o configurada, no muestra nada.
export default function AvisoEspacio({ onVer }) {
  const { datos } = useCarga(videosSubidos, null)
  if (!datos?.espacio?.poco) return null
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <p>
        <TextoPocoEspacio libre={gb(datos.espacio.libre)} total={gb(datos.espacio.total)} />
      </p>
      <button type="button" onClick={onVer} className="font-semibold underline underline-offset-4">
        See recordings
      </button>
    </div>
  )
}
