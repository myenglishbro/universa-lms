import { useState } from 'react'
import Icon from '../ui/Icon'
import SalonesCards from './SalonesCards'
import Libro from './Libro'
import { PROGRAMA } from '../../lib/curriculo'
import { nivelEnIngles } from '../../lib/textos'
import { SIN_NIVEL, estados } from '../../lib/salones'
import { coloresDeNiveles } from '../../lib/coloresNivel'

const ORDEN_ESTADO = { en_curso: 0, pendiente: 1, finalizado: 2 }
const PUNTO = { en_curso: 'bg-emerald-500', pendiente: 'bg-amber-400', finalizado: 'bg-slate-300' }

const conPendientes = (s) => (s.progreso?.porRegistrar ?? 0) > 0 || (s.pendientes?.sinGrabacion ?? 0) > 0

// Salones agrupados por nivel académico: una tarjeta por nivel con su libro; al tocarla, sus salones aparecen debajo y, dentro,
// van primero los que están en curso, luego los pendientes y al final los finalizados.
// `abrirTodo`: se fuerza a mostrar todo abierto (p. ej. al elegir un nivel o buscar).
export default function SalonesAgrupados({ salones, niveles, puedeEditar, abrirTodo = false, onVer, onEditar }) {
  const [abiertos, setAbiertos] = useState(() => new Set())
  const colorDe = coloresDeNiveles(niveles)
  const grupos = [
    ...niveles.map((n) => ({ id: n.id, nombre: nivelEnIngles(n.nombre), libro: PROGRAMA[n.orden - 1]?.libro ?? null, lista: salones.filter((s) => s.nivelId === n.id) })),
    { id: SIN_NIVEL, nombre: 'No level assigned', lista: salones.filter((s) => !s.nivelId) },
  ].filter((g) => g.lista.length > 0)

  const estaAbierto = (id) => abrirTodo || grupos.length === 1 || abiertos.has(id)
  const alternar = (id) =>
    setAbiertos((prev) => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const todosAbiertos = grupos.every((g) => estaAbierto(g.id))

  const conTarjetas = !abrirTodo && grupos.length > 1
  const pastillas = (g) => {
    const nPend = g.lista.filter(conPendientes).length
    return (
      <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-700">
        {estados.map((e) => {
          const n = g.lista.filter((s) => s.estado === e.value).length
          return (
            n > 0 && (
              <span key={e.value} className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 ring-1 ring-inset ring-slate-200">
                <span className={`h-2.5 w-2.5 rounded-full ${PUNTO[e.value]}`} /> {n} {e.label.toLowerCase()}
              </span>
            )
          )
        })}
        {nPend > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-peach-50 px-3 py-1 text-peach-700 ring-1 ring-inset ring-peach-200">
            <Icon name="alert" className="h-4 w-4" /> {nPend} with pending items
          </span>
        )}
      </span>
    )
  }

  return (
    <div>
      {conTarjetas && (
        <>
          <div className="flex items-center justify-between gap-2 px-4 pt-4">
            <p className="text-base font-bold text-ink">Choose a level</p>
            <button
              type="button"
              onClick={() => setAbiertos(todosAbiertos ? new Set() : new Set(grupos.map((g) => g.id)))}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-base font-semibold text-brand-700 hover:bg-brand-50"
            >
              <Icon name={todosAbiertos ? 'up' : 'down'} className="h-4 w-4" /> {todosAbiertos ? 'Collapse all' : 'Expand all'}
            </button>
          </div>
          <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
            {grupos.map((g) => {
              const abierto = estaAbierto(g.id)
              const col = colorDe(g.id)
              return (
                <button
                  key={g.id}
                  type="button"
                  aria-expanded={abierto}
                  aria-controls={`nivel-${g.id}`}
                  onClick={() => alternar(g.id)}
                  className={`flex flex-col items-start gap-4 rounded-3xl border-2 p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${abierto ? `border-brand-500 ${col.fondo}` : 'border-slate-100 bg-white'}`}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className={`text-xl font-extrabold ${col.titulo}`}>{g.nombre}</span>
                    <Icon name="down" className={`h-6 w-6 shrink-0 text-slate-500 transition-transform ${abierto ? 'rotate-180' : ''}`} />
                  </span>
                  {g.libro && <Libro libro={{ titulo: g.libro }} />}
                  <span className="text-3xl font-extrabold leading-none tabular-nums text-ink">
                    {g.lista.length} <span className="text-base font-semibold text-slate-600">{g.lista.length === 1 ? 'classroom' : 'classrooms'}</span>
                  </span>
                  {pastillas(g)}
                </button>
              )
            })}
          </div>
        </>
      )}

      <div className="space-y-4 p-4 empty:hidden">
        {grupos
          .filter((g) => estaAbierto(g.id))
          .map((g) => {
            const ordenados = [...g.lista].sort((a, b) => ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado] || a.nombre.localeCompare(b.nombre))
            const col = colorDe(g.id)
            return (
              <section key={g.id} id={`nivel-${g.id}`} aria-label={`Level ${g.nombre}`} className={`overflow-hidden rounded-3xl border bg-white ${col.borde}`}>
                <div className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 ${col.fondo}`}>
                  <h3 className={`text-lg font-extrabold ${col.titulo}`}>
                    {g.nombre} <span className="text-base font-semibold text-slate-600">· {g.lista.length}</span>
                  </h3>
                  {!conTarjetas && pastillas(g)}
                </div>
                <SalonesCards salones={ordenados} colorDe={colorDe} puedeEditar={puedeEditar} onVer={onVer} onEditar={onEditar} />
              </section>
            )
          })}
      </div>
    </div>
  )
}
