import { useMemo, useRef, useState } from 'react'
import Button from '../ui/Button'
import Card from '../ui/Card'
import Icon from '../ui/Icon'
import { listarContactosActivos } from '../../services/salones'
import { matrizSalon } from '../../services/evaluaciones'
import { GRUPOS, enlaceCorreo, enlaceWhatsapp, filasResultado, resumenResultados } from '../../lib/resultadosCiclo'

const ALCANCES = [
  { v: 'pronto', l: 'Ending in 30 days', fn: ({ salon, a }) => salon.estado === 'en_curso' && a.dias !== null && a.dias <= 30 },
  { v: 'finalizados', l: 'Finished', fn: ({ salon }) => salon.estado === 'finalizado' },
]
const TONOS = {
  brand: 'bg-brand-100 text-brand-700 ring-brand-200',
  rose: 'bg-rose-50 text-rose-700 ring-rose-200',
  slate: 'bg-slate-100 text-slate-600 ring-slate-200',
}

// Lee la matriz de cada salón de a cinco a la vez, para no saturar la base.
async function enTandas(items, n, fn, activo) {
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length && activo()) await fn(items[i++])
    }),
  )
}

// Matrices ya leídas (3 minutos): cambiar de grupo o refrescar no vuelve a pedir lo mismo.
const matrices = new Map()
async function leerMatriz(id, forzar) {
  const g = matrices.get(id)
  if (!forzar && g && Date.now() - g.t < 180000) return g.m
  const m = await matrizSalon(id).catch(() => null)
  if (m) matrices.set(id, { t: Date.now(), m })
  return m
}

const Esqueleto = () => (
  <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-100" aria-hidden="true">
    {[0, 1, 2, 3].map((i) => (
      <li key={i} className="flex items-center gap-3 px-4 py-3">
        <div className="flex-1 space-y-2">
          <div className="h-3.5 w-1/3 animate-pulse rounded bg-slate-100" />
          <div className="h-3 w-1/4 animate-pulse rounded bg-slate-100" />
        </div>
        <div className="h-7 w-14 animate-pulse rounded-full bg-slate-100" />
        <div className="h-8 w-24 animate-pulse rounded-full bg-slate-100" />
      </li>
    ))}
  </ul>
)

const botonEnlace = 'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition'

