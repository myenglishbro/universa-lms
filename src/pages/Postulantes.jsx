import { useCallback, useMemo, useState } from 'react'
import GrillaDisponibilidad from '../components/disponibilidad/GrillaDisponibilidad'
import Avatar from '../components/ui/Avatar'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Field, { inputClass } from '../components/ui/Field'
import Icon from '../components/ui/Icon'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import useCarga from '../hooks/useCarga'
import { aConjunto, resumenDisponibilidad } from '../lib/disponibilidad'
import { diasEsperando, enlaceWhatsapp, ETAPAS, fechaHora, mensajeDe, NIVELES_INGLES, nombreEtapa, origenPublico, siguienteEtapa, vistaDe } from '../lib/postulantes'
import { hoyLima } from '../lib/salones'
import * as servicioReal from '../services/postulantes'
import { convertirEnDocente } from '../services/registros'

const ORIGEN = origenPublico(window.location.origin, import.meta.env.VITE_SITIO_URL)
const VISTAS = [...ETAPAS, { id: 'stand_by', label: 'Stand by' }, { id: 'no_continua', label: 'Not continuing' }]
const VACIO = { nombre: '', correo: '', celular: '', formacion: '', nivel_ingles: '', cv_url: '', demo_url: '', disponibilidad_url: '', notas: '' }

function BotonWhatsapp({ p, className = '' }) {
  const texto = mensajeDe(p, ORIGEN)
  const url = texto && enlaceWhatsapp(p.celular, texto)
  if (!url) return null
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" title={texto} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-brand-200 px-4 text-sm font-semibold text-brand-700 hover:bg-brand-50 ${className}`}>
      <Icon name="external" className="h-4 w-4" /> WhatsApp
    </a>
  )
}

function Formulario({ inicial, onGuardar, onCancelar, ocupado }) {
  const [v, setV] = useState(() => Object.fromEntries(Object.keys(VACIO).map((k) => [k, (k === 'cv_url' && inicial?.cv_path ? '' : inicial?.[k]) ?? ''])))
  const campo = (k) => ({ value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) })
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault()
        onGuardar({ ...v, id: inicial?.id ?? '' })
      }}
    >
      <Field label="Full name" required {...campo('nombre')} className="sm:col-span-2" />
      <Field label="Email" type="email" {...campo('correo')} />
      <Field label="Mobile" {...campo('celular')} />
      <Field label="Education" {...campo('formacion')} />
      <Field label="English level" options={[{ value: '', label: 'Not set' }, ...NIVELES_INGLES]} {...campo('nivel_ingles')} />
      <Field label="CV link" type="url" placeholder="https://" {...campo('cv_url')} />
      <Field label="Demo class link" type="url" placeholder="https://" {...campo('demo_url')} />
      <Field label="Availability link" type="url" placeholder="https://" {...campo('disponibilidad_url')} className="sm:col-span-2" />
      <Field label="Internal notes" as="textarea" rows={2} {...campo('notas')} className="sm:col-span-2" />
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="secondary" onClick={onCancelar}>
          Cancel
        </Button>
        <Button type="submit" disabled={ocupado}>
          Save
        </Button>
      </div>
    </form>
  )
}

// Datos propios de la etapa actual (se guardan sin mover de etapa).
const CAMPOS_ETAPA = {
  entrevista: [['entrevista_at', 'Interview date and time', 'datetime-local']],
  contrato: [['contrato_recibido', 'Signed contract received on', 'date']],
  capacitacion: [
    ['capacitacion_at', 'Training meeting', 'datetime-local'],
    ['capacitacion_responsable', 'Led by', 'text'],
    ['capacitacion_completada', 'Completed on', 'date'],
  ],
}

