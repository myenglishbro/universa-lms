import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import GrillaDisponibilidad from '../components/disponibilidad/GrillaDisponibilidad'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Field from '../components/ui/Field'
import Icon from '../components/ui/Icon'
import { aLista } from '../lib/disponibilidad'
import { NIVELES_INGLES } from '../lib/postulantes'
import * as servicioReal from '../services/postulantes'

const PASOS = ['About you', 'Experience', 'Class & hours']
const MAX = 5 * 1024 * 1024

// Las fotos del celular pesan mucho: se reducen a 800 px antes de subirlas.
async function achicar(archivo) {
  const img = await createImageBitmap(archivo)
  const escala = Math.min(1, 800 / Math.max(img.width, img.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.round(img.width * escala)
  lienzo.height = Math.round(img.height * escala)
  lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height)
  const blob = await new Promise((ok) => lienzo.toBlob(ok, 'image/jpeg', 0.85))
  return new File([blob], 'foto.jpg', { type: 'image/jpeg' })
}

export function Marco({ titulo, texto, children }) {
  return (
    <main className="min-h-dvh bg-brand-50/60 px-3 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-2xl">
        <img src="/landing/logo-morado.png" alt="Universa" width="800" height="172" className="mb-5 h-9 w-auto" />
        <h1 className="text-2xl font-bold tracking-tight text-brand-700 sm:text-3xl">{titulo}</h1>
        {texto && <p className="mt-1 text-sm text-slate-500">{texto}</p>}
        <Card className="mt-5 p-4 sm:p-6">{children}</Card>
      </div>
    </main>
  )
}

export default function Postular({ servicio = servicioReal }) {
  const [paso, setPaso] = useState(0)
  const [v, setV] = useState({ nombre: '', correo: '', celular: '', ciudad: '', presentacion: '', formacion: '', nivel_ingles: '', anios_experiencia: '', demo_url: '', web: '' })
  const [foto, setFoto] = useState(null)
  const [vistaFoto, setVistaFoto] = useState('')
  const [cv, setCv] = useState(null)
  const [horas, setHoras] = useState(new Set())
  const [ocupado, setOcupado] = useState(false)
  const [fallo, setFallo] = useState('')
  const [token, setToken] = useState('')
  const campo = (k) => ({ value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) })

  useEffect(() => () => vistaFoto && URL.revokeObjectURL(vistaFoto), [vistaFoto])

  const elegirFoto = async (archivo) => {
    setFallo('')
    if (!archivo) return
    try {
      const chica = await achicar(archivo)
      setFoto(chica)
      setVistaFoto(URL.createObjectURL(chica))
    } catch {
      setFallo('We could not read that image. Try a JPG or PNG photo.')
    }
  }
  const elegirCv = (archivo) => {
    const problema = archivo && (archivo.size > MAX || !archivo.name.toLowerCase().endsWith('.pdf'))
    setFallo(problema ? 'Your CV must be a PDF up to 5 MB.' : '')
    setCv(problema ? null : (archivo ?? null))
  }

  const enviar = async (e) => {
    e.preventDefault()
    setFallo('')
    if (paso === 0 && !foto) return setFallo('Add your photo to continue.')
    if (paso === 1 && !cv) return setFallo('Add your CV to continue.')
    if (paso < 2) return setPaso(paso + 1)
    if (!horas.size) return setFallo('Mark the hours you are available.')
    setOcupado(true)
    try {
      const form = new FormData()
      for (const [k, valor] of Object.entries(v)) form.append(k, valor)
      form.append('disponibilidad', JSON.stringify(aLista(horas)))
      form.append('foto', foto)
      form.append('cv', cv)
      const r = await servicio.enviarPostulacion(form)
      setToken(r.token ?? '')
      window.scrollTo(0, 0)
    } catch (err) {
      setFallo(err.message)
    } finally {
      setOcupado(false)
    }
  }

  if (token) {
    const enlace = `${window.location.origin}/application/${token}`
    return (
      <Marco titulo="We received your application" texto="Save this private link: it shows you which step you are on.">
        <p className="break-all rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-800">{enlace}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => navigator.clipboard.writeText(enlace)}>
            <Icon name="copy" className="h-4 w-4" /> Copy link
          </Button>
          <Link to={`/application/${token}`} className="inline-flex min-h-10 items-center rounded-full border border-brand-200 px-5 text-sm font-semibold text-brand-700 hover:bg-brand-50">
            See my progress
          </Link>
        </div>
      </Marco>
    )
  }

  return (
    <Marco titulo="Teach with Universa" texto={`Step ${paso + 1} of 3 · ${PASOS[paso]}`}>
      <form onSubmit={enviar} className="grid gap-4 sm:grid-cols-2">
        {paso === 0 && (
          <>
            <label className="flex cursor-pointer items-center gap-4 sm:col-span-2">
              <span className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-100 text-brand-600">
                {vistaFoto ? <img src={vistaFoto} alt="Your photo" className="h-full w-full object-cover" /> : <Icon name="camera" className="h-8 w-8" />}
              </span>
              <span>
                <span className="block text-sm font-semibold text-brand-700">{foto ? 'Change photo' : 'Add your photo'}</span>
                <span className="block text-xs text-slate-500">A clear picture of your face. Only our team sees it.</span>
              </span>
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => elegirFoto(e.target.files[0])} />
            </label>
            <Field label="Full name" required autoComplete="name" maxLength={200} {...campo('nombre')} className="sm:col-span-2" />
            <Field label="Email" type="email" required autoComplete="email" {...campo('correo')} />
            <Field label="Mobile (WhatsApp)" required autoComplete="tel" inputMode="tel" {...campo('celular')} />
            <Field label="City (optional)" maxLength={100} {...campo('ciudad')} />
            <Field label="Short introduction (optional)" as="textarea" rows={3} maxLength={600} {...campo('presentacion')} className="sm:col-span-2" />
          </>
        )}
        {paso === 1 && (
          <>
            <Field label="Education (optional)" maxLength={500} {...campo('formacion')} className="sm:col-span-2" />
            <Field label="English level" required options={[{ value: '', label: 'Choose…' }, ...NIVELES_INGLES]} {...campo('nivel_ingles')} />
            <Field label="Years teaching (optional)" type="number" min="0" max="60" {...campo('anios_experiencia')} />
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">CV (PDF, up to 5 MB)</span>
              <input type="file" accept="application/pdf,.pdf" onChange={(e) => elegirCv(e.target.files[0])} className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-full file:border-0 file:bg-brand-100 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-brand-700" />
              {cv && <span className="mt-1 block text-xs text-slate-500">Selected: {cv.name}</span>}
            </label>
          </>
        )}
        {paso === 2 && (
          <>
            <Field label="Link to your demo class video" type="url" required placeholder="https://drive.google.com/…" hint="Google Drive or YouTube. Make sure anyone with the link can watch it." {...campo('demo_url')} className="sm:col-span-2" />
            <div className="sm:col-span-2">
              <span className="mb-2 block text-sm font-medium text-slate-700">When are you free to teach? (Peru time)</span>
              <GrillaDisponibilidad value={horas} onChange={setHoras} />
            </div>
          </>
        )}
        <input type="text" name="web" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" {...campo('web')} />
        {fallo && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">{fallo}</p>}
        <div className="flex justify-between gap-2 sm:col-span-2">
          {paso > 0 ? (
            <Button type="button" variant="secondary" onClick={() => { setPaso(paso - 1); setFallo('') }}>
              Back
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" disabled={ocupado}>
            {paso < 2 ? 'Continue' : ocupado ? 'Sending…' : 'Send application'}
          </Button>
        </div>
        <p className="text-xs text-slate-400 sm:col-span-2">Universa uses these details only for its teacher selection process.</p>
      </form>
    </Marco>
  )
}
