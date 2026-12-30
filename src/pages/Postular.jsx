import { useCallback, useEffect, useState } from 'react'
import GrillaDisponibilidad from '../components/disponibilidad/GrillaDisponibilidad'
import GuiaVideo from '../components/postulantes/GuiaVideo'
import Button from '../components/ui/Button'
import Field from '../components/ui/Field'
import Icon from '../components/ui/Icon'
import useCarga from '../hooks/useCarga'
import { aConjunto, aLista } from '../lib/disponibilidad'
import { validarClaveNueva } from '../lib/clave'
import { NIVELES_INGLES } from '../lib/postulantes'
import * as servicioReal from '../services/postulantes'

const PASOS = ['About you', 'Experience', 'Class & hours']
const ICONOS = ['user', 'book', 'play']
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
    <main className="relative min-h-dvh overflow-hidden bg-brand-50 px-3 py-8 sm:py-12">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-24 h-96 w-96 rounded-full bg-[#8b5cf6]/30 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-28 top-1/3 h-96 w-96 rounded-full bg-[#f6c083]/45 blur-3xl" />
      <div className="relative mx-auto w-full max-w-2xl">
        <img src="/landing/logo-morado.png" alt="Universa" width="800" height="172" className="mb-6 h-9 w-auto" />
        <h1 className="text-3xl font-extrabold tracking-tight text-[#2b1070] sm:text-4xl">{titulo}</h1>
        {texto && <p className="mt-2 text-sm text-slate-600">{texto}</p>}
        <div className="mt-6 rounded-3xl border border-white bg-white/75 p-5 shadow-[0_10px_40px_rgba(69,28,156,0.1)] backdrop-blur-xl sm:p-8">{children}</div>
      </div>
    </main>
  )
}

const VACIO = { nombre: '', correo: '', celular: '', ciudad: '', presentacion: '', formacion: '', nivel_ingles: '', anios_experiencia: '', demo_url: '', web: '' }

// Sin `token` es una postulación nueva; con él, la persona completa el perfil que ya tenemos.
export default function Postular({ token: enlacePersonal = '', servicio = servicioReal }) {
  const cargar = useCallback(() => (enlacePersonal ? servicio.datosParaCompletar(enlacePersonal) : Promise.resolve(null)), [enlacePersonal, servicio])
  const { datos, cargando, error } = useCarga(cargar, null, Boolean(enlacePersonal))
  if (!enlacePersonal) return <Formulario servicio={servicio} />
  if (cargando) return <Marco titulo="Your profile"><p className="text-sm text-slate-500">Loading…</p></Marco>
  if (error || !datos) return <Marco titulo="Link not available"><p className="text-sm text-slate-600">Check that you opened the complete link, or write to us on WhatsApp.</p></Marco>
  return <Formulario servicio={servicio} previo={datos} enlacePersonal={enlacePersonal} />
}

