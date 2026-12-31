import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { enIngles } from '../../lib/textos'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import Card from '../ui/Card'
import Icon from '../ui/Icon'
import useCarga from '../../hooks/useCarga'
import { ESTADOS_CELDA, NOTA_MINIMA, agruparPorCiclo, clasificarNota, fmtNota, notaBaja, notaSobreEvaluado, textoCelda } from '../../lib/evaluaciones'
import { borradorDe } from '../../lib/borradorReporte'
import { claveSim, editableSim, notaNecesaria, origenSim, simularAlumno } from '../../lib/simulacion'
import { descargarInforme } from '../../lib/informeNotas'
import InformeDialogo from './InformeDialogo'
import MisHabilidades from './MisHabilidades'
import Modal from '../ui/Modal'
import * as servicioReal from '../../services/evaluaciones'
import CeldaNota from './CeldaNota'
import { NivelMcerContext } from './CriteriosRubrica'
import ConfirmarPublicar from './ConfirmarPublicar'
import FormativeModal from './FormativeModal'
import ParticipacionModal from './ParticipacionModal'

// Anchos de las columnas fijas (px): solo Componente y Peso quedan pegadas a la izquierda al desplazar.
const W = { comp: 208, peso: 56 }
const ALTO_CAB = 76
const fija = (k, bg, extra = '') => ({
  style: { left: k === 'peso' ? W.comp : 0, width: W[k], minWidth: W[k] },
  className: `sticky z-10 border-b border-slate-100 ${bg} px-3 py-2 text-left align-middle text-sm ${extra}`,
})

