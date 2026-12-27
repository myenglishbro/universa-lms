import { useCallback, useState } from 'react'
import useCarga from '../../hooks/useCarga'
import { aConjunto, resumenDisponibilidad } from '../../lib/disponibilidad'
import { bloqueo, enlaceWhatsapp, ETAPAS, mensajeDe, nombreEtapa, siguienteEtapa, SITUACIONES, tarea } from '../../lib/postulantes'
import { hoyLima } from '../../lib/salones'
import { convertirEnDocente } from '../../services/registros'
import GrillaDisponibilidad from '../disponibilidad/GrillaDisponibilidad'
import Avatar from '../ui/Avatar'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import Field from '../ui/Field'
import Icon from '../ui/Icon'
import Modal from '../ui/Modal'
import FormularioPostulante from './FormularioPostulante'

// Datos que pide cada etapa.
const CAMPOS = {
  entrevista: [['entrevista_at', 'Interview date and time', 'datetime-local']],
  contrato: [['contrato_recibido', 'Signed contract received on', 'date']],
  capacitacion: [
    ['capacitacion_at', 'Training meeting', 'datetime-local'],
    ['capacitacion_responsable', 'Led by', 'text'],
    ['capacitacion_completada', 'Completed on', 'date'],
  ],
}
const REVISION = [
  ['instrucciones', 'Followed the instructions'],
  ['audio', 'Video and audio are clear'],
  ['ingles', 'English matches the level stated'],
  ['metodologia', 'Good teaching approach'],
  ['experiencia', 'Relevant experience in the CV'],
]
const FRASES = ['Great pronunciation and fluency.', 'Your class was clear and well organised.', 'Try to get students speaking more.', 'Please improve audio and video quality.', 'Follow the demo class instructions closely.']

const Seccion = ({ titulo, nota, children }) => (
  <section className="mt-5 rounded-2xl border border-brand-100 p-4">
    <h4 className="text-sm font-semibold text-slate-900">{titulo}</h4>
    {nota && <p className="text-xs text-slate-500">{nota}</p>}
    <div className="mt-3">{children}</div>
  </section>
)

function Camino({ p }) {
  const actual = ETAPAS.findIndex((e) => e.id === p.etapa)
  return (
    <ol className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
      {ETAPAS.map((e, i) => (
        <li key={e.id} aria-current={i === actual ? 'step' : undefined} className={`border-t-4 pt-1.5 text-xs ${i < actual ? 'border-brand-600 text-slate-600' : i === actual ? 'border-peach-500 font-semibold text-slate-900' : 'border-slate-100 text-slate-400'}`}>
          {i < actual && <Icon name="check" className="mr-1 inline h-3 w-3" />}
          {e.label}
        </li>
      ))}
    </ol>
  )
}

