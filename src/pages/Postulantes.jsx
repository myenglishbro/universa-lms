import { useCallback, useMemo, useState } from 'react'
import FichaPostulante from '../components/postulantes/FichaPostulante'
import FormularioPostulante from '../components/postulantes/FormularioPostulante'
import Avatar from '../components/ui/Avatar'
import Ayuda from '../components/ui/Ayuda'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import { inputClass } from '../components/ui/Field'
import Icon from '../components/ui/Icon'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import useCarga from '../hooks/useCarga'
import { diasEsperando, ETAPAS, nombreEtapa, origenPublico, SITUACIONES, tarea, vistaDe } from '../lib/postulantes'
import * as servicioReal from '../services/postulantes'

const ORIGEN = origenPublico(window.location.origin, import.meta.env.VITE_SITIO_URL)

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
      <FormularioPostulante ocupado={ocupado} onCancelar={onClose} onGuardar={guardar} />
      {fallo && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{fallo}</p>}
    </Modal>
  )
}

export default function Postulantes({ servicio = servicioReal, puedeActivar = false, onActivado }) {
  const cargar = useCallback(() => servicio.listarPostulantes(), [servicio])
  const { datos, cargando, error, recargar } = useCarga(cargar, [])
  const [vista, setVista] = useState('tareas')
  const [busqueda, setBusqueda] = useState('')
  const [abiertoId, setAbiertoId] = useState(null)
  const [nuevo, setNuevo] = useState(false)
  const [copiado, setCopiado] = useState(false)

  const conTarea = useMemo(() => datos.map((p) => ({ ...p, tarea: tarea(p) })), [datos])
  const enCurso = (p) => p.situacion === 'en_proceso' && !p.es_docente
  const grupos = {
    tareas: conTarea.filter((p) => p.tarea.mio),
    esperando: conTarea.filter((p) => enCurso(p) && !p.tarea.mio),
  }
  const delGrupo = (id) => grupos[id] ?? conTarea.filter((p) => vistaDe(p) === id)
  const t = busqueda.trim().toLowerCase()
  // Al buscar se mira en todo, para encontrar también a los descartados.
  const visibles = t ? conTarea.filter((p) => `${p.nombre} ${p.correo ?? ''} ${p.celular ?? ''}`.toLowerCase().includes(t)) : delGrupo(vista)
  const abierto = datos.find((p) => p.id === abiertoId)

  const tarjeta = (id, etiqueta, nota) => (
    <button type="button" aria-pressed={vista === id} onClick={() => setVista(id)} className={`rounded-2xl border p-4 text-left transition ${vista === id ? 'border-brand-600 bg-brand-600 text-white' : 'border-brand-100 bg-white hover:border-brand-500'}`}>
      <span className="block text-3xl font-bold tabular-nums">{delGrupo(id).length}</span>
      <span className="block text-sm font-semibold">{etiqueta}</span>
      <span className={`block text-xs ${vista === id ? 'text-white/70' : 'text-slate-500'}`}>{nota}</span>
    </button>
  )
  const chip = (id, etiqueta) => (
    <button key={id} type="button" aria-pressed={vista === id} onClick={() => setVista(id)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium ${vista === id ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-brand-100 hover:bg-brand-50'}`}>
      {etiqueta} <span className="tabular-nums opacity-70">{delGrupo(id).length}</span>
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
      <Ayuda id="postulantes" titulo="How to follow up">
        <ol className="list-decimal space-y-1 pl-5">
          <li>Start with <strong>To do</strong>: people waiting for your team, the longest wait first.</li>
          <li>Open a person and do what <strong>Your next step</strong> says.</li>
          <li>Press <strong>Approve</strong> to move them on. It always asks you to confirm.</li>
          <li>Send the suggested WhatsApp message, and leave feedback if it helps them.</li>
        </ol>
      </Ayuda>
      <div className="mb-3 grid gap-3 sm:grid-cols-2">
        {tarjeta('tareas', 'To do', 'Your team has to act')}
        {tarjeta('esperando', 'Waiting', 'On the applicant or a scheduled date')}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">By stage</span>
        {ETAPAS.map((e) => chip(e.id, e.label))}
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-slate-200" />
        {Object.entries(SITUACIONES).map(([id, etiqueta]) => chip(id, etiqueta))}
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
          <p className="px-4 py-12 text-center text-sm text-slate-500">{vista === 'tareas' && !t ? 'All caught up: nobody is waiting for your team.' : 'There is nobody in this view.'}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visibles.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => setAbiertoId(p.id)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-brand-50/50">
                  <Avatar nombre={p.nombre} imagen={p.foto} tamano="lg" />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                      {p.nombre}
                      {p.no_recontactar && <Badge color="rose">Do not contact</Badge>}
                    </span>
                    <span className="mt-0.5 block text-sm text-slate-500">
                      {[SITUACIONES[p.situacion] ?? nombreEtapa(p.etapa), p.nivel_ingles, `${diasEsperando(p)} d in this step`].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className={`rounded-full px-3 py-1 text-sm font-semibold ${p.tarea.mio ? 'bg-peach-100 text-peach-700' : 'bg-slate-100 text-slate-600'}`}>{p.tarea.texto}</span>
                  <Icon name="down" className="h-4 w-4 -rotate-90 text-slate-400" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {abierto && (
        <FichaPostulante
          p={abierto}
          origen={ORIGEN}
          puedeActivar={puedeActivar}
          servicio={servicio}
          onCambio={async () => {
            await recargar()
            await onActivado?.()
          }}
          onClose={() => setAbiertoId(null)}
        />
      )}
      {nuevo && <Nuevo servicio={servicio} onCambio={recargar} onClose={() => setNuevo(false)} />}
    </>
  )
}