// Quién aprobó y quién no el ciclo de sus salones, con enlaces para escribirles por WhatsApp o correo.
export default function ResultadosCiclo({ filas, onVer }) {
  const [alcance, setAlcance] = useState('pronto')
  const [estado, setEstado] = useState({ fase: 'inicio', hechos: 0, total: 0 })
  const [porSalon, setPorSalon] = useState([])
  const [grupo, setGrupo] = useState('desaprobo')
  const [copiado, setCopiado] = useState('')
  const vuelta = useRef(0) // si cambias de grupo mientras carga, se descarta la carga anterior

  const salones = useMemo(() => filas.filter(ALCANCES.find((x) => x.v === alcance).fn).map((f) => f.salon), [filas, alcance])

  const cargar = async (forzar = false) => {
    const mia = ++vuelta.current
    const activo = () => vuelta.current === mia
    setPorSalon([])
    setEstado({ fase: 'cargando', hechos: 0, total: salones.length })
    try {
      const contactos = await listarContactosActivos(forzar)
      // Un salón sin estudiantes no necesita leer sus notas.
      const conAlumnos = salones.filter((s) => (contactos[s.id] ?? []).length > 0)
      if (!activo()) return
      setEstado({ fase: 'cargando', hechos: 0, total: conAlumnos.length })
      let hechos = 0
      await enTandas(
        conAlumnos,
        5,
        async (salon) => {
          const matriz = await leerMatriz(salon.id, forzar)
          if (!activo()) return
          // Cada salón aparece en cuanto llega, sin esperar al resto.
          setPorSalon((l) => [...l, { salon, sinNotas: !matriz, filas: filasResultado(salon, matriz, contactos[salon.id] ?? []) }])
          setEstado((e) => ({ ...e, hechos: ++hechos }))
        },
        activo,
      )
      if (activo()) setEstado((e) => ({ ...e, fase: 'listo' }))
    } catch (e) {
      if (activo()) setEstado({ fase: 'error', hechos: 0, total: 0, mensaje: e.message })
    }
  }

  const cambiarAlcance = (v) => {
    vuelta.current++
    setAlcance(v)
    setPorSalon([])
    setEstado({ fase: 'inicio', hechos: 0, total: 0 })
  }

  const todas = useMemo(() => porSalon.flatMap((s) => s.filas), [porSalon])
  const cuenta = useMemo(() => resumenResultados(todas), [todas])
  const lista = useMemo(() => todas.filter((f) => f.grupo === grupo).sort((x, y) => x.codigo.localeCompare(y.codigo) || x.nombre.localeCompare(y.nombre)), [todas, grupo])
  const sinLectura = porSalon.filter((s) => s.sinNotas).length
  const cargando = estado.fase === 'cargando'
  const hayDatos = estado.fase === 'cargando' || estado.fase === 'listo'
  const pct = estado.total > 0 ? Math.round((estado.hechos / estado.total) * 100) : 0

  const copiarCorreos = async () => {
    const correos = lista.map((f) => f.correo).filter(Boolean)
    try {
      await navigator.clipboard.writeText(correos.join(', '))
      setCopiado(`${correos.length} emails copied`)
    } catch {
      setCopiado('Could not copy')
    }
    setTimeout(() => setCopiado(''), 2500)
  }

  return (
    <Card className="mb-6 overflow-hidden p-0">
      <div className="flex flex-wrap items-center gap-4 border-b border-brand-100 p-5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-600">
          <Icon name="checksquare" className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Cycle results</p>
          <p className="text-lg font-semibold text-slate-900">Who passed and who did not</p>
          <p className="text-sm text-slate-500">Passing grade is 70/100. Only completed cycles count; partial grades stay pending.</p>
        </div>
        <div role="group" aria-label="Classrooms" className="flex rounded-full bg-slate-100 p-1">
          {ALCANCES.map((x) => (
            <button key={x.v} type="button" aria-pressed={alcance === x.v} onClick={() => cambiarAlcance(x.v)} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${alcance === x.v ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
              {x.l}
            </button>
          ))}
        </div>
        <Button onClick={() => cargar(estado.fase === 'listo')} disabled={cargando || salones.length === 0}>
          {cargando ? 'Reading grades…' : estado.fase === 'listo' ? 'Refresh' : `Load results (${salones.length} ${salones.length === 1 ? 'classroom' : 'classrooms'})`}
        </Button>
      </div>
      {cargando && (
        <div className="px-5 pt-4" role="status" aria-live="polite">
          <div className="mb-1.5 flex justify-between text-xs text-slate-500">
            <span>Reading grades: {estado.hechos} of {estado.total} classrooms</span>
            <span className="font-semibold text-brand-700">{pct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-brand-500 transition-all duration-300" style={{ width: `${Math.max(pct, 4)}%` }} />
          </div>
        </div>
      )}

      {estado.fase === 'error' && <p className="p-5 text-sm text-rose-700">Results could not be loaded: {estado.mensaje}</p>}
      {estado.fase === 'inicio' && salones.length === 0 && <p className="p-5 text-sm text-slate-500">No classrooms in this group.</p>}

      {hayDatos && (
        <div className="p-5">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {Object.entries(GRUPOS).map(([k, g]) => (
              <button key={k} type="button" aria-pressed={grupo === k} onClick={() => setGrupo(k)} className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-inset transition ${TONOS[g.tono]} ${grupo === k ? 'shadow-md ring-2' : 'opacity-70 hover:opacity-100'}`}>
                {g.etiqueta}
                <span className="rounded-full bg-white/70 px-2 text-xs">{cargando && cuenta[k] === 0 ? '…' : cuenta[k]}</span>
              </button>
            ))}
            <span className="ml-auto text-xs text-slate-500" aria-live="polite">{copiado}</span>
            {lista.some((f) => f.correo) && (
              <Button variant="secondary" onClick={copiarCorreos}>
                <Icon name="copy" className="h-4 w-4" /> Copy emails
              </Button>
            )}
          </div>
          {sinLectura > 0 && <p className="mb-3 rounded-xl bg-peach-50 p-3 text-xs text-peach-700">Grades could not be read for {sinLectura} {sinLectura === 1 ? 'classroom' : 'classrooms'}; its students are not listed.</p>}
          {lista.length === 0 ? (
            cargando ? <Esqueleto /> : <p className="py-6 text-center text-sm text-slate-400">Nobody in this group.</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-100">
              {lista.map((f) => {
                const wa = enlaceWhatsapp(f)
                const correo = enlaceCorreo(f)
                return (
                  <li key={`${f.salonId}-${f.alumnoId}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800">{f.nombre}</p>
                      <p className="text-xs text-slate-500">{f.detalle}{f.ciclo != null ? ` · Cycle ${f.ciclo}` : ''}</p>
                    </div>
                    <button type="button" onClick={() => onVer(f.salonId)} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 hover:bg-brand-100 hover:text-brand-700">{f.codigo}</button>
                    <span className={`min-w-14 rounded-full px-2.5 py-1 text-center text-sm font-bold ring-1 ring-inset ${TONOS[GRUPOS[f.grupo].tono]}`}>{f.nota ?? '—'}</span>
                    {wa ? (
                      <a href={wa} target="_blank" rel="noreferrer" className={`${botonEnlace} bg-emerald-600 text-white hover:bg-emerald-700`}><Icon name="phone" className="h-3.5 w-3.5" /> WhatsApp</a>
                    ) : (
                      <span className={`${botonEnlace} bg-slate-50 text-slate-400`} title="No valid phone number">No phone</span>
                    )}
                    {correo ? (
                      <a href={correo} className={`${botonEnlace} border border-brand-200 text-brand-700 hover:bg-brand-50`}><Icon name="mail" className="h-3.5 w-3.5" /> Email</a>
                    ) : (
                      <span className={`${botonEnlace} bg-slate-50 text-slate-400`} title="No email on file">No email</span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </Card>
  )
}
