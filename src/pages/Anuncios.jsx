import { useCallback, useEffect, useState } from 'react'
import TarjetaAnuncio from '../components/anuncios/TarjetaAnuncio'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Field from '../components/ui/Field'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import { anunciosAdmin, eliminarAnuncio, guardarAnuncio } from '../services/anuncios'

const VACIO = { titulo: '', mensaje: '', imagen_url: '', enlace_url: '', importante: false, vence: '', audiencia: 'docentes' }
const PUBLICOS = [
  { value: 'docentes', label: 'Teachers' },
  { value: 'estudiantes', label: 'Students' },
  { value: 'todos', label: 'Teachers and students' },
]

// Quién confirmó y quién falta de un grupo (docentes o estudiantes).
function Lecturas({ grupo, leyeron, faltan }) {
  return (
    <details className="mt-3 text-sm text-slate-600">
      <summary className="cursor-pointer font-semibold text-slate-700">
        Read by {leyeron.length} of {leyeron.length + faltan.length} {grupo}
      </summary>
      <p className="mt-2">
        <strong>Read:</strong> {leyeron.join(', ') || 'nobody yet'}
      </p>
      <p className="mt-1">
        <strong>Pending:</strong> {faltan.join(', ') || 'nobody'}
      </p>
    </details>
  )
}
const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' })

function Formulario({ inicial, onClose, onGuardado }) {
  const [form, setForm] = useState(inicial)
  const [imagenFalla, setImagenFalla] = useState('') // URL que no cargó como imagen
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const campo = (k) => ({ value: form[k] ?? '', onChange: (e) => setForm({ ...form, [k]: e.target.value }) })
  const imagen = (form.imagen_url ?? '').trim()
  const mala = imagen !== '' && imagen === imagenFalla

  const guardar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    setError('')
    try {
      await guardarAnuncio(form)
      onGuardado()
    } catch (err) {
      setError(err.message)
      setGuardando(false)
    }
  }

  return (
    <Modal title={inicial.id ? 'Edit announcement' : 'New announcement'} onClose={onClose} wide>
      <form onSubmit={guardar} className="space-y-4">
        <Field label="Who is it for?" options={PUBLICOS} {...campo('audiencia')} />
        <Field label="Title" {...campo('titulo')} required minLength={3} maxLength={120} />
        <Field label="Message (optional if there is an image)" as="textarea" rows={5} maxLength={4000} {...campo('mensaje')} />
        <Field
          label="Image URL (optional)"
          type="url"
          placeholder="https://i.ibb.co/…/flyer.jpg"
          hint="In ImgBB, copy the “Direct link”: it starts with https://i.ibb.co/"
          error={mala ? 'This address is not an image. In ImgBB, copy the “Direct link” (https://i.ibb.co/…).' : ''}
          {...campo('imagen_url')}
        />
        {imagen && !mala && <img src={imagen} alt="Preview" onError={() => setImagenFalla(imagen)} className="max-h-56 rounded-2xl ring-1 ring-slate-200" />}
        <Field label="Link (optional)" type="url" placeholder="https://…" {...campo('enlace_url')} />
        <div className="flex flex-wrap items-end gap-4">
          <Field label="Show until (optional)" type="date" min={hoy()} {...campo('vence')} />
          <label className="flex items-center gap-2 pb-2.5 text-sm font-medium text-slate-700">
            <input type="checkbox" checked={form.importante} onChange={(e) => setForm({ ...form, importante: e.target.checked })} />
            Mark as important
          </label>
        </div>
        {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={guardando || mala || (!imagen && !(form.mensaje ?? '').trim())}>
            {guardando ? 'Saving…' : inicial.id ? 'Save changes' : 'Publish'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

// Administración: publica los anuncios que ven docentes y estudiantes al entrar y revisa quién ya confirmó.
export default function Anuncios() {
  const [lista, setLista] = useState(null)
  const [error, setError] = useState('')
  const [editando, setEditando] = useState(null)
  const [borrando, setBorrando] = useState(null) // id pendiente de confirmar

  const cargar = useCallback(
    () =>
      anunciosAdmin()
        .then((l) => {
          setLista(l)
          setError('')
        })
        .catch((e) => setError(e.message)),
    [],
  )
  useEffect(() => {
    cargar()
  }, [cargar])

  const borrar = async (id) => {
    setBorrando(null)
    try {
      await eliminarAnuncio(id)
      await cargar()
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <>
      <PageHeader title="Announcements" description="Teachers and students see them when they sign in, until they press “Got it”" action={<Button onClick={() => setEditando(VACIO)}>New announcement</Button>} />
      {error && <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!lista ? (
        !error && <p className="text-sm text-slate-500">Loading…</p>
      ) : lista.length === 0 ? (
        <Card className="p-6 text-sm text-slate-500">No announcements yet.</Card>
      ) : (
        <div className="max-w-3xl space-y-4">
          {lista.map((a) => (
            <Card key={a.id} className="p-5">
              <TarjetaAnuncio anuncio={a} />
              {a.vence && <p className={`mt-3 text-xs font-medium ${a.vence < hoy() ? 'text-red-600' : 'text-slate-500'}`}>{a.vence < hoy() ? 'Expired on' : 'Shown until'} {a.vence.split('-').reverse().join('/')}</p>}
              <p className="mt-3 text-xs font-medium text-slate-500">For: {PUBLICOS.find((p) => p.value === a.audiencia)?.label}</p>
              {a.audiencia !== 'estudiantes' && <Lecturas grupo="teachers" leyeron={a.leyeron} faltan={a.faltan} />}
              {a.audiencia !== 'docentes' && <Lecturas grupo="students" leyeron={a.leyeron_estudiantes} faltan={a.faltan_estudiantes} />}
              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <Button variant="secondary" onClick={() => setEditando({ ...a, vence: a.vence ?? '', imagen_url: a.imagen_url ?? '', enlace_url: a.enlace_url ?? '' })}>
                  Edit
                </Button>
                {borrando === a.id ? (
                  <>
                    <Button variant="ghost" className="text-red-600" onClick={() => borrar(a.id)}>
                      Yes, delete
                    </Button>
                    <Button variant="ghost" onClick={() => setBorrando(null)}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button variant="ghost" onClick={() => setBorrando(a.id)}>
                    Delete
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
      {editando && (
        <Formulario
          inicial={editando}
          onClose={() => setEditando(null)}
          onGuardado={() => {
            setEditando(null)
            cargar()
          }}
        />
      )}
    </>
  )
}
