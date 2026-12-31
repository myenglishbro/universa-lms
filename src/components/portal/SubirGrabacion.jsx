import { useEffect, useRef, useState } from 'react'
import Button from '../ui/Button'
import Icon from '../ui/Icon'
import { peso } from '../../lib/peso'

// «Upload recording» dentro de la lección: el video va directo a Google Drive y al terminar se completa el enlace.
export default function SubirGrabacion({ falta, subir, onListo, onOcupado, texto = 'Upload recording', automatico = false }) {
  const [estado, setEstado] = useState(null) // { nombre, peso, avance, reintentando } mientras sube
  const [error, setError] = useState('')
  const [hecho, setHecho] = useState('')
  const control = useRef(null)

  useEffect(() => () => control.current?.abort(), [])
  useEffect(() => {
    if (!estado) return
    const avisar = (e) => e.preventDefault()
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [estado])

  const elegir = async (e) => {
    const archivo = e.target.files[0]
    e.target.value = ''
    if (!archivo) return
    setError('')
    setHecho('')
    if (archivo.type !== 'video/mp4') return setError('Choose an MP4 video')
    const propio = new AbortController()
    control.current = propio
    setEstado({ nombre: archivo.name, peso: archivo.size, avance: 0 })
    onOcupado(true)
    try {
      const url = await subir({
        archivo,
        signal: propio.signal,
        onProgreso: (avance) => setEstado((s) => s && { ...s, avance, reintentando: false }),
        onEstado: (x) => setEstado((s) => s && { ...s, reintentando: x === 'retrying' }),
      })
      setHecho(archivo.name)
      onListo(url)
    } catch (er) {
      if (!propio.signal.aborted) setError(er.message)
    } finally {
      setEstado(null)
      onOcupado(false)
    }
  }

  const porciento = Math.floor((estado?.avance ?? 0) * 100)
  return (
    <div className="rounded-2xl border border-brand-100 bg-brand-50/60 p-4">
      {estado ? (
        <>
          <p className="truncate text-sm font-semibold text-slate-900">{estado.nombre}</p>
          <p role="status" className="text-xs text-slate-500">
            {estado.reintentando ? 'Connection lost. It will continue on its own…' : porciento >= 100 ? 'Finishing…' : `Uploading ${porciento}% of ${peso(estado.peso)}. Keep this window open.`}
          </p>
          <div role="progressbar" aria-valuenow={porciento} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-2 overflow-hidden rounded-full bg-brand-100">
            <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${porciento}%` }} />
          </div>
          <Button type="button" variant="ghost" className="mt-2" onClick={() => control.current?.abort()}>
            Cancel upload
          </Button>
        </>
      ) : (
        <>
          <label className={`inline-flex min-h-10 items-center gap-2 rounded-full px-5 text-sm font-semibold focus-within:ring-2 focus-within:ring-brand-500 focus-within:ring-offset-2 ${falta ? 'cursor-not-allowed bg-slate-200 text-slate-500' : 'cursor-pointer bg-brand-600 text-white hover:bg-brand-700'}`}>
            <Icon name="up" className="h-4 w-4" /> {texto}
            <input type="file" accept="video/mp4,.mp4" className="sr-only" disabled={Boolean(falta)} onChange={elegir} />
          </label>
          <p className="mt-2 text-xs text-slate-500">{falta || 'MP4 up to 5 GB. It is saved to the academy’s Google Drive.'}</p>
        </>
      )}
      {hecho && !automatico && <p className="mt-2 text-xs font-medium text-brand-700">✓ {hecho} uploaded. Now publish the lesson. Google Drive is still processing it: students may see a “processing” message for a few minutes, sometimes up to an hour. You do not need to upload it again.</p>}
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
