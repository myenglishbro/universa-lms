import { useCallback, useState } from 'react'
import Icon from '../ui/Icon'
import Libro from './Libro'
import VentanaGrabacion from '../portal/VentanaGrabacion'
import useCarga from '../../hooks/useCarga'
import { libroDe } from '../../lib/libroSalon'
import { porcentajeAsistencia } from '../../lib/asistencia'
import { formatFecha, textoFin } from '../../lib/salones'
import { clasesSinGrabacion } from '../../lib/subidaRapida'
import { enIngles } from '../../lib/textos'
import * as asistenciaReal from '../../services/asistencia'
import * as ejerciciosReal from '../../services/ejercicios'

const hora = (h) => (h ?? '').slice(0, 5)
const iniciales = (nombre) => nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join('')
const mes = (f) => new Date(`${f}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })

// Superficie común de la portada: vidrio sobre el fondo de la aplicación.
const TARJETA = 'vidrio rounded-3xl'
// Los nombres guardados en MAYÚSCULAS se muestran con mayúscula inicial.
const nombrePropio = (n) => (n === n.toUpperCase() ? n.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : n)

function Panel({ titulo, nota, onVerTodo, children }) {
  return (
    <section className={`${TARJETA} self-start overflow-hidden`}>
      <h2 className="flex items-center justify-between border-b border-white/80 px-6 py-4 text-lg font-bold text-ink">
        <span>
          {titulo}
          {nota && <span className="ml-2 rounded-full bg-brand-100 px-2.5 py-0.5 text-sm font-semibold text-brand-700">{nota}</span>}
        </span>
        <button type="button" onClick={onVerTodo} className="min-h-10 rounded-full px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50">
          See all
        </button>
      </h2>
      {children}
    </section>
  )
}
const Vacio = ({ children }) => <p className="px-5 py-10 text-center text-base text-slate-600">{children}</p>

// Tarjeta de un dato: icono, nombre y el valor en grande.
function Dato({ icono, tono, titulo, valor, detalle, onClick, children }) {
  const Raiz = onClick ? 'button' : 'div'
  return (
    <Raiz type={onClick ? 'button' : undefined} onClick={onClick} title={onClick ? 'Open calendar' : undefined} className={`${TARJETA} flex flex-col p-5 text-left ${onClick ? 'transition hover:-translate-y-0.5' : ''}`}>
      <span className="flex items-center gap-3 text-base font-semibold text-slate-600">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${tono}`}>
          <Icon name={icono} className="h-5 w-5" />
        </span>
        {titulo}
      </span>
      <span className="mt-4 block text-2xl font-extrabold leading-tight tracking-tight tabular-nums text-ink xl:text-3xl">{valor}</span>
      {detalle && <span className="mt-1 block text-sm text-slate-600">{detalle}</span>}
      {children}
    </Raiz>
  )
}

