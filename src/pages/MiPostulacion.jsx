import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import Button from '../components/ui/Button'
import Icon from '../components/ui/Icon'
import useCarga from '../hooks/useCarga'
import { ETAPAS } from '../lib/postulantes'
import * as servicioReal from '../services/postulantes'
import { Marco } from './Postular'

const TEXTOS = {
  postulacion: 'We received your application.',
  validacion: 'We are reviewing your CV and demo class.',
  entrevista: 'You passed to the interview.',
  contrato: 'Time to sign your contract. Send it back to us on WhatsApp.',
  capacitacion: 'Your training is in progress.',
  listo: 'Welcome to the team! You are ready to be assigned classes.',
}
const cuando = (v) => new Date(v).toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' })

export default function MiPostulacion({ token, servicio = servicioReal }) {
  const cargar = useCallback(() => (/^[0-9a-f-]{36}$/i.test(token ?? '') ? servicio.seguimientoPostulacion(token) : Promise.resolve(null)), [token, servicio])
  const { datos, cargando, error, recargar } = useCarga(cargar, null)

  if (cargando) return <Marco titulo="Your application"><p className="text-sm text-slate-500">Loading…</p></Marco>
  if (error)
    return (
      <Marco titulo="Your application">
        <p className="text-sm text-red-600">We could not load your progress.</p>
        <Button variant="secondary" className="mt-3" onClick={recargar}>Retry</Button>
      </Marco>
    )
  if (!datos) return <Marco titulo="Link not found"><p className="text-sm text-slate-600">Check that you opened the complete link, or write to us on WhatsApp.</p></Marco>

  return (
    <Marco titulo={`Hi, ${datos.nombre}`} texto="This is where your application stands.">
      <Avance datos={datos} token={token} />
    </Marco>
  )
}

export function Avance({ datos, token }) {
  const actual = ETAPAS.findIndex((e) => e.id === datos.etapa)
  const cita = datos.entrevista_at ?? datos.capacitacion_at
  const feedback = datos.feedback && (
    <section className="mt-4 rounded-2xl border border-peach-200 bg-peach-50 p-4">
      <h2 className="text-sm font-semibold text-slate-900">Feedback from our team</h2>
      <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{datos.feedback}</p>
    </section>
  )
  return datos.situacion === 'no_continua' ? (
    <>
      <p className="text-sm text-slate-700">Thank you for applying. We will not continue with your application for now.</p>
      {feedback}
    </>
  ) : (
    <>
          <p className="rounded-xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800">
            {datos.situacion === 'stand_by' ? 'Your profile is on stand by. We will contact you when a course matches your hours.' : TEXTOS[datos.etapa]}
            {cita && <span className="mt-1 block">{cuando(cita)} (Peru time)</span>}
          </p>
          {feedback}
          {datos.incompleto && (
            <Link to={`/apply/${token}`} className="mt-3 inline-flex min-h-10 items-center rounded-full bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700">
              Complete your profile
            </Link>
          )}
          <ol className="mt-5 space-y-3">
            {ETAPAS.map((e, i) => (
              <li key={e.id} aria-current={i === actual ? 'step' : undefined} className="flex items-center gap-3 text-sm">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-semibold ${i < actual ? 'bg-brand-600 text-white' : i === actual ? 'bg-peach-500 text-brand-900' : 'bg-slate-100 text-slate-400'}`}>
                  {i < actual ? <Icon name="check" className="h-4 w-4" /> : i + 1}
                </span>
                <span className={i === actual ? 'font-semibold text-slate-900' : i < actual ? 'text-slate-700' : 'text-slate-400'}>{e.label}</span>
              </li>
            ))}
          </ol>
    </>
  )
}