// Aspecto de cada estado de una celda: punto de color + fondo suave. Se entiende de un vistazo sin leer la leyenda.
const UI_ESTADO = {
  publicada: { caja: 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100', punto: 'bg-emerald-500', glifo: '✓' },
  borrador: { caja: 'bg-amber-50 text-amber-900 hover:bg-amber-100', punto: 'bg-amber-400', glifo: '✎' },
  listo: { caja: 'bg-amber-50 text-amber-900 hover:bg-amber-100', punto: 'bg-amber-400', glifo: '✎' },
  parcial: { caja: 'bg-sky-50 text-sky-900 hover:bg-sky-100', punto: 'bg-sky-400', glifo: '…' },
  en_curso: { caja: 'bg-sky-50 text-sky-900 hover:bg-sky-100', punto: 'bg-sky-400', glifo: '…' },
  sin_nota: { caja: 'bg-slate-50/70 text-slate-300 hover:bg-brand-50 hover:text-brand-600', punto: '' },
  sin_clases: { caja: 'bg-slate-50 text-slate-300 hover:bg-slate-100', punto: '' },
}
const uiEstado = (celda) => UI_ESTADO[celda?.estado ?? 'sin_nota'] ?? UI_ESTADO.sin_nota
const pendiente = (celda) => celda?.estado !== 'publicada'

const iniciales = (nombre = '') =>
  nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('')
const nombreCorto = (nombre = '') => {
  const p = nombre.split(/\s+/).filter(Boolean)
  return p.length > 2 ? `${p[0]} ${p[p.length > 3 ? 2 : 1]}` : nombre
}
const pesoTxt = (n) => (Number(n) > 0 ? fmtNota(n) : '')

// Una celda: nota grande, detalle pequeño (avance o aporte) y punto de estado. Clic para abrir la ficha.
function BotonCelda({ celda, evaluacion, alumno, onAbrir }) {
  const est = ESTADOS_CELDA[celda?.estado ?? 'sin_nota']
  const ui = uiEstado(celda)
  const vacia = !celda || celda.estado === 'sin_nota' || celda.estado === 'sin_clases'
  const detalle =
    celda?.tipo === 'formative'
      ? celda.provisional
        ? `${celda.unidades_registradas}/${celda.unidades_total} unid.${celda.participacion?.aplica ? ` · ${celda.participacion.cumplidas}/${celda.participacion.registradas} cl.` : ''}`
        : ''
      : celda?.tipo === 'participacion' && celda.total > 0 && celda.registradas > 0 && celda.puntaje != null
        ? `${celda.cumplidas}/${celda.total} classes`
        : celda?.tipo !== 'participacion' && celda?.unidades_total > 1 && celda.puntaje != null
          ? `${celda.unidades_registradas}/${celda.unidades_total} units`
          : ''
  const aporte = celda?.aporte != null ? `adds ${fmtNota(celda.aporte)}` : ''
  // Nota publicada por debajo del mínimo: se ve en rojo sin abrir la ficha.
  const baja = celda?.estado === 'publicada' && celda.puntaje != null && notaBaja(celda.puntaje)
  return (
    <button
      type="button"
      onClick={() => onAbrir(evaluacion, alumno)}
      aria-label={`${evaluacion.nombre} for ${alumno.nombre}`}
      title={`${est.texto} — click to ${vacia ? 'grade' : 'open'}`}
      className={`group relative flex min-h-14 w-full flex-col items-center justify-center rounded-lg px-2 py-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${ui.caja}`}
    >
      {ui.glifo && (
        <span aria-hidden className="absolute right-1.5 top-1 text-[11px] font-bold leading-none opacity-70">
          {ui.glifo}
        </span>
      )}
      {vacia ? (
        <>
          <span className="text-base leading-tight group-hover:hidden">—</span>
          <Icon name="plus" className="hidden h-4 w-4 group-hover:block" />
        </>
      ) : (
        <>
          <span className={`text-base font-semibold leading-tight ${baja ? 'text-rose-700' : ''}`}>{textoCelda(celda)}</span>
          {(detalle || aporte) && <span className="text-[11px] font-normal leading-tight opacity-75">{[detalle, aporte].filter(Boolean).join(' · ')}</span>}
        </>
      )}
    </button>
  )
}

// Celda en modo simulación: lo publicado se ve fijo; el resto admite una nota de prueba (0–100) que nunca se guarda.
function CeldaSim({ celda, evaluacion, alumno, valor, onValor }) {
  if (!editableSim(celda)) {
    const publicada = celda?.estado === 'publicada'
    return (
      <div title={publicada ? 'Published: this grade is official' : 'No classes assigned'} className={`flex min-h-14 w-full flex-col items-center justify-center rounded-lg px-2 py-1 ${publicada ? 'bg-emerald-50 text-emerald-900' : 'bg-slate-50 text-slate-300'}`}>
        <span className="text-base font-semibold leading-tight">{publicada ? textoCelda(celda) : '—'}</span>
        {publicada && <span className="text-[10px] font-normal leading-tight opacity-70">official</span>}
      </div>
    )
  }
  const origen = origenSim(celda, valor)
  const borrador = origen === 'borrador'
  return (
    <label className={`flex min-h-14 w-full flex-col items-center justify-center rounded-lg px-2 py-1 ring-1 transition-colors focus-within:ring-2 focus-within:ring-violet-500 ${origen === 'escrita' ? 'bg-violet-50 ring-violet-300' : borrador ? 'bg-amber-50 ring-amber-200' : 'bg-white ring-slate-200'}`}>
      <span className="sr-only">{`Test grade for ${evaluacion.nombre}, ${alumno.nombre}`}</span>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        max={100}
        step="any"
        value={valor ?? ''}
        placeholder={borrador || celda?.estado === 'publicada' ? fmtNota(celda.puntaje) : '—'}
        onChange={(e) => onValor(e.target.value)}
        className="w-16 bg-transparent text-center text-base font-semibold text-violet-900 placeholder:text-amber-700/70 focus:outline-none"
      />
      <span className="text-[10px] font-normal leading-tight text-slate-400">{origen === 'escrita' ? 'test' : borrador ? 'draft' : origen === 'real' ? 'published 0' : 'type a grade'}</span>
    </label>
  )
}

const Marca = ({ children, tono }) => (
  <span className={`ml-1 rounded px-1 text-[10px] font-medium ${tono === 'rose' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>{children}</span>
)

// Aviso de nota por debajo del mínimo (70): se ve en la matriz sin abrir la ficha.
const Baja = () => (
  <span title={`Below ${NOTA_MINIMA}`} className="ml-1 inline-flex items-center rounded bg-rose-600 px-1.5 text-[10px] font-bold uppercase text-white">
    ▼ Below {NOTA_MINIMA}
  </span>
)

// Subtotal de un módulo (solo notas publicadas): puntos acumulados arriba, nota sobre lo evaluado abajo.
function SubtotalModulo({ r }) {
  if (!r || r.sin_plantilla || !(r.peso_evaluado > 0)) return <span className="text-slate-300">—</span>
  return (
    <span title={r.remedial ? `Remedial (original: ${fmtNota(r.puntos_original)} points)` : undefined}>
      <span className="font-semibold">
        {fmtNota(r.puntos)} / {fmtNota(r.peso_total)}
      </span>
      <span className="block text-[10px] font-normal text-slate-500">
        grade {fmtNota(r.nota)}
        {r.remedial && <Marca tono="rose">Remedial</Marca>}
        {r.parcial && <Marca>partial</Marca>}
      </span>
    </span>
  )
}

function SubtotalAgregado({ r }) {
  if (!r || !(Number(r.escala_evaluada) > 0)) return <span className="text-slate-300">—</span>
  return (
    <span>
      <span className="font-semibold">
        {fmtNota(r.puntos)} / {fmtNota(r.escala)}
      </span>
      <span className="block text-[10px] font-normal opacity-70">
        grade {fmtNota(notaSobreEvaluado(r))}
        {r.remedial && <Marca tono="rose">Remedial</Marca>}
        {r.parcial && <Marca>partial</Marca>}
      </span>
    </span>
  )
}

// Cuenta las celdas por estado (sin_clases no cuenta: no aplica).
function contar(modulos, alumnos) {
  const n = { publicada: 0, borrador: 0, progreso: 0, sin: 0 }
  for (const m of modulos)
    for (const ev of m.evaluaciones)
      for (const a of alumnos) {
        const e = a.celdas[ev.id]?.estado ?? 'sin_nota'
        if (e === 'sin_clases') continue
        if (e === 'publicada') n.publicada++
        else if (e === 'borrador' || e === 'listo') n.borrador++
        else if (e === 'parcial' || e === 'en_curso') n.progreso++
        else n.sin++
      }
  return n
}

// Resumen del módulo elegido: cuántas notas hay en cada estado. Sirve también de leyenda de colores.
function Resumen({ n, listos, onPublicar }) {
  const items = [
    ['bg-emerald-500', n.publicada, 'published'],
    ['bg-amber-400', n.borrador, 'ready to publish'],
    ['bg-sky-400', n.progreso, 'in progress'],
    ['bg-slate-300', n.sin, 'not recorded'],
  ]
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {items.map(([c, cant, t]) => (
        <span key={t} className={`inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200 ${cant === 0 ? 'opacity-50' : ''}`}>
          <span className={`h-2 w-2 rounded-full ${c}`} />
          <strong className="text-slate-900">{cant}</strong>
          <span className="text-slate-500">{t}</span>
        </span>
      ))}
      {listos > 0 && (
        <button type="button" onClick={onPublicar} className="inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-3 py-1 font-semibold text-white transition hover:bg-brand-700">
          Publish {listos} ready
        </button>
      )}
      <span className="text-slate-400">Subtotals count published grades only.</span>
    </div>
  )
}

// Un módulo a la vez (el que toca por defecto) con su avance; «All modules» devuelve la vista completa.
function SelectorModulo({ modulos, alumnos, valor, onCambio }) {
  const avance = (m) => {
    let pub = 0
    let total = 0
    let borr = 0
    for (const ev of m.evaluaciones)
      for (const a of alumnos) {
        const e = a.celdas[ev.id]?.estado
        if (e === 'sin_clases') continue
        total++
        if (e === 'publicada') pub++
        else if (e === 'borrador' || e === 'listo') borr++
      }
    return { pub, total, borr }
  }
  const lista = [...modulos].sort((x, y) => x.orden - y.orden)
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Module">
      {lista.map((m) => {
        const v = avance(m)
        const on = valor === m.id
        return (
          <button
            key={m.id}
            role="tab"
            aria-selected={on}
            onClick={() => onCambio(m.id)}
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${on ? 'bg-brand-600 text-white shadow-sm' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:ring-brand-300'}`}
          >
            {enIngles(m.nombre)}
            {m.version_id ? (
              <span className={`text-[11px] tabular-nums ${on ? 'text-white/80' : 'text-slate-400'}`}>
                {v.pub}/{v.total}
              </span>
            ) : (
              <span className={`text-[11px] ${on ? 'text-white/80' : 'text-amber-600'}`}>no template</span>
            )}
            {v.borr > 0 && <span title={`${v.borr} ready to publish`} className="h-2 w-2 rounded-full bg-amber-400 ring-2 ring-white/70" />}
          </button>
        )
      })}
      <button role="tab" aria-selected={valor === 'todos'} onClick={() => onCambio('todos')} className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${valor === 'todos' ? 'bg-slate-800 text-white' : 'text-slate-500 hover:bg-slate-100'}`}>
        All modules
      </button>
    </div>
  )
}

// Fila que ocupa todo el ancho (Ciclo, Módulo). El texto queda pegado a la izquierda aunque se desplace.
function Seccion({ columnas, className, children }) {
  return (
    <tr>
      <td colSpan={columnas} className={`border-b border-slate-100 p-0 ${className}`}>
        <div className="sticky left-0 w-max px-3 py-2">{children}</div>
      </td>
    </tr>
  )
}

function Tabla({ datos, alumnos, soloPendientes, modulosVista, enTodos, onAbrir, onInforme, onSeguimiento, onCaptura, sim }) {
  const { modulos, salon, consolidacion } = datos
  const grupos = useMemo(() => agruparPorCiclo(modulosVista), [modulosVista])
  // En simulación cada estudiante se recalcula con sus notas de prueba; fuera de ella se usa lo oficial del servidor.
  const simulados = useMemo(() => {
    if (!sim) return null
    const m = {}
    for (const a of alumnos) {
      const escritas = {}
      for (const mod of datos.modulos) for (const ev of mod.evaluaciones) escritas[ev.id] = sim.valores[claveSim(a.alumno_id, ev.id)]
      m[a.alumno_id] = { ...simularAlumno(datos, a, escritas), necesaria: notaNecesaria(datos, a, escritas, NOTA_MINIMA) }
    }
    return m
  }, [sim, alumnos, datos])
  const vista = (a) => (simulados ? simulados[a.alumno_id] : null)
  const resumen = (a, id) => (vista(a) ?? a.resumen).modulos.find((x) => x.modulo_id === id)
  const resumenCiclo = (a, ciclo) => (vista(a) ?? a.resumen).ciclos.find((c) => (c.ciclo ?? null) === ciclo)
  const columnas = 2 + alumnos.length
  const verEval = (ev) => !soloPendientes || alumnos.some((a) => pendiente(a.celdas[ev.id]))
  const cabComp = fija('comp', 'bg-white')
  const cabPeso = fija('peso', 'bg-white')

  return (
    <div className="max-h-[75vh] overflow-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="w-max min-w-full border-separate border-spacing-0 text-sm" aria-label="Grade matrix">
        <thead>
          <tr style={{ height: ALTO_CAB }}>
            <th style={{ ...cabComp.style, top: 0, zIndex: 30 }} className={`${cabComp.className} border-slate-200 font-semibold text-slate-700`}>
              Componente
              <span className="block text-[11px] font-normal text-slate-400">{salon.nivel ?? 'No level'}</span>
            </th>
            <th style={{ ...cabPeso.style, top: 0, zIndex: 30 }} className={`${cabPeso.className} border-slate-200 text-right text-xs font-semibold text-slate-500`}>
              Weight
            </th>
            {alumnos.map((a) => (
              <th key={a.alumno_id} className="sticky top-0 z-20 min-w-36 border-b border-slate-200 bg-white px-2 py-2 text-center font-normal">
                <span className="mx-auto flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">{iniciales(a.nombre)}</span>
                <span className="mt-1 block max-w-36 truncate text-sm font-semibold text-slate-800" title={a.nombre}>
                  {nombreCorto(a.nombre)}
                </span>
                <span className="mt-1 inline-flex gap-1">
                  <button type="button" aria-label={`Report for ${a.nombre}`} title="Download the PDF report" onClick={() => onInforme(a)} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 transition-colors hover:bg-brand-100 hover:text-brand-700">
                    <Icon name="doc" className="h-3 w-3" /> PDF
                  </button>
                  <button type="button" aria-label={`Progress of ${a.nombre}`} title="See the student's progress" onClick={() => onSeguimiento(a)} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 transition-colors hover:bg-brand-100 hover:text-brand-700">
                    <Icon name="chart" className="h-3 w-3" /> Progress
                  </button>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grupos.map((g) => (
            <Fragment key={g.ciclo ?? 'sin'}>
              {enTodos && (
                <Seccion columnas={columnas} className="bg-brand-600 text-white">
                  <span className="text-xs font-semibold uppercase tracking-wider">{g.ciclo != null ? `Cycle ${g.ciclo}` : 'No cycle'}</span>
                </Seccion>
              )}
              {g.modulos.map((m) => {
                const evals = m.evaluaciones.filter(verEval)
                if (soloPendientes && evals.length === 0) return null
                return (
                  <Fragment key={m.id}>
                    {enTodos ? (
                      <Seccion columnas={columnas} className="bg-slate-50">
                        <span className="text-sm font-semibold text-slate-800">{enIngles(m.nombre)}</span>
                        {m.plantilla && <span className="ml-2 text-xs font-normal text-slate-400">{m.plantilla}</span>}
                        {!m.version_id && <span className="ml-2 text-xs font-normal text-amber-600">No template assigned</span>}
                      </Seccion>
                    ) : (
                      !m.version_id && (
                        <Seccion columnas={columnas} className="bg-amber-50">
                          <span className="text-xs font-medium text-amber-700">No assessment template assigned to {enIngles(m.nombre)} yet. Ask administration to assign one.</span>
                        </Seccion>
                      )
                    )}
                    {evals.map((ev) => (
                      <tr key={ev.id}>
                        <td {...fija('comp', 'bg-white', 'text-slate-800')}>
                          <span className="flex items-start justify-between gap-1">
                            <span>{ev.nombre}</span>
                            {onCaptura && (
                              <button type="button" onClick={() => onCaptura(m.id, ev.id)} title="Grade this component for the whole class" aria-label={`Grade ${ev.nombre} for everyone`} className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 transition-colors hover:bg-brand-100 hover:text-brand-700">
                                All
                              </button>
                            )}
                          </span>
                          {ev.tipo === 'participacion' && <span className="block text-[10px] text-slate-400">participation per class</span>}
                          {ev.tipo === 'formative' && <span className="block text-[10px] text-slate-400">3 units{Number(ev.peso_participacion) > 0 ? ` + ${fmtNota(ev.peso_participacion)} % participation` : ''}</span>}
                        </td>
                        <td {...fija('peso', 'bg-white', 'text-right text-xs text-slate-500')}>{fmtNota(ev.peso)}</td>
                        {alumnos.map((a) => (
                          <td key={a.alumno_id} className="border-b border-slate-100 p-1">
                            {sim ? (
                              <CeldaSim celda={a.celdas[ev.id]} evaluacion={{ ...ev, modulo: m.nombre }} alumno={a} valor={sim.valores[claveSim(a.alumno_id, ev.id)]} onValor={(v) => sim.setValor(a.alumno_id, ev.id, v)} />
                            ) : (
                              <BotonCelda celda={a.celdas[ev.id]} evaluacion={{ ...ev, modulo: m.nombre }} alumno={a} onAbrir={onAbrir} />
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                    {m.version_id && (
                      <tr>
                        <td {...fija('comp', 'bg-slate-50', 'text-xs font-semibold text-slate-600')}>Module subtotal</td>
                        <td {...fija('peso', 'bg-slate-50', 'text-right text-xs text-slate-500')}>{m.escala != null ? fmtNota(m.escala) : ''}</td>
                        {alumnos.map((a) => (
                          <td key={a.alumno_id} className="border-b border-slate-100 bg-slate-50 px-2 py-1.5 text-center text-sm">
                            <SubtotalModulo r={resumen(a, m.id)} />
                          </td>
                        ))}
                      </tr>
                    )}
                  </Fragment>
                )
              })}
              {enTodos && (
                <tr>
                  <td {...fija('comp', 'bg-brand-50', 'text-xs font-semibold text-brand-800')}>Subtotal {g.ciclo != null ? `cycle ${g.ciclo}` : 'no cycle'}</td>
                  <td {...fija('peso', 'bg-brand-50', 'text-right text-xs text-brand-700')}>{pesoTxt(g.modulos.reduce((s, m) => s + (m.escala ?? 0), 0))}</td>
                  {alumnos.map((a) => (
                    <td key={a.alumno_id} className="border-b border-brand-100 bg-brand-50 px-2 py-1.5 text-center text-sm text-brand-900">
                      <SubtotalAgregado r={resumenCiclo(a, g.ciclo)} />
                    </td>
                  ))}
                </tr>
              )}
            </Fragment>
          ))}
          <tr>
            <td {...fija('comp', 'bg-slate-100', 'text-xs font-semibold text-slate-800')}>
              Level total
              <span className="block text-[10px] font-normal text-slate-500">published points</span>
            </td>
            <td {...fija('peso', 'bg-slate-100', 'text-right text-xs text-slate-600')}>{pesoTxt(modulos.reduce((s, m) => s + (m.escala ?? 0), 0))}</td>
            {alumnos.map((a) => (
              <td key={a.alumno_id} className="border-b border-slate-200 bg-slate-100 px-2 py-2 text-center text-sm text-slate-900">
                <SubtotalAgregado r={(vista(a) ?? a.resumen).acumulado} />
              </td>
            ))}
          </tr>
          <tr>
            <td {...fija('comp', 'bg-white', 'text-xs font-semibold text-slate-900')}>{sim ? 'Simulated level result' : 'Final level result'}</td>
            <td {...fija('peso', 'bg-white')} />
            {alumnos.map((a) => {
              const v = vista(a)
              if (v) {
                const n = v.nivel
                const c = n.nota != null ? clasificarNota(n.nota_exacta) : null
                const pasa = c && c.oficial >= NOTA_MINIMA
                return (
                  <td key={a.alumno_id} className="border-b border-violet-100 bg-violet-50 px-2 py-2 text-center text-xs">
                    {c ? (
                      <>
                        <span className={`text-base font-semibold ${pasa ? 'text-emerald-700' : 'text-rose-700'}`}>{c.oficial}</span>
                        <span className={`mx-auto mt-0.5 block w-fit rounded px-1.5 text-[10px] font-bold uppercase ${pasa ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}`}>{pasa ? 'Would pass' : `Would fail`}</span>
                        <span className="block text-[10px] font-normal text-slate-500">{c.etiqueta}{n.parcial ? ' · so far' : ''}</span>
                        {v.necesaria != null && v.necesaria > 0 && <span className={`block text-[10px] font-medium ${v.necesaria > 100 ? 'text-rose-700' : 'text-violet-700'}`}>{v.necesaria > 100 ? `Can no longer reach ${NOTA_MINIMA}` : `Needs ~${fmtNota(v.necesaria)} in the rest`}</span>}
                      </>
                    ) : (
                      <span className="font-normal text-slate-400">Type some grades</span>
                    )}
                  </td>
                )
              }
              return (
                <td key={a.alumno_id} className="border-b border-slate-100 px-2 py-2 text-center text-xs">
                  {a.nivel?.definido && consolidacion.confirmada ? (
                    <span className={`text-base font-semibold ${notaBaja(a.nivel.nota) ? 'text-rose-700' : ''}`}>
                      {fmtNota(a.nivel.nota)} {a.nivel.parcial && <Badge color="peach">Parcial</Badge>}
                      {notaBaja(a.nivel.nota) && <span className="block"><Baja /></span>}
                    </span>
                  ) : (
                    <span className="font-normal text-slate-400" title="Pending a rule confirmed by Coordination">
                      Pending
                    </span>
                  )}
                </td>
              )
            })}
          </tr>
        </tbody>
      </table>
    </div>
  )
}

// Vista por estudiante (celulares y pantallas angostas): sus módulos como tarjetas, sin comprimir la matriz.
function VistaAlumno({ datos, onAbrir, onInforme, onSeguimiento }) {
  const { alumnos, modulos, consolidacion } = datos
  const [sel, setSel] = useState(alumnos[0]?.alumno_id ?? '')
  const a = alumnos.find((x) => x.alumno_id === sel) ?? alumnos[0]
  if (!a) return null
  const grupos = agruparPorCiclo(modulos)
  return (
    <div className="space-y-4">
      <select aria-label="Student" value={a.alumno_id} onChange={(e) => setSel(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
        {alumnos.map((x) => (
          <option key={x.alumno_id} value={x.alumno_id}>
            {x.nombre}
          </option>
        ))}
      </select>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" className="px-3 py-1 text-xs" onClick={() => onSeguimiento(a)}>
          View progress of {a.nombre}
        </Button>
        <Button variant="secondary" className="px-3 py-1 text-xs" onClick={() => onInforme(a)}>
          Download report for {a.nombre} (PDF)
        </Button>
      </div>
      {grupos.map((g) => (
        <section key={g.ciclo ?? 'sin'} className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">{g.ciclo != null ? `Cycle ${g.ciclo}` : 'Modules without a cycle'}</h3>
          {g.modulos.map((m) => {
            const r = a.resumen.modulos.find((x) => x.modulo_id === m.id)
            return (
              <Card key={m.id} className="p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">{enIngles(m.nombre)}</h4>
                  <p className="text-xs text-slate-600">
                    {r && !r.sin_plantilla && r.peso_evaluado > 0 ? (
                      <>
                        {fmtNota(r.puntos)} / {fmtNota(r.peso_total)} pts {r.parcial && <Badge color="peach">Partial</Badge>} {r.remedial && <Badge color="rose">Remedial</Badge>}
                      </>
                    ) : (
                      'No published grades'
                    )}
                  </p>
                </div>
                {m.evaluaciones.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">No template assigned.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-slate-100">
                    {m.evaluaciones.map((ev) => {
                      const c = a.celdas[ev.id]
                      const est = ESTADOS_CELDA[c?.estado ?? 'sin_nota']
                      return (
                        <li key={ev.id}>
                          <button
                            type="button"
                            onClick={() => onAbrir({ ...ev, modulo: m.nombre }, a)}
                            aria-label={`${ev.nombre} for ${a.nombre}`}
                            className="flex w-full items-center justify-between gap-3 py-2.5 text-left"
                          >
                            <span className="text-sm text-slate-800">
                              {ev.nombre} <span className="text-xs text-slate-400">weight {fmtNota(ev.peso)}</span>
                            </span>
                            <span className={`min-w-16 rounded px-2 py-1 text-center text-sm font-medium ${est.clase}`}>
                              {textoCelda(c)}
                              {c?.aporte != null && <span className="block text-[10px] font-normal opacity-70">adds {fmtNota(c.aporte)}</span>}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Card>
            )
          })}
          <p className="px-1 text-xs text-slate-600">
            Subtotal {g.ciclo != null ? `cycle ${g.ciclo}` : ''}: <strong>{(() => { const c = a.resumen.ciclos.find((x) => (x.ciclo ?? null) === g.ciclo); return c && c.escala_evaluada > 0 ? `${fmtNota(c.puntos)} / ${fmtNota(c.escala)} pts` : '—' })()}</strong>
          </p>
        </section>
      ))}
      <Card className="p-4 text-sm">
        <p>
          Level total (published points): <strong>{a.resumen.acumulado.escala_evaluada > 0 ? `${fmtNota(a.resumen.acumulado.puntos)} / ${fmtNota(a.resumen.acumulado.escala)}` : '—'}</strong>
        </p>
        <p className="mt-1">
          Final result: {a.nivel?.definido && consolidacion.confirmada ? <><strong className={notaBaja(a.nivel.nota) ? 'text-rose-700' : ''}>{fmtNota(a.nivel.nota)}</strong>{notaBaja(a.nivel.nota) && <Baja />}</> : <span className="text-slate-400">pending a rule confirmed by Coordination</span>}
        </p>
      </Card>
    </div>
  )
}

// Matriz de calificaciones del salón: estudiantes en columnas, componentes por módulo y ciclo en filas. Hacer clic en una celda abre su ficha.
export default function MatrizNotas({ salonId, servicio = servicioReal, vistaInicial, irACaptura }) {
  const cargar = useCallback(() => servicio.matrizSalon(salonId), [servicio, salonId])
  const { datos, cargando, error, recargar, setDatos } = useCarga(cargar, null)
  const [editor, setEditor] = useState(null)
  const [mcer, setMcer] = useState(null)
  const nivelSalon = datos?.salon?.nivel
  useEffect(() => {
    let vivo = true
    servicioReal.mcerDeNivel(nivelSalon).then((m) => vivo && setMcer(m)).catch(() => {})
    return () => { vivo = false }
  }, [nivelSalon])
  const [informeListo, setInformeListo] = useState(null)
  const [informeCtx, setInformeCtx] = useState({ alumnoId: null, guardados: {} }) // borradores guardados del reporte de ese estudiante
  const [seguimiento, setSeguimiento] = useState(null)
  const [fallo, setFallo] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [soloPendientes, setSoloPendientes] = useState(false)
  const [masivo, setMasivo] = useState(null) // componentes con notas listas para publicar, a confirmar
  const [publicando, setPublicando] = useState(false)
  const [ultimo, setUltimo] = useState(null) // última celda abierta: de ahí parte «Next pending»
  const [moduloSel, setModuloSel] = useState(null) // null = el módulo que toca; 'todos' = vista completa
  const ancha = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 1024px)').matches : true
  const [vista, setVista] = useState(vistaInicial ?? (ancha ? 'tabla' : 'alumno'))
  const [simulando, setSimulando] = useState(false) // modo de prueba: notas hipotéticas que nunca se guardan
  const [valoresSim, setValoresSim] = useState({})

  if (error) return <p className="text-sm text-red-600">Could not load the matrix: {error}</p>
  if (cargando || !datos) return <p className="py-6 text-center text-sm text-slate-500">Loading…</p>
  if (datos.modulos.length === 0)
    return (
      <Card className="p-6 text-center">
        <p className="text-sm text-slate-500">This classroom has no assessment modules yet. Administration sets them up and assigns a template.</p>
      </Card>
    )
  if (datos.alumnos.length === 0)
    return (
      <Card className="p-6 text-center">
        <p className="text-sm text-slate-500">There are no students enrolled in this classroom.</p>
      </Card>
    )

  const q = busqueda.trim().toLowerCase()
  const alumnosVisibles = q ? datos.alumnos.filter((x) => x.nombre.toLowerCase().includes(q)) : datos.alumnos
  // Módulo que toca por defecto: el primero que aún tiene algo sin publicar.
  const ordenados = [...datos.modulos].sort((x, y) => x.orden - y.orden)
  const porDefecto = ordenados.find((m) => m.evaluaciones.some((ev) => alumnosVisibles.some((a) => pendiente(a.celdas[ev.id])))) ?? ordenados[0]
  const seleccion = moduloSel === 'todos' ? 'todos' : (ordenados.find((m) => m.id === moduloSel) ?? porDefecto).id
  const enTodos = seleccion === 'todos' || ordenados.length === 1
  const modulosVista = enTodos ? datos.modulos : datos.modulos.filter((m) => m.id === seleccion)
  const abrir = (evaluacion, alumno) => {
    setUltimo({ evId: evaluacion.id, alumnoId: alumno.alumno_id })
    setEditor({ evaluacion, alumno })
  }
  // Estudiante anterior (-1) o siguiente (1) en la misma evaluación, según el orden y el filtro de la matriz.
  const navegar = editor
    ? (() => {
        const pos = alumnosVisibles.findIndex((x) => x.alumno_id === editor.alumno.alumno_id)
        if (pos < 0) return undefined
        return { posicion: pos, total: alumnosVisibles.length, ir: (d) => alumnosVisibles[pos + d] && abrir(editor.evaluacion, alumnosVisibles[pos + d]) }
      })()
    : undefined
  // Celdas pendientes de la vista (no publicadas ni sin clases) en el orden de la tabla; «Next pending» abre la siguiente a la última abierta.
  const celdasPendientes = modulosVista.flatMap((m) =>
    m.evaluaciones.flatMap((ev) => alumnosVisibles.filter((a) => a.celdas[ev.id]?.estado !== 'sin_clases' && pendiente(a.celdas[ev.id])).map((a) => ({ ev: { ...ev, modulo: m.nombre }, a }))),
  )
  const siguientePendiente = () => {
    if (celdasPendientes.length === 0) return
    const i = ultimo ? celdasPendientes.findIndex((c) => c.ev.id === ultimo.evId && c.a.alumno_id === ultimo.alumnoId) : -1
    const c = celdasPendientes[(i + 1) % celdasPendientes.length]
    abrir(c.ev, c.a)
  }
  // Notas en borrador que ya se pueden publicar de golpe (el Formative se calcula solo y no entra aquí).
  const listosPublicar = modulosVista.flatMap((m) =>
    m.evaluaciones
      .filter((ev) => ev.tipo !== 'formative')
      .map((ev) => ({ ev, modulo: m.nombre, ids: datos.alumnos.filter((a) => ['borrador', 'listo'].includes(a.celdas[ev.id]?.estado)).map((a) => a.alumno_id) }))
      .filter((x) => x.ids.length > 0),
  )
  const totalListos = listosPublicar.reduce((s, x) => s + x.ids.length, 0)
  const publicarListos = async () => {
    setPublicando(true)
    setFallo('')
    try {
      for (const { ev, ids } of listosPublicar) await (ev.tipo === 'participacion' ? servicio.publicarParticipacion(ev.id, ids) : servicio.publicarEvaluacion(ev.id, ids))
    } catch (e) {
      setFallo(`Could not publish everything: ${e.message}`)
    } finally {
      setMasivo(null)
      setPublicando(false)
      await recargar()
    }
  }
  const informe = async (a) => {
    setFallo('')
    try {
      const [inf, guardados] = await Promise.all([servicio.informeAlumno(salonId, a.alumno_id), servicio.leerReportes ? servicio.leerReportes(salonId, a.alumno_id).catch(() => ({})) : {}])
      setInformeCtx({ alumnoId: a.alumno_id, guardados: guardados ?? {} })
      setInformeListo(inf)
    } catch (e) {
      setFallo(`Could not generate the report: ${e.message}`)
    }
  }
  // Seguimiento: las mismas gráficas que ve el estudiante en «My skills» (solo lo publicado), para el estudiante elegido.
  const verSeguimiento = async (a) => {
    setFallo('')
    try {
      setSeguimiento({ nombre: a.nombre, modulos: (await servicio.informeAlumno(salonId, a.alumno_id)).modulos ?? [] })
    } catch (e) {
      setFallo(`Could not load the progress: ${e.message}`)
    }
  }
  // Tras guardar, publicar o corregir una nota solo cambia la fila de ese estudiante: se pide únicamente esa fila (si algo falla, se recarga todo).
  const actualizarAlumno = async (alumnoId) => {
    if (!servicio.matrizAlumno) return recargar()
    try {
      const fila = await servicio.matrizAlumno(salonId, alumnoId)
      setDatos((d) => (d ? { ...d, alumnos: d.alumnos.map((a) => (a.alumno_id === alumnoId ? fila : a)) } : d))
    } catch {
      await recargar()
    }
  }
  const Editor = editor?.evaluacion.tipo === 'participacion' ? ParticipacionModal : editor?.evaluacion.tipo === 'formative' ? FormativeModal : CeldaNota
  // La celda se lee de los datos vigentes (no del clic) para que el resumen del Formative se actualice al guardar.
  const celdaEditor = editor ? datos.alumnos.find((x) => x.alumno_id === editor.alumno.alumno_id)?.celdas[editor.evaluacion.id] : undefined

  return (
    <div className="space-y-3">
      {seguimiento && (
        <Modal title={`Progress of ${seguimiento.nombre}`} onClose={() => setSeguimiento(null)} wide="xl">
          {seguimiento.modulos.length > 0 ? <MisHabilidades modulos={seguimiento.modulos} /> : null}
          <p className="mt-2 text-xs text-slate-500">Only published grades appear here. If nothing is shown, no Formative, Writing or Oral Project grade with detail has been published for this student yet.</p>
        </Modal>
      )}
      {informeListo && (
        <InformeDialogo
          datos={informeListo}
          guardados={informeCtx.guardados}
          onClose={() => setInformeListo(null)}
          onGenerar={(extra, idiomas) => {
            descargarInforme(informeListo, extra)
            // Se guarda lo escrito para no repetirlo la próxima vez; si falla, el reporte ya se generó y solo se avisa.
            servicio.guardarReporte?.(salonId, informeCtx.alumnoId, extra.ciclo, borradorDe(extra, idiomas)).catch((e) => setFallo(`The report was generated, but your comments could not be saved: ${e.message}`))
            setInformeListo(null)
          }}
        />
      )}
      {vista === 'tabla' && ordenados.length > 1 && <SelectorModulo modulos={datos.modulos} alumnos={alumnosVisibles} valor={seleccion} onCambio={setModuloSel} />}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        {vista === 'tabla' && (
          <>
            <label className="relative min-w-48 flex-1 sm:max-w-xs">
              <span className="sr-only">Search student</span>
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Search student…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:border-brand-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </label>
            <button
              type="button"
              aria-pressed={soloPendientes}
              onClick={() => setSoloPendientes((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${soloPendientes ? 'bg-amber-100 text-amber-800' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
            >
              <Icon name="filter" className="h-4 w-4" /> Pending only
            </button>
            <button
              type="button"
              onClick={siguientePendiente}
              disabled={celdasPendientes.length === 0}
              title="Open the next cell that is not published yet"
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-2 text-sm font-medium text-brand-700 transition-colors hover:bg-brand-100 disabled:opacity-50"
            >
              Next pending
            </button>
            <span className="text-xs text-slate-400">
              {alumnosVisibles.length === datos.alumnos.length ? `${datos.alumnos.length} students` : `${alumnosVisibles.length} of ${datos.alumnos.length} students`}
            </span>
          </>
        )}
        {vista === 'tabla' && (
          <button
            type="button"
            aria-pressed={simulando}
            onClick={() => setSimulando((v) => !v)}
            title="Try grades to see if students would pass. Nothing is saved."
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${simulando ? 'bg-violet-600 text-white' : 'bg-violet-50 text-violet-700 hover:bg-violet-100'}`}
          >
            <Icon name="chart" className="h-4 w-4" /> {simulando ? 'Exit simulator' : 'Simulate grades'}
          </button>
        )}
        <div className="ml-auto flex items-center gap-1 text-sm" role="group" aria-label="Matrix view">
          <div className="flex rounded-xl bg-slate-100 p-0.5">
            {[['tabla', 'Table'], ['alumno', 'By student']].map(([id, t]) => (
              <button key={id} aria-pressed={vista === id} onClick={() => setVista(id)} className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${vista === id ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                {t}
              </button>
            ))}
          </div>
          <Button variant="ghost" className="px-2 py-1 text-xs" onClick={recargar}>
            Refresh
          </Button>
        </div>
      </div>
      {vista === 'tabla' && simulando && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-violet-200 bg-violet-50 px-3 py-2 text-sm text-violet-900">
          <strong>Simulator on.</strong>
          <span className="text-violet-800">Type test grades (0–100) by hand in any empty cell, or in one that is at 0. Nothing is saved and students never see it. Draft grades count as they are.</span>
          <span className="ml-auto flex flex-wrap items-center gap-1.5">
            <button type="button" disabled={Object.keys(valoresSim).length === 0} onClick={() => setValoresSim({})} className="rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-violet-700 ring-1 ring-violet-200 hover:bg-violet-100 disabled:opacity-50">
              Clear test grades
            </button>
          </span>
        </div>
      )}
      {vista === 'tabla' && !simulando && <Resumen n={contar(modulosVista, alumnosVisibles)} listos={totalListos} onPublicar={() => setMasivo(listosPublicar)} />}
      {fallo && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{fallo}</p>}
      {vista === 'tabla' ? (
        alumnosVisibles.length ? (
          <Tabla datos={datos} alumnos={alumnosVisibles} soloPendientes={soloPendientes} modulosVista={modulosVista} enTodos={enTodos} onAbrir={abrir} onInforme={informe} onSeguimiento={verSeguimiento} onCaptura={irACaptura} sim={simulando ? { valores: valoresSim, setValor: (al, ev, v) => setValoresSim((p) => ({ ...p, [claveSim(al, ev)]: v })) } : null} />
        ) : (
          <Card className="p-6 text-center">
            <p className="text-sm text-slate-500">No student matches “{busqueda}”.</p>
          </Card>
        )
      ) : (
        <VistaAlumno datos={datos} onAbrir={abrir} onInforme={informe} onSeguimiento={verSeguimiento} />
      )}
      {editor && (
        <NivelMcerContext.Provider value={mcer}>
        <Editor
          evaluacionId={editor.evaluacion.id}
          alumnoId={editor.alumno.alumno_id}
          titulo={`${editor.alumno.nombre} · ${editor.evaluacion.modulo} · ${editor.evaluacion.nombre}`}
          celda={celdaEditor}
          servicio={servicio}
          onClose={() => setEditor(null)}
          navegar={Editor === CeldaNota ? navegar : undefined}
          onCambio={() => actualizarAlumno(editor.alumno.alumno_id)}
        />
        </NivelMcerContext.Provider>
      )}
      {masivo && (
        <ConfirmarPublicar
          publicar={totalListos}
          ocupado={publicando}
          detalle={masivo.map((x) => `${x.modulo} · ${x.ev.nombre}: ${x.ids.length}`).join('  |  ')}
          onClose={() => setMasivo(null)}
          onConfirmar={publicarListos}
        />
      )}
    </div>
  )
}