// Ruta del curso en una franja: hecho (✓), actual resaltado y por venir. Las unidades del actual se ven; las demás, al pasar el cursor.
export function LineaModulos({ modulos, actual }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-4 gap-y-3 px-6 py-4">
      {modulos.map((m, i) => {
        const hecho = actual >= 0 && i < actual
        const ahora = i === actual
        const unidades = m.unidades.join(' · ').replace(/ · Unit /g, ', ')
        return (
          <li key={m.evaluacion_id} aria-current={ahora ? 'step' : undefined} title={`${unidades} · ${ahora ? 'In progress' : hecho ? 'Done' : 'Upcoming'}`} className={`flex items-center gap-3 ${i < modulos.length - 1 ? 'sm:flex-1' : ''}`}>
            <span className="flex items-center gap-2 whitespace-nowrap">
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${hecho || ahora ? 'bg-brand-600 text-white' : 'border border-brand-100 text-slate-400'} ${ahora ? 'ring-4 ring-brand-100' : ''}`}>
                {hecho ? <Icon name="check" className="h-4 w-4" /> : i + 1}
              </span>
              <span className={`text-base ${ahora ? 'font-bold text-ink' : hecho ? 'font-medium text-ink' : 'text-slate-400'}`}>{m.modulo}</span>
              {ahora && <span className="text-sm text-slate-600">{unidades}</span>}
            </span>
            {i < modulos.length - 1 && <span aria-hidden="true" className={`hidden h-0.5 min-w-4 flex-1 rounded-full sm:block ${hecho ? 'bg-brand-600' : 'bg-brand-100'}`} />}
          </li>
        )
      })}
    </ol>
  )
}

// Portada del salón: avance por módulos, próxima clase y fin; debajo, las clases que piden atención y los estudiantes con su asistencia.
// Todo es extra: si una consulta falla, la portada muestra el resto.
export default function PortadaSalon({ salon, fin, avance, onIr, puedeEditar = false, asistencia = asistenciaReal, ejercicios = ejerciciosReal }) {
  const [hoy] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' }))
  const cargarModulos = useCallback(() => ejercicios.opcionesFormative(salon.id).catch(() => null), [ejercicios, salon.id])
  const cargarClases = useCallback(() => asistencia.clasesDelSalon(salon.id), [asistencia, salon.id])
  const cargarGrabadas = useCallback(() => asistencia.clasesConGrabacion(salon.id).then((x) => new Set(x)).catch(() => null), [asistencia, salon.id])
  const cargarAlumnos = useCallback(() => asistencia.resumenDelSalon(salon.id), [asistencia, salon.id])
  const opciones = useCarga(cargarModulos, null)
  const clases = useCarga(cargarClases, null)
  const grabadas = useCarga(cargarGrabadas, null)
  const alumnos = useCarga(cargarAlumnos, null)
  const [rapida, setRapida] = useState(null)

  const lista = clases.datos ?? []
  const proxima = lista.find((c) => c.estado_registro === 'proxima')
  const sinGrabacion = (c) => grabadas.datos != null && c.fecha < hoy && !grabadas.datos.has(c.sesion_id)
  const atender = lista.filter((c) => c.estado_registro === 'pendiente' || sinGrabacion(c)).reverse().slice(0, 4)
  const modulos = (opciones.datos?.destinos ?? []).map((m) => ({ ...m, modulo: enIngles(m.modulo) }))
  const pendientes = clasesSinGrabacion(lista, grabadas.datos, hoy)
  const puedeSubir = new Set(puedeEditar ? pendientes.map((c) => c.sesion_id) : [])
  const actual = modulos.findIndex((m) => m.actual)
  const libro = libroDe(modulos, opciones.datos?.nivel_orden, salon.cicloDesde)
  const matriculados = (alumnos.datos ?? []).filter((a) => a.matriculado)

  return (
    <div className="space-y-6">
      {rapida && <VentanaGrabacion salonId={salon.id} pendientes={pendientes} sesionInicial={rapida} onClose={() => setRapida(null)} onCambio={grabadas.recargar} />}
      <div className={`grid gap-4 sm:grid-cols-2 ${libro ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
        {libro && (
          <div className={`${TARJETA} flex items-center bg-gradient-to-br p-5`}>
            <Libro libro={libro} grande />
          </div>
        )}
        <Dato icono="chart" tono="bg-brand-100 text-brand-700" titulo="Course progress" valor={avance.pct == null ? '—' : `${Math.round(avance.pct)}%`} detalle={avance.texto} onClick={() => onIr('calendario')}>
          <span className="mt-auto block pt-3">
            <span className="block h-3 overflow-hidden rounded-full bg-brand-100">
              <span className="block h-full rounded-full bg-gradient-to-r from-brand-700 via-brand-500 to-sky-400" style={{ width: `${Math.min(Math.max(avance.pct ?? 0, 0), 100)}%` }} />
            </span>
          </span>
        </Dato>
        <Dato icono="calendar" tono="bg-sky-100 text-sky-700" titulo="Next class" valor={proxima ? (proxima.fecha === hoy ? 'Today' : formatFecha(proxima.fecha)) : '—'} detalle={proxima ? hora(proxima.hora_inicio) : ''} />
        <Dato icono="clock" tono="bg-peach-100 text-peach-700" titulo="Estimated end" valor={formatFecha(fin)} detalle={salon.estado === 'en_curso' && salon.fechaFin ? textoFin(salon) : ''} />
      </div>
      {modulos.length > 0 && (
        <section className={TARJETA}>
          <LineaModulos modulos={modulos} actual={actual} />
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
        <Panel titulo="Classes that need attention" onVerTodo={() => onIr('asistencia')}>
          {clases.error ? (
            <Vacio>Could not load the classes.</Vacio>
          ) : !clases.datos ? (
            <Vacio>Loading…</Vacio>
          ) : atender.length === 0 ? (
            <Vacio>All classes are up to date.</Vacio>
          ) : (
            <ul className="divide-y divide-white/70">
              {atender.map((c) => {
                const pendiente = c.estado_registro === 'pendiente'
                return (
                  <li key={c.sesion_id} className="group flex flex-wrap items-center gap-x-4 gap-y-3 px-6 py-4 transition-colors hover:bg-white/60">
                    <span className="w-16 shrink-0 rounded-2xl bg-brand-50 py-2 text-center text-xs font-bold uppercase text-brand-700 shadow-sm">
                      {mes(c.fecha)}
                      <span className="block text-2xl leading-7 text-ink">{c.fecha.slice(8)}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-lg font-bold">Class {c.numero}</span>
                      <span className="block text-sm text-slate-600">
                        {hora(c.hora_inicio)}–{hora(c.hora_fin)}
                      </span>
                    </span>
                    <span className="flex items-center gap-2 rounded-full bg-peach-50 px-3 py-1 text-sm font-semibold text-peach-700">
                      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${pendiente ? 'bg-peach-500' : 'bg-slate-300'}`} />
                      {[pendiente && 'No attendance', puedeSubir.has(c.sesion_id) && 'No recording'].filter(Boolean).join(' · ')}
                    </span>
                    <span className="flex w-full flex-wrap justify-end gap-2 sm:w-auto">
                      <button type="button" onClick={() => onIr('asistencia')} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-brand-50 px-5 text-base font-semibold text-brand-700 hover:bg-brand-100 sm:flex-none">
                        <Icon name="checksquare" className="h-4 w-4" /> {pendiente ? 'Record' : 'Review'}
                      </button>
                      {puedeSubir.has(c.sesion_id) && (
                        <button type="button" onClick={() => setRapida(c.sesion_id)} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-brand-600 px-5 text-base font-semibold text-white hover:bg-brand-700 sm:flex-none">
                          <Icon name="camera" className="h-4 w-4" /> Upload recording
                        </button>
                      )}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>

        <Panel titulo="Students" nota={matriculados.length > 0 ? `${matriculados.length} of ${salon.capacidad}` : ''} onVerTodo={() => onIr('estudiantes')}>
          {alumnos.error ? (
            <Vacio>Could not load the students.</Vacio>
          ) : !alumnos.datos ? (
            <Vacio>Loading…</Vacio>
          ) : matriculados.length === 0 ? (
            <Vacio>No students enrolled yet.</Vacio>
          ) : (
            <ul className="divide-y divide-white/70">
              {matriculados.slice(0, 6).map((a) => {
                const pct = porcentajeAsistencia({ presente: a.presentes, tardanza: a.tardanzas, ausente: a.ausentes })
                return (
                  <li key={a.alumno_id} className="flex items-center gap-3 px-6 py-3.5 transition-colors hover:bg-white/60">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">{iniciales(a.nombre)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-semibold" title={nombrePropio(a.nombre)}>{nombrePropio(a.nombre)}</span>
                      <span className="block text-sm text-slate-600">{pct == null ? 'No attendance yet' : 'Attendance'}</span>
                    </span>
                    <span className="w-20 shrink-0 text-right">
                      <span className={`block text-lg font-bold tabular-nums ${pct != null && pct < 75 ? 'text-peach-700' : 'text-ink'}`}>{pct == null ? '—' : `${pct}%`}</span>
                      {/* Por debajo de 75 % se acerca al límite de inasistencias. */}
                      <span className="mt-1 block h-2 overflow-hidden rounded-full bg-brand-50">
                        <span className={`block h-full rounded-full ${pct != null && pct < 75 ? 'bg-peach-500' : 'bg-emerald-500'}`} style={{ width: `${pct ?? 0}%` }} />
                      </span>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
