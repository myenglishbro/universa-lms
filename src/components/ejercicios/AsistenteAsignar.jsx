import { useCallback, useState } from 'react'
import { enIngles } from '../../lib/textos'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import Icon from '../ui/Icon'
import Modal from '../ui/Modal'
import EjercicioJugador from './EjercicioJugador'
import useCarga from '../../hooks/useCarga'
import { contextoModulo, ejerciciosPara, numeroUnidad } from '../../lib/asistenteAsignar'
import { nivelDeCiclo } from '../../lib/curriculo'
import { TONOS, compilar, tipoDe } from '../../lib/ejercicios'

const QUE = [
  { id: 'formative', titulo: 'Formative', desc: 'Unit activity. Counts for the grade.' },
  { id: 'assessment', titulo: 'Writing Assessment', desc: 'Exam: one attempt, with a time limit.' },
  { id: 'practica', titulo: 'Practice', desc: 'Does not change any grade.' },
]

function Chip({ activo, onClick, children }) {
  return (
    <button type="button" aria-pressed={activo} onClick={onClick} className={`rounded-full border px-4 py-1.5 text-sm transition ${activo ? 'border-brand-600 bg-brand-600 font-semibold text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-brand-400'}`}>
      {children}
    </button>
  )
}
const Paso = ({ titulo, children }) => (
  <section>
    <h3 className="mb-2 text-sm font-semibold text-slate-900">{titulo}</h3>
    {children}
  </section>
)

// Asignar en pasos: qué (Formative, Assessment o práctica) → módulo (ya elegido el actual) → unidad → ejercicios que le tocan.
export default function AsistenteAsignar({ salonId, servicio, onElegir, onVerTodo, onClose }) {
  const cargar = useCallback(async () => {
    const [opciones, lista] = await Promise.all([servicio.opcionesFormative(salonId), servicio.listarEjercicios()])
    return { opciones, lista }
  }, [servicio, salonId])
  const { datos, error } = useCarga(cargar, null)
  const [que, setQue] = useState('')
  const [moduloId, setModuloId] = useState('')
  const [unidad, setUnidad] = useState('')
  const [ver, setVer] = useState(null)

  const destinos = datos?.opciones.destinos ?? []
  const destino = destinos.find((d) => d.evaluacion_id === moduloId) ?? destinos.find((d) => d.actual) ?? destinos[0]
  const { ciclo, modulo } = contextoModulo(destino, datos?.opciones.nivel_orden)
  const nivel = nivelDeCiclo(ciclo)
  const dondeBusca = ciclo === null ? 'unknown cycle' : `Cycle ${ciclo}${nivel ? ` (${nivel.nombre})` : ''}`
  const listo = que && destino && (que === 'assessment' || unidad)
  const encontrados = listo ? ejerciciosPara(datos.lista, { que, ciclo, modulo, unidad: numeroUnidad(unidad) }) : []

  return (
    <Modal title="Assign to this classroom" onClose={onClose} wide>
      <div className="space-y-5">
        {error ? (
          <p className="text-sm text-red-600">Could not load: {error}</p>
        ) : !datos ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : (
          <>
            <Paso titulo="1. What are you going to assign?">
              <div className="grid gap-2 sm:grid-cols-3">
                {QUE.map((q) => (
                  <button key={q.id} type="button" aria-pressed={que === q.id} onClick={() => setQue(q.id)} className={`rounded-2xl border-2 px-3 py-3 text-left transition ${que === q.id ? 'border-brand-600 bg-brand-50' : 'border-slate-200 hover:border-brand-300'}`}>
                    <span className="block font-semibold text-slate-900">{q.titulo}</span>
                    <span className="block text-xs text-slate-500">{q.desc}</span>
                  </button>
                ))}
              </div>
            </Paso>

            {que && destinos.length === 0 && <p className="rounded-xl bg-peach-50 px-3 py-2 text-sm text-peach-700">This classroom has no modules set up yet. Use “See the whole bank”.</p>}

            {que && destino && (
              <Paso titulo="2. Module">
                <p className="mb-2 text-xs text-slate-500">This classroom is <strong>{dondeBusca}</strong>: only its exercises are shown.</p>
                <div className="flex flex-wrap gap-2">
                  {destinos.map((d) => (
                    <Chip
                      key={d.evaluacion_id}
                      activo={d === destino}
                      onClick={() => {
                        setModuloId(d.evaluacion_id)
                        setUnidad('')
                      }}
                    >
                      {enIngles(d.modulo)}
                      {d.actual ? ' · current' : ''}
                    </Chip>
                  ))}
                </div>
              </Paso>
            )}

            {que && que !== 'assessment' && destino && (
              <Paso titulo="3. Unit">
                <div className="flex flex-wrap gap-2">
                  {destino.unidades.map((u) => (
                    <Chip key={u} activo={u === unidad} onClick={() => setUnidad(u)}>
                      {u}
                    </Chip>
                  ))}
                </div>
              </Paso>
            )}

            {listo && (
              <Paso titulo={`${que === 'assessment' ? '3' : '4'}. Choose the exercise`}>
                {encontrados.length === 0 ? (
                  <p className="rounded-xl bg-peach-50 px-3 py-2 text-sm text-peach-700">
                    There are no exercises for {dondeBusca} · {enIngles(destino.modulo)}
                    {que === 'assessment' ? '' : ` · ${unidad}`} yet. Ask administration to add them, or look in the whole bank.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {encontrados.map((e) => {
                      const t = tipoDe(e.tipo)
                      return (
                        <li key={e.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 p-3">
                          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TONOS[t.tono]}`}>
                            <Icon name={t.icono} className="h-5 w-5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-slate-900">{e.titulo}</span>
                            <Badge>{t.label}</Badge>
                          </span>
                          <Button type="button" variant="ghost" className="px-3" onClick={() => setVer(e)}>
                            View
                          </Button>
                          <Button type="button" onClick={() => onElegir(e, { que, evaluacionId: destino.evaluacion_id, modulo: destino.modulo, unidad: que === 'assessment' ? '' : unidad, opciones: datos.opciones })}>
                            Assign
                          </Button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Paso>
            )}
          </>
        )}
        <div className="border-t border-slate-100 pt-3 text-right">
          <button type="button" onClick={onVerTodo} className="text-sm font-medium text-brand-700 hover:underline">
            See the whole bank
          </button>
        </div>
      </div>

      {ver && (
        <Modal title={ver.titulo} onClose={() => setVer(null)} wide="xl">
          <div className="rounded-2xl bg-canvas p-4 sm:p-6">
            <EjercicioJugador ejercicio={{ id: 'previa', tipo: ver.tipo, titulo: ver.titulo, contenido: compilar(ver.tipo, ver.datos).contenido }} vistaPrevia />
          </div>
        </Modal>
      )}
    </Modal>
  )
}