function Seguimiento({ p, ejecutar, ocupado, servicio }) {
  const campos = CAMPOS_ETAPA[p.etapa] ?? []
  const [v, setV] = useState(() => Object.fromEntries(campos.map(([k, , tipo]) => [k, (p[k] ?? '').slice(0, tipo === 'datetime-local' ? 16 : undefined)])))
  const [cierre, setCierre] = useState(null) // 'stand_by' | 'no_continua'
  const [motivo, setMotivo] = useState('')
  const [veto, setVeto] = useState(false)
  const siguiente = siguienteEtapa(p.etapa)
  const enProceso = p.situacion === 'en_proceso'
  const mover = (cambios, ok) => ejecutar(() => servicio.moverPostulante(p.id, cambios), ok)

  return (
    <section className="mt-5 rounded-2xl border border-brand-100 p-4">
      {campos.length > 0 && enProceso && (
        <form
          className="mb-4 flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            mover(v, 'Saved.')
          }}
        >
          {campos.map(([k, etiqueta, tipo]) => (
            <Field key={k} label={etiqueta} type={tipo} max={k === 'contrato_recibido' || k === 'capacitacion_completada' ? hoyLima() : undefined} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} className="min-w-48 flex-1" />
          ))}
          <Button type="submit" variant="secondary" disabled={ocupado}>
            Save
          </Button>
        </form>
      )}

      {cierre ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            mover({ situacion: cierre, motivo, no_recontactar: veto }, 'Status updated.')
          }}
        >
          <Field label={cierre === 'no_continua' ? 'Reason (only your team sees it)' : 'Note (optional)'} as="textarea" rows={2} required={cierre === 'no_continua'} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          {cierre === 'no_continua' && (
            <label className="mt-2 flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={veto} onChange={(e) => setVeto(e.target.checked)} /> Do not contact again (serious cases)
            </label>
          )}
          <div className="mt-3 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCierre(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={ocupado}>
              Confirm
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Field label="Stage" options={ETAPAS.map((e) => ({ value: e.id, label: e.label }))} value={p.etapa} disabled={ocupado} onChange={(e) => mover({ etapa: e.target.value }, 'Stage updated.')} />
          <div className="flex flex-wrap gap-2">
            {enProceso ? (
              <>
                <Button variant="ghost" onClick={() => setCierre('no_continua')}>
                  Not continuing
                </Button>
                <Button variant="secondary" onClick={() => setCierre('stand_by')}>
                  Stand by
                </Button>
                {siguiente && (
                  <Button disabled={ocupado} onClick={() => mover({ etapa: siguiente.id }, `Moved to ${siguiente.label}.`)}>
                    <Icon name="check" className="h-4 w-4" /> Pass to {siguiente.label}
                  </Button>
                )}
              </>
            ) : (
              <Button disabled={ocupado} onClick={() => mover({ situacion: 'en_proceso' }, 'Back in the process.')}>
                Resume process
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function Historial({ id, version, servicio }) {
  // `version` cambia con cada movimiento para volver a leer el historial.
  const cargar = useCallback(() => (version ? servicio.historialPostulante(id) : Promise.resolve([])), [id, version, servicio])
  const { datos, error } = useCarga(cargar, [])
  if (error) return <p className="mt-4 text-sm text-red-600">Could not load the history: {error}</p>
  if (datos.length === 0) return null
  return (
    <section className="mt-5">
      <h4 className="mb-2 text-sm font-semibold text-slate-900">History</h4>
      <ul className="space-y-1.5 text-sm text-slate-600">
        {datos.map((e) => (
          <li key={e.id}>
            <span className="tabular-nums text-slate-400">{new Date(e.created_at).toLocaleDateString('en-GB', { timeZone: 'America/Lima' })}</span>{' '}
            {e.situacion === 'en_proceso' ? nombreEtapa(e.etapa) : VISTAS.find((x) => x.id === e.situacion)?.label}
            {e.detalle && ` · ${e.detalle}`}
            {e.autor && <span className="text-slate-400"> · {e.autor}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Ficha({ p, servicio, onCambio, onClose, puedeActivar }) {
  const [editando, setEditando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const [fallo, setFallo] = useState('')
  const ejecutar = async (fn, ok) => {
    if (ocupado) return
    setOcupado(true)
    setFallo('')
    setAviso('')
    try {
      await fn()
      await onCambio()
      setAviso(ok)
      setEditando(false)
    } catch (e) {
      setFallo(e.message)
    } finally {
      setOcupado(false)
    }
  }
  const enlaces = [
    ['CV', p.cv_url],
    ['Demo class', p.demo_url],
    ['Availability', p.disponibilidad_url],
  ].filter(([, url]) => url)

  return (
    <Modal wide="xl" title={p.nombre} subtitulo={[p.correo, p.celular].filter(Boolean).join(' · ')} onClose={onClose}>
      {editando ? (
        <Formulario inicial={p} ocupado={ocupado} onCancelar={() => setEditando(false)} onGuardar={(v) => ejecutar(() => servicio.guardarPostulante(v), 'Saved.')} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Avatar nombre={p.nombre} imagen={p.foto} tamano="xl" className="mr-2" />
            <Badge color={p.situacion === 'no_continua' ? 'rose' : p.situacion === 'stand_by' ? 'peach' : 'brand'}>{VISTAS.find((x) => x.id === vistaDe(p))?.label}</Badge>
            {p.nivel_ingles && <Badge>English {p.nivel_ingles}</Badge>}
            {p.no_recontactar && <Badge color="rose">Do not contact</Badge>}
            {p.tiene_cuenta && <Badge color="brand">{p.es_docente ? 'Already a teacher' : 'Has an account'}</Badge>}
          </div>
          {(p.ciudad || p.anios_experiencia != null) && (
            <p className="mt-3 text-sm text-slate-500">{[p.ciudad, p.anios_experiencia != null && `${p.anios_experiencia} years teaching`].filter(Boolean).join(' · ')}</p>
          )}
          {p.presentacion && <p className="mt-2 text-sm text-slate-700">{p.presentacion}</p>}
          {p.formacion && <p className="mt-2 text-sm text-slate-600">{p.formacion}</p>}
          {p.motivo && <p className="mt-3 rounded-xl bg-slate-50 px-4 py-2 text-sm text-slate-700">{p.motivo}</p>}
          {p.notas && <p className="mt-3 whitespace-pre-line text-sm text-slate-600">{p.notas}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {enlaces.map(([etiqueta, url]) => (
              <a key={etiqueta} href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-brand-50 px-4 text-sm font-semibold text-brand-700 hover:bg-brand-100">
                <Icon name="link" className="h-4 w-4" /> {etiqueta}
              </a>
            ))}
            <BotonWhatsapp p={p} />
            {ORIGEN && (
              <Button variant="ghost" onClick={() => ejecutar(() => navigator.clipboard.writeText(`${ORIGEN}/application/${p.token}`), 'Tracking link copied.')}>
                <Icon name="copy" className="h-4 w-4" /> Copy tracking link
              </Button>
            )}
            {ORIGEN && p.situacion !== 'no_continua' && (
              <Button variant="ghost" onClick={() => ejecutar(() => navigator.clipboard.writeText(`${ORIGEN}/apply/${p.token}`), 'Profile link copied.')}>
                <Icon name="user" className="h-4 w-4" /> Copy profile link
              </Button>
            )}
            <Button variant="ghost" onClick={() => setEditando(true)}>
              <Icon name="pencil" className="h-4 w-4" /> Edit details
            </Button>
          </div>
          {puedeActivar && p.user_id && !p.es_docente && p.situacion !== 'no_continua' && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-50 px-4 py-3">
              <p className="text-sm text-brand-800">Contract signed and trained? Activating gives this account the teacher menu.</p>
              <Button disabled={ocupado} onClick={() => ejecutar(() => convertirEnDocente(p.user_id), 'Done: they are now a teacher.')}>
                <Icon name="teacher" className="h-4 w-4" /> Activate as teacher
              </Button>
            </div>
          )}
          {/* La clave reinicia los campos al cambiar de etapa o situación. */}
          <Seguimiento key={`${p.etapa}-${p.situacion}`} p={p} ejecutar={ejecutar} ocupado={ocupado} servicio={servicio} />
          {p.disponibilidad?.length > 0 && (
            <section className="mt-5">
              <h4 className="mb-1 text-sm font-semibold text-slate-900">Availability</h4>
              <p className="mb-3 text-sm text-slate-600">{resumenDisponibilidad(aConjunto(p.disponibilidad))}</p>
              <GrillaDisponibilidad value={aConjunto(p.disponibilidad)} />
            </section>
          )}
          <Historial id={p.id} version={p.updated_at} servicio={servicio} />
        </>
      )}
      {aviso && <p role="status" className="mt-4 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">{aviso}</p>}
      {fallo && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{fallo}</p>}
    </Modal>
  )
}

function Nuevo({ servicio, onCambio, onClose }) {
  const [ocupado, setOcupado] = useState(false)
  const [fallo, setFallo] = useState('')
  const guardar = async (v) => {
    setOcupado(true)
    setFallo('')
    try {
      await servicio.guardarPostulante(v)
      await onCambio()
      onClose()
    } catch (e) {
      setFallo(e.message)
      setOcupado(false)
    }
  }
  return (
    <Modal wide title="New applicant" onClose={onClose}>
      <Formulario ocupado={ocupado} onCancelar={onClose} onGuardar={guardar} />
      {fallo && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{fallo}</p>}
    </Modal>
  )
}

export default function Postulantes({ servicio = servicioReal, puedeActivar = false, onActivado }) {
  const cargar = useCallback(() => servicio.listarPostulantes(), [servicio])
  const { datos, cargando, error, recargar } = useCarga(cargar, [])
  const [vista, setVista] = useState('todos')
  const [busqueda, setBusqueda] = useState('')
  const [abiertoId, setAbiertoId] = useState(null)
  const [nuevo, setNuevo] = useState(false)
  const [copiado, setCopiado] = useState(false)

  const conteos = useMemo(() => datos.reduce((c, p) => ({ ...c, [vistaDe(p)]: (c[vistaDe(p)] ?? 0) + 1 }), {}), [datos])
  const enProceso = datos.filter((p) => p.situacion === 'en_proceso' && p.etapa !== 'listo').length
  const visibles = useMemo(() => {
    const t = busqueda.trim().toLowerCase()
    return datos.filter((p) => {
      // Al buscar se mira en todo, para encontrar también a los descartados.
      if (t) return `${p.nombre} ${p.correo ?? ''} ${p.celular ?? ''}`.toLowerCase().includes(t)
      return vista === 'todos' ? p.situacion === 'en_proceso' && p.etapa !== 'listo' : vistaDe(p) === vista
    })
  }, [datos, vista, busqueda])
  const abierto = datos.find((p) => p.id === abiertoId)
  const chip = (id, label, n) => (
    <button key={id} type="button" aria-pressed={vista === id} onClick={() => setVista(id)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium ${vista === id ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-brand-100 hover:bg-brand-50'}`}>
      {label} <span className="tabular-nums opacity-70">{n}</span>
    </button>
  )

  return (
    <>
      <PageHeader
        title="Applicants"
        description="Teacher selection, from application to ready to teach"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {ORIGEN && (
              <Button variant="secondary" onClick={() => navigator.clipboard.writeText(`${ORIGEN}/apply`).then(() => setCopiado(true))}>
                <Icon name="link" className="h-4 w-4" /> {copiado ? 'Link copied' : 'Copy application link'}
              </Button>
            )}
            <Button onClick={() => setNuevo(true)}>
              <Icon name="plus" className="h-4 w-4" /> New applicant
            </Button>
          </div>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {chip('todos', 'In progress', enProceso)}
        {VISTAS.map((v) => chip(v.id, v.label, conteos[v.id] ?? 0))}
      </div>
      <Card>
        <div className="border-b border-brand-100 p-4">
          <input aria-label="Search applicants" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Search everyone by name, email or mobile" className={`${inputClass} sm:max-w-sm`} />
        </div>
        {cargando ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500">Loading…</p>
        ) : error ? (
          <div className="px-4 py-10 text-center text-sm">
            <p className="text-red-600">Could not load the applicants: {error}</p>
            <Button variant="secondary" className="mt-3" onClick={recargar}>
              Retry
            </Button>
          </div>
        ) : visibles.length === 0 ? (
          <p className="px-4 py-12 text-center text-sm text-slate-500">{datos.length === 0 ? 'No applicants yet.' : 'There is nobody in this view.'}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visibles.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-brand-50/40">
                <Avatar nombre={p.nombre} imagen={p.foto} tamano="lg" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                    {p.nombre}
                    <Badge color={p.situacion === 'no_continua' ? 'rose' : p.situacion === 'stand_by' ? 'peach' : 'brand'}>{VISTAS.find((x) => x.id === vistaDe(p))?.label}</Badge>
                    {p.no_recontactar && <Badge color="rose">Do not contact</Badge>}
                  </p>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {[p.nivel_ingles, `${diasEsperando(p)} d in this step`, p.etapa === 'entrevista' && fechaHora(p.entrevista_at) && `Interview ${p.entrevista_at.slice(8, 10)}/${p.entrevista_at.slice(5, 7)} ${p.entrevista_at.slice(11, 16)}`, p.motivo].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <BotonWhatsapp p={p} />
                <Button variant="secondary" onClick={() => setAbiertoId(p.id)}>
                  Open
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {abierto && <Ficha p={abierto} puedeActivar={puedeActivar} servicio={servicio} onCambio={async () => { await recargar(); await onActivado?.() }} onClose={() => setAbiertoId(null)} />}
      {nuevo && <Nuevo servicio={servicio} onCambio={recargar} onClose={() => setNuevo(false)} />}
    </>
  )
}
