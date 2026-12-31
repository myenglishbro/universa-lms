import { useState } from 'react'
import TextoPocoEspacio from '../components/portal/TextoPocoEspacio'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import useCarga from '../hooks/useCarga'
import { gb, peso } from '../lib/peso'
import { formatFecha } from '../lib/salones'
import { borrarVideo, videosSubidos } from '../services/grabaciones'

// Videos subidos desde la plataforma. Se conservan sin fecha límite; solo la administración puede borrarlos (lo valida la función).
export default function Grabaciones() {
  const { datos, cargando, error, recargar } = useCarga(videosSubidos, null)
  const [porBorrar, setPorBorrar] = useState(null)
  const [borrando, setBorrando] = useState(false)
  const [fallo, setFallo] = useState('')

  const borrar = async () => {
    setBorrando(true)
    setFallo('')
    try {
      await borrarVideo(porBorrar.id)
      setPorBorrar(null)
      await recargar()
    } catch (e) {
      setFallo(e.message)
    } finally {
      setBorrando(false)
    }
  }

  const espacio = datos?.espacio
  return (
    <>
      <PageHeader title="Recordings" description="Videos uploaded from the platform to Google Drive. They are kept with no time limit." />
      {error && <p className="mb-4 text-sm text-red-600">Could not load the recordings: {error}</p>}
      {espacio && (
        <p className={`mb-4 rounded-2xl px-4 py-3 text-sm ${espacio.poco ? 'border border-amber-200 bg-amber-50 text-amber-900' : 'bg-brand-50 text-brand-800'}`}>
          {espacio.poco ? <TextoPocoEspacio libre={gb(espacio.libre)} total={gb(espacio.total)} /> : `Google Drive: ${gb(espacio.libre)} free of ${gb(espacio.total)}.`}
        </p>
      )}
      {cargando ? (
        <p className="py-10 text-center text-sm text-slate-500">Loading…</p>
      ) : datos && datos.videos.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">No recordings uploaded yet.</p>
      ) : (
        datos && (
          <Card>
            <ul className="divide-y divide-slate-100">
              {datos.videos.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <a href={v.url} target="_blank" rel="noreferrer" className="break-all text-sm font-semibold text-brand-700 underline-offset-4 hover:underline">
                      {v.nombre}
                    </a>
                    <p className="text-xs text-slate-500">
                      {v.salon ?? 'Deleted course'} · {peso(v.bytes)} · uploaded {formatFecha(v.fecha.slice(0, 10))}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {v.lecciones.length > 0 ? <Badge color="brand">In use</Badge> : v.reemplazado ? <Badge color="peach">Replaced</Badge> : <Badge color="slate">Not in any lesson</Badge>}
                    <Button variant="ghost" onClick={() => { setFallo(''); setPorBorrar(v) }}>
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )
      )}
      {porBorrar && (
        <Modal title="Delete recording" onClose={() => !borrando && setPorBorrar(null)}>
          <p className="break-all text-sm font-semibold text-slate-700">{porBorrar.nombre}</p>
          {porBorrar.lecciones.length > 0 && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Students will lose this video: it is used in the lesson {porBorrar.lecciones.join(', ')}.</p>
          )}
          <p className="mt-3 text-sm text-slate-500">It goes to the Google Drive bin, where it can be recovered for 30 days. It keeps using space until the bin is emptied.</p>
          {fallo && <p className="mt-3 text-sm text-red-600">{fallo}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" disabled={borrando} onClick={() => setPorBorrar(null)}>
              Cancel
            </Button>
            <Button disabled={borrando} onClick={borrar} className="!bg-red-600 hover:!bg-red-700">
              {borrando ? 'Deleting…' : 'Yes, delete it'}
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}