function Formulario({ servicio, previo = null, enlacePersonal = '' }) {
  const [paso, setPaso] = useState(0)
  const [v, setV] = useState(() => Object.fromEntries(Object.keys(VACIO).map((k) => [k, String(previo?.[k] ?? '')])))
  const [foto, setFoto] = useState(null)
  const [clave, setClave] = useState('')
  const nuevaCuenta = !previo?.tiene_cuenta
  const [vistaFoto, setVistaFoto] = useState('')
  const [cv, setCv] = useState(null)
  const [horas, setHoras] = useState(() => aConjunto(previo?.disponibilidad ?? []))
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
    if (paso === 0 && !foto && !previo?.tiene_foto) return setFallo('Add your photo to continue.')
    const debil = paso === 0 && nuevaCuenta && validarClaveNueva(clave, v.correo)
    if (debil) return setFallo(`Password: ${debil.charAt(0).toLowerCase()}${debil.slice(1)}`)
    if (paso === 1 && !cv && !previo?.tiene_cv) return setFallo('Add your CV to continue.')
    if (paso < 2) return setPaso(paso + 1)
    if (!horas.size) return setFallo('Mark the hours you are available.')
    setOcupado(true)
    try {
      const form = new FormData()
      for (const [k, valor] of Object.entries(v)) form.append(k, valor)
      form.append('disponibilidad', JSON.stringify(aLista(horas)))
      if (foto) form.append('foto', foto)
      if (cv) form.append('cv', cv)
      if (enlacePersonal) form.append('token', enlacePersonal)
      if (nuevaCuenta) form.append('password', clave)
      const r = await servicio.enviarPostulacion(form)
      setToken(r.token ?? '')
      window.scrollTo(0, 0)
    } catch (err) {
      setFallo(err.message)
    } finally {
      setOcupado(false)
    }
  }

  // Entra con la contraseña recién creada; si no se puede, lleva al ingreso.
  const verMiAvance = async () => {
    setOcupado(true)
    try {
      if (nuevaCuenta) await servicio.entrar(previo?.correo || v.correo.trim().toLowerCase(), clave)
    } catch {
      /* en el ingreso podrá escribir su correo y contraseña */
    }
    window.location.assign('/ingresar') // con sesión, el ingreso lleva directo a «My application»
  }

  if (token) {
    return (
      <Marco titulo={previo ? 'Your profile is complete' : 'We received your application'} texto="Sign in any time with your email and password to see which step you are on.">
        {fallo && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{fallo}</p>}
        <Button onClick={verMiAvance} disabled={ocupado}>
          See my application
        </Button>
      </Marco>
    )
  }

  return (
    <Marco titulo={previo ? 'Complete your profile' : 'Your application'} texto={`Step ${paso + 1} of 3 · ${PASOS[paso]}`}>
      <ol className="mb-7 grid grid-cols-3 gap-2">
        {PASOS.map((t, i) => (
          <li key={t} aria-current={i === paso ? 'step' : undefined} className={`flex flex-col items-center gap-2 border-b-4 pb-3 text-center text-xs font-semibold ${i <= paso ? 'border-brand-600 text-brand-800' : 'border-brand-100 text-slate-400'}`}>
            <span className={`flex h-10 w-10 items-center justify-center rounded-full ${i === paso ? 'bg-[#f6c083] text-[#2b1070]' : i < paso ? 'bg-brand-600 text-white' : 'bg-slate-100'}`}>
              <Icon name={i < paso ? 'check' : ICONOS[i]} className="h-5 w-5" />
            </span>
            {t}
          </li>
        ))}
      </ol>
      <form onSubmit={enviar} className="grid gap-4 sm:grid-cols-2">
        {paso === 0 && (
          <>
            <label className="flex cursor-pointer items-center gap-4 sm:col-span-2">
              <span className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-100 text-brand-600">
                {vistaFoto ? <img src={vistaFoto} alt="Your photo" className="h-full w-full object-cover" /> : <Icon name="camera" className="h-8 w-8" />}
              </span>
              <span>
                <span className="block text-sm font-semibold text-brand-700">{foto || previo?.tiene_foto ? 'Change photo' : 'Add your photo'}</span>
                <span className="block text-xs text-slate-500">A clear picture of your face. Only our team sees it.</span>
              </span>
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => elegirFoto(e.target.files[0])} />
            </label>
            <Field label="Full name" required autoComplete="name" maxLength={200} {...campo('nombre')} className="sm:col-span-2" />
            <Field label="Email" type="email" required readOnly={Boolean(previo?.correo)} autoComplete="email" {...campo('correo')} />
            <Field label="Mobile (WhatsApp)" required autoComplete="tel" inputMode="tel" {...campo('celular')} />
            {nuevaCuenta && <Field label="Create a password" type="password" required autoComplete="new-password" hint="At least 8, with letters and numbers. You will use it to follow your application." value={clave} onChange={(e) => setClave(e.target.value)} />}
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
              <span className="mb-1 block text-sm font-medium text-slate-700">{previo?.tiene_cv ? 'New CV (optional, we already have one)' : 'CV (PDF, up to 5 MB)'}</span>
              <input type="file" accept="application/pdf,.pdf" onChange={(e) => elegirCv(e.target.files[0])} className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-full file:border-0 file:bg-brand-100 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-brand-700" />
              {cv && <span className="mt-1 block text-xs text-slate-500">Selected: {cv.name}</span>}
            </label>
          </>
        )}
        {paso === 2 && (
          <>
            <section className="rounded-2xl bg-brand-50/60 p-4 sm:col-span-2">
              <h2 className="mb-3 text-base font-bold text-brand-800">Before you paste your link</h2>
              <GuiaVideo compacta />
            </section>
            <Field label="Link to your application video (introduction + demo class)" type="url" required={!previo?.demo_url} placeholder="https://drive.google.com/…" hint="Google Drive or YouTube. Make sure anyone with the link can watch it." {...campo('demo_url')} className="sm:col-span-2" />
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