// La única zona que cambia el estado: dice qué toca, pide los datos de la etapa y confirma antes de mover.
function SiguientePaso({ p, ejecutar, ocupado, servicio, puedeActivar }) {
  const campos = p.situacion === 'en_proceso' ? (CAMPOS[p.etapa] ?? []) : []
  const guardado = Object.fromEntries(campos.map(([k, , tipo]) => [k, (p[k] ?? '').slice(0, tipo === 'datetime-local' ? 16 : undefined)]))
  const [v, setV] = useState(guardado)
  const [revision, setRevision] = useState(p.revision ?? {})
  const [accion, setAccion] = useState(null) // { tipo: 'avanzar' | 'volver' | 'stand_by' | 'no_continua' | 'activar' }
  const [motivo, setMotivo] = useState('')
  const [veto, setVeto] = useState(false)

  const sinGuardar = campos.some(([k]) => v[k] !== guardado[k])
  const siguiente = siguienteEtapa(p.etapa)
  const anterior = ETAPAS[ETAPAS.findIndex((e) => e.id === p.etapa) - 1]
  const impide = sinGuardar ? 'Save the changes first.' : bloqueo(p)
  const mover = (cambios, ok) => ejecutar(() => servicio.moverPostulante(p.id, cambios), ok)
  const que = tarea(p)
  const enProceso = p.situacion === 'en_proceso'

  const confirmar = (e) => {
    e.preventDefault()
    if (accion === 'avanzar') mover({ etapa: siguiente.id }, `Moved to ${siguiente.label}. Now let them know below.`)
    else if (accion === 'volver') mover({ etapa: anterior.id }, `Back to ${anterior.label}.`)
    else if (accion === 'activar') ejecutar(() => convertirEnDocente(p.user_id), 'Done: they are now a teacher.')
    else mover({ situacion: accion, motivo, no_recontactar: veto }, `Marked as ${SITUACIONES[accion]}.`)
    setAccion(null)
  }
  const pregunta = {
    avanzar: siguiente && `Move ${p.nombre} to “${siguiente.label}”?`,
    volver: anterior && `Send ${p.nombre} back to “${anterior.label}”?`,
    activar: `Give ${p.nombre} the teacher menu?`,
    stand_by: `Put ${p.nombre} on stand by?`,
    no_continua: `Close ${p.nombre}’s application?`,
  }[accion]

  return (
    <section className={`mt-5 rounded-2xl p-4 ${que.mio ? 'bg-peach-50 ring-1 ring-peach-200' : 'bg-brand-50/60'}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{que.mio ? 'Your next step' : 'Status'}</p>
      <p className="mt-0.5 text-lg font-bold text-slate-900">{que.texto}</p>

      {campos.length > 0 && (
        <form
          className="mt-3 flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            mover(v, 'Saved.')
          }}
        >
          {campos.map(([k, etiqueta, tipo]) => (
            <Field key={k} label={etiqueta} type={tipo} max={k === 'contrato_recibido' || k === 'capacitacion_completada' ? hoyLima() : undefined} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} className="min-w-48 flex-1" />
          ))}
          <Button type="submit" variant="secondary" disabled={ocupado || !sinGuardar}>
            Save
          </Button>
        </form>
      )}

      {enProceso && (p.etapa === 'validacion' || p.etapa === 'postulacion') && (
        <fieldset className="mt-3 grid gap-1.5 sm:grid-cols-2">
          <legend className="mb-1 text-sm font-medium text-slate-700">Review checklist (only your team)</legend>
          {REVISION.map(([k, etiqueta]) => (
            <label key={k} className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(revision[k])}
                disabled={ocupado}
                onChange={(e) => {
                  const nueva = { ...revision, [k]: e.target.checked }
                  setRevision(nueva)
                  mover({ revision: nueva }, 'Checklist saved.')
                }}
              />
              {etiqueta}
            </label>
          ))}
        </fieldset>
      )}

      {accion ? (
        <form onSubmit={confirmar} className="mt-4 rounded-xl bg-white p-3 ring-1 ring-brand-100">
          <p className="text-sm font-semibold text-slate-900">{pregunta}</p>
          {(accion === 'no_continua' || accion === 'stand_by') && (
            <Field className="mt-2" label={accion === 'no_continua' ? 'Reason (only your team sees it)' : 'Note for your team (optional)'} as="textarea" rows={2} required={accion === 'no_continua'} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          )}
          {accion === 'no_continua' && (
            <label className="mt-2 flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={veto} onChange={(e) => setVeto(e.target.checked)} /> Do not contact again (serious cases only)
            </label>
          )}
          <div className="mt-3 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAccion(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={ocupado}>
              Yes, confirm
            </Button>
          </div>
        </form>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {enProceso && siguiente && (
              <Button disabled={ocupado || Boolean(impide)} onClick={() => setAccion('avanzar')}>
                <Icon name="check" className="h-4 w-4" /> Approve: go to {siguiente.label}
              </Button>
            )}
            {enProceso && !siguiente && puedeActivar && p.user_id && !p.es_docente && (
              <Button disabled={ocupado} onClick={() => setAccion('activar')}>
                <Icon name="teacher" className="h-4 w-4" /> Activate as teacher
              </Button>
            )}
            {!enProceso && (
              <Button disabled={ocupado} onClick={() => mover({ situacion: 'en_proceso' }, 'Back in the process.')}>
                Resume process
              </Button>
            )}
            {enProceso && !p.es_docente && (
              <>
                <Button variant="secondary" onClick={() => setAccion('stand_by')}>
                  Stand by
                </Button>
                <Button variant="ghost" onClick={() => setAccion('no_continua')}>
                  Not continuing
                </Button>
              </>
            )}
            {enProceso && anterior && !p.es_docente && (
              <button type="button" onClick={() => setAccion('volver')} className="ml-auto text-xs text-slate-500 underline-offset-4 hover:underline">
                Made a mistake? Go back to {anterior.label}
              </button>
            )}
          </div>
          {enProceso && siguiente && impide && <p className="mt-2 text-xs text-slate-600">{impide}</p>}
        </>
      )}
    </section>
  )
}

function Feedback({ p, ejecutar, ocupado, servicio }) {
  const [texto, setTexto] = useState(p.feedback ?? '')
  return (
    <Seccion titulo="Feedback for the applicant" nota="They read this when they sign in. Internal reasons and notes are never shown.">
      <div className="mb-2 flex flex-wrap gap-1.5">
        {FRASES.map((f) => (
          <button key={f} type="button" onClick={() => setTexto((t) => `${t.trim()} ${f}`.trim())} className="rounded-full bg-brand-50 px-3 py-1 text-xs text-brand-700 hover:bg-brand-100">
            + {f}
          </button>
        ))}
      </div>
      <Field label="Message" as="textarea" rows={3} maxLength={1500} value={texto} onChange={(e) => setTexto(e.target.value)} />
      <div className="mt-2 flex justify-end">
        <Button variant="secondary" disabled={ocupado || texto.trim() === (p.feedback ?? '')} onClick={() => ejecutar(() => servicio.moverPostulante(p.id, { feedback: texto.trim() }), texto.trim() ? 'Feedback published.' : 'Feedback removed.')}>
          {texto.trim() || !p.feedback ? 'Publish feedback' : 'Remove feedback'}
        </Button>
      </div>
    </Seccion>
  )
}

// Vista previa editable: se ve exactamente lo que se enviará.
function Aviso({ p, origen }) {
  const sugerido = mensajeDe(p, origen)
  const [texto, setTexto] = useState(sugerido)
  const url = enlaceWhatsapp(p.celular, texto)
  if (!sugerido) return null
  return (
    <Seccion titulo="Let them know" nota="Edit the message if you need to, then send it from your WhatsApp.">
      <Field label="WhatsApp message" as="textarea" rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} />
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-full bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700">
          <Icon name="external" className="h-4 w-4" /> Send on WhatsApp
        </a>
      ) : (
        <p className="mt-2 text-sm text-slate-500">There is no valid mobile number.</p>
      )}
    </Seccion>
  )
}

function Historial({ id, version, servicio }) {
  // `version` cambia con cada movimiento para volver a leer el historial.
  const cargar = useCallback(() => (version ? servicio.historialPostulante(id) : Promise.resolve([])), [id, version, servicio])
  const { datos, error } = useCarga(cargar, [])
  if (error) return <p className="mt-4 text-sm text-red-600">Could not load the history: {error}</p>
  if (datos.length === 0) return null
  return (
    <details className="mt-5 text-sm text-slate-600">
      <summary className="cursor-pointer font-semibold text-slate-900">History ({datos.length})</summary>
      <ul className="mt-2 space-y-1.5">
        {datos.map((e) => (
          <li key={e.id}>
            <span className="tabular-nums text-slate-400">{new Date(e.created_at).toLocaleDateString('en-GB', { timeZone: 'America/Lima' })}</span>{' '}
            {SITUACIONES[e.situacion] ?? nombreEtapa(e.etapa)}
            {e.detalle && ` · ${e.detalle}`}
            {e.autor && <span className="text-slate-400"> · {e.autor}</span>}
          </li>
        ))}
      </ul>
    </details>
  )
}

export default function FichaPostulante({ p, origen, servicio, onCambio, onClose, puedeActivar }) {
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
  const copiar = (ruta, ok) => ejecutar(() => navigator.clipboard.writeText(`${origen}${ruta}`), ok)
  const enlaces = [
    ['CV', p.cv_url],
    ['Demo class', p.demo_url],
    ['Availability', p.disponibilidad_url],
  ].filter(([, url]) => url)

  return (
    <Modal wide="xl" title={p.nombre} subtitulo={[p.correo, p.celular].filter(Boolean).join(' · ')} onClose={onClose}>
      {editando ? (
        <FormularioPostulante inicial={p} ocupado={ocupado} onCancelar={() => setEditando(false)} onGuardar={(v) => ejecutar(() => servicio.guardarPostulante(v), 'Saved.')} />
      ) : (
        <>
          <div className="flex flex-wrap items-start gap-4">
            <Avatar nombre={p.nombre} imagen={p.foto} tamano="xl" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-2">
                <Badge color={p.situacion === 'no_continua' ? 'rose' : p.situacion === 'stand_by' ? 'peach' : 'brand'}>{SITUACIONES[p.situacion] ?? nombreEtapa(p.etapa)}</Badge>
                {p.nivel_ingles && <Badge>English {p.nivel_ingles}</Badge>}
                {p.no_recontactar && <Badge color="rose">Do not contact</Badge>}
                {p.tiene_cuenta && <Badge color="brand">{p.es_docente ? 'Teacher' : 'Has an account'}</Badge>}
              </div>
              <p className="mt-2 text-sm text-slate-500">{[p.ciudad, p.anios_experiencia != null && `${p.anios_experiencia} years teaching`, p.formacion].filter(Boolean).join(' · ')}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {enlaces.map(([etiqueta, url]) => (
                  <a key={etiqueta} href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-2 rounded-full bg-brand-50 px-4 text-sm font-semibold text-brand-700 hover:bg-brand-100">
                    <Icon name="link" className="h-4 w-4" /> {etiqueta}
                  </a>
                ))}
              </div>
            </div>
          </div>
          {p.presentacion && <p className="mt-3 text-sm text-slate-700">{p.presentacion}</p>}
          {p.motivo && <p className="mt-3 rounded-xl bg-slate-50 px-4 py-2 text-sm text-slate-700">Internal reason: {p.motivo}</p>}
          {p.notas && <p className="mt-3 whitespace-pre-line text-sm text-slate-600">Team notes: {p.notas}</p>}

          {p.situacion === 'en_proceso' && <Camino p={p} />}
          {aviso && <p role="status" className="mt-4 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white">{aviso}</p>}
          {fallo && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{fallo}</p>}
          {/* La clave reinicia los campos al cambiar de etapa o situación. */}
          <SiguientePaso key={`${p.etapa}-${p.situacion}`} p={p} ejecutar={ejecutar} ocupado={ocupado} servicio={servicio} puedeActivar={puedeActivar} />
          <Aviso key={mensajeDe(p, origen)} p={p} origen={origen} />
          {!p.no_recontactar && <Feedback p={p} ejecutar={ejecutar} ocupado={ocupado} servicio={servicio} />}

          {p.disponibilidad?.length > 0 && (
            <Seccion titulo="Availability" nota={resumenDisponibilidad(aConjunto(p.disponibilidad))}>
              <GrillaDisponibilidad value={aConjunto(p.disponibilidad)} />
            </Seccion>
          )}
          <Historial id={p.id} version={p.updated_at} servicio={servicio} />
          <div className="mt-5 flex flex-wrap gap-2 border-t border-brand-100 pt-3">
            <Button variant="ghost" onClick={() => setEditando(true)}>
              <Icon name="pencil" className="h-4 w-4" /> Edit details
            </Button>
            {origen && p.situacion !== 'no_continua' && (
              <Button variant="ghost" onClick={() => copiar(`/apply/${p.token}`, 'Profile link copied.')}>
                <Icon name="copy" className="h-4 w-4" /> Copy profile link
              </Button>
            )}
          </div>
        </>
      )}
      {editando && fallo && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{fallo}</p>}
    </Modal>
  )
}
