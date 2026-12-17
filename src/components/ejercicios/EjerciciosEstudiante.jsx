import { useCallback, useState } from 'react'
import Badge from '../ui/Badge'
import Icon from '../ui/Icon'
import EjercicioJugador from './EjercicioJugador'
import ExamenWriting from './ExamenWriting'
import MiFormative from './MiFormative'
import useCarga from '../../hooks/useCarga'
import { TONOS, esExamen, fmtPuntaje, tipoDe } from '../../lib/ejercicios'
import { etiquetaFormative } from '../../lib/formativeBanco'
import { formatFecha } from '../../lib/salones'
import * as servicioReal from '../../services/ejercicios'

function Estado({ a }) {
  const e = a.entrega
  if (!e) return <Badge color="peach">To do</Badge>
  if (e.estado === 'pendiente') return <Badge color="slate">Submitted · under review</Badge>
  // En el examen la nota la publica el docente en «My grades»: aquí solo se ve que ya se revisó.
  if (a.examen) return <Badge color="brand">Reviewed · grade in “My grades”</Badge>
  // En una actividad oficial este es el resultado del ejercicio; la nota de la unidad se calcula sola con los 5 elementos.
  return <Badge color="brand">{a.formative ? 'Result' : 'Grade'} {fmtPuntaje(e.puntaje)}</Badge>
}

// Pestaña «Ejercicios» del estudiante: lo asignado, para resolver y ver su resultado.
export default function EjerciciosEstudiante({ salonId, servicio = servicioReal }) {
  const cargar = useCallback(() => servicio.misEjercicios(salonId), [servicio, salonId])
  const { datos: lista, cargando, error, recargar } = useCarga(cargar, [])
  const [abierto, setAbierto] = useState(null)

  const actual = lista.find((a) => a.id === abierto)
  if (actual) {
    const t = tipoDe(actual.tipo)
    return (
      <>
        <button
          onClick={() => {
            setAbierto(null)
            recargar()
          }}
          className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700"
        >
          <Icon name="back" className="h-4 w-4" /> My exercises
        </button>
        <div className="mb-5 flex items-center gap-3">
          <span className={`flex h-12 w-12 items-center justify-center rounded-xl ${TONOS[t.tono]}`}>
            <Icon name={t.icono} className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-2xl font-bold text-brand-800">{actual.titulo}</h2>
            <p className="text-sm text-slate-500">
              {esExamen(actual.contenido) ? 'Writing Assessment · exam' : t.label}
              {actual.fecha_limite && ` · due ${formatFecha(actual.fecha_limite)}`}
            </p>
            <p className={`text-sm font-medium ${actual.formative ? 'text-brand-700' : 'text-slate-400'}`}>{etiquetaFormative(actual.formative)}</p>
            {actual.formative && <p className="text-xs text-slate-500">Counts toward your Formative: it is added to your progress automatically. When you complete the 5 elements of the unit, the grade appears in “My grades”.</p>}
          </div>
        </div>
        {esExamen(actual.contenido) ? (
          <ExamenWriting key={actual.id} ejercicio={actual} entrega={actual.entrega} servicio={servicio} onEnviado={(respuestas) => servicio.entregarEjercicio(actual.id, respuestas)} />
        ) : (
          <EjercicioJugador
            key={actual.id}
            ejercicio={actual}
            entrega={actual.entrega}
            onEnviado={(respuestas, audio) =>
              servicio.entregarEjercicio(actual.id, respuestas, audio)
            }
          />
        )}
      </>
    )
  }

  if (cargando) return <p className="py-10 text-center text-sm text-slate-500">Loading your exercises…</p>
  if (error) return <p className="text-sm text-red-600">Could not load your exercises: {error}</p>
  if (lista.length === 0)
    return (
      <div className="rounded-2xl border border-dashed border-brand-200 bg-white px-6 py-12 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-100 text-brand-600">
          <Icon name="pen" className="h-7 w-7" />
        </span>
        <p className="mt-4 text-base font-semibold text-slate-900">You have no exercises yet</p>
        <p className="mt-1 text-sm text-slate-500">When your teacher assigns one, it will appear here.</p>
      </div>
    )

  const porHacer = lista.filter((a) => !a.entrega)
  const entregados = lista.filter((a) => a.entrega)
  // Primero lo que hay que hacer; las notas del Formative van al final.
  return (
    <div className="space-y-8">
      <Grupo icono="pen" titulo="To do" cuenta={porHacer.length}>
        {porHacer.length === 0 ? (
          <p className="flex items-center gap-2 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50 px-4 py-4 text-sm font-medium text-emerald-800">
            <Icon name="check" className="h-5 w-5" /> You are up to date with your exercises!
          </p>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {porHacer.map((a) => (
              <Tarjeta key={a.id} a={a} onAbrir={setAbierto} />
            ))}
          </div>
        )}
      </Grupo>
      {entregados.length > 0 && (
        <Grupo icono="check" titulo="Completed" cuenta={entregados.length}>
          <div className="grid gap-3 lg:grid-cols-2">
            {entregados.map((a) => (
              <Tarjeta key={a.id} a={a} onAbrir={setAbierto} />
            ))}
          </div>
        </Grupo>
      )}
      <MiFormative salonId={salonId} servicio={servicio} />
    </div>
  )
}

function Grupo({ icono, titulo, cuenta, children }) {
  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
          <Icon name={icono} className="h-4 w-4" />
        </span>
        {titulo}
        <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-700">{cuenta}</span>
      </h2>
      {children}
    </section>
  )
}

function Tarjeta({ a, onAbrir }) {
  const t = tipoDe(a.tipo)
  const pendiente = !a.entrega
  return (
    <button type="button" onClick={() => onAbrir(a.id)} className={`group flex items-center gap-4 rounded-2xl border p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${pendiente ? 'border-brand-300 bg-white' : 'border-slate-200 bg-white/70'}`}>
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${TONOS[t.tono]}`}>
        <Icon name={t.icono} className="h-6 w-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-semibold text-slate-900">{a.titulo}</span>
        <span className="block text-xs text-slate-500">
          {t.label}
          {a.fecha_limite && ` · until ${formatFecha(a.fecha_limite)}`}
        </span>
        <span className={`block truncate text-xs font-medium ${a.formative ? 'text-brand-700' : 'text-slate-400'}`}>{etiquetaFormative(a.formative)}</span>
      </span>
      {pendiente ? (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-600 px-4 py-2 text-xs font-semibold text-white group-hover:bg-brand-900">
          <Icon name="play" className="h-3.5 w-3.5" /> Start
        </span>
      ) : (
        <span className="shrink-0">
          <Estado a={a} />
        </span>
      )}
    </button>
  )
}
