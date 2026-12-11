import test from 'node:test'
import assert from 'node:assert/strict'
import { GUIA, KPIS, atencion, veredicto, estadoDe, evaluarMes, lineaBase, valorDe } from './kpiCoordinador.js'

const mes = (cumplimiento, prom = null) => ({ mes: '2027-01-01', clases: { cumplimiento, sin_cerrar: 0, vencidas: 100 }, encuestas: { promedio: prom, respuestas: 50 } })

test('los pesos de los indicadores suman 100', () => {
  assert.equal(KPIS.reduce((s, k) => s + k.peso, 0), 100)
})

test('valorDe tolera datos que faltan', () => {
  assert.equal(valorDe(mes(90), 'clases.cumplimiento'), 90)
  assert.equal(valorDe(mes(null), 'clases.cumplimiento'), null)
  assert.equal(valorDe({}, 'tickets.horas_resolucion'), null)
})

test('línea base = promedio de los meses anteriores con dato', () => {
  const m = [mes(80), mes(null), mes(100), mes(50)]
  assert.equal(lineaBase(m, 3, 'clases.cumplimiento'), 90)
  assert.equal(lineaBase(m, 0, 'clases.cumplimiento'), null)
})

test('semáforo hacia arriba y hacia abajo', () => {
  const alto = { mejor: 'alto' }
  assert.equal(estadoDe(95, 90, alto), 'verde')
  assert.equal(estadoDe(82, 90, alto), 'ambar') // hasta 10 % peor (9 puntos)
  assert.equal(estadoDe(70, 90, alto), 'rojo')
  const bajo = { mejor: 'bajo', tolAbs: 2 }
  assert.equal(estadoDe(0, 0, bajo), 'verde')
  assert.equal(estadoDe(2, 0, bajo), 'ambar') // margen mínimo de 2 cuando la base es 0
  assert.equal(estadoDe(5, 0, bajo), 'rojo')
  assert.equal(estadoDe(null, 90, alto), 'sin')
  assert.equal(estadoDe(90, null, alto), 'sin')
})

test('nota global: solo cuentan los indicadores con dato y base', () => {
  const meses = [mes(80, 4.5), mes(90, 4.0)]
  const r = evaluarMes(meses, 1)
  const cumpl = r.filas.find((f) => f.id === 'cumplimiento')
  assert.equal(cumpl.estado, 'verde')
  const sat = r.filas.find((f) => f.id === 'satisfaccion')
  assert.equal(sat.estado, 'rojo') // 4.0 frente a 4.5: más de 10 % de margen (0.45)? 4.0 < 4.05 → rojo
  // cumplimiento (20, verde) + sin_cerrar (10, verde: 0 frente a 0) + satisfacción (12, rojo)
  assert.equal(r.cubierto, 42)
  assert.equal(r.nota, Math.round((20 * 100 + 10 * 100 + 12 * 0) / 42))
  assert.equal(evaluarMes([mes(80)], 0).nota, null) // sin meses previos no hay base ni nota
})

test('cada indicador explica por qué es del coordinador y qué revisar', () => {
  for (const k of KPIS) {
    assert.ok(GUIA[k.id]?.porque?.length > 20, `${k.id} sin porqué`)
    assert.ok(GUIA[k.id]?.revisar?.length > 20, `${k.id} sin qué revisar`)
  }
})

test('qué revisar: solo pendientes reales; las fotos de hoy solo en el mes actual', () => {
  const m = { clases: { sin_cerrar: 3, canceladas: 5, canceladas_recuperadas: 2 }, marcas: { realizadas: 40, con_marca: 35, puntuales: 30 }, tickets: { abiertos_vencidos_hoy: 4 }, notas: { borradores_antiguos_hoy: 0 } }
  const pasado = atencion(m, false)
  assert.deepEqual(pasado.map((i) => [i.id, i.n]), [['sin_cerrar', 3], ['sin_recuperar', 3], ['sin_marca', 5], ['tarde', 5]])
  const actual = atencion(m, true)
  assert.deepEqual(actual.map((i) => i.id), ['sin_cerrar', 'sin_recuperar', 'sin_marca', 'tarde', 'tareas'])
  const sup = atencion({ evidencia: { grab_faltan: 4, sin_tema: 2 }, supervision: { seguimientos: 3, cerrados: 1 } }, false)
  assert.deepEqual(sup.map((i) => [i.id, i.n]), [['grab_falta', 4], ['sin_tema', 2], ['seguimientos', 2]]) // borradores = 0 no sale
  assert.deepEqual(atencion({}, true), [])
})

test('con pocos casos el indicador se muestra pero no puntúa', () => {
  const pocos = (v) => ({ ...mes(v, 4), clases: { cumplimiento: v, sin_cerrar: 0, vencidas: 5 } })
  const r = evaluarMes([mes(90, 4), pocos(10)], 1)
  const c = r.filas.find((f) => f.id === 'cumplimiento')
  assert.equal(c.pocos, true)
  assert.equal(c.estado, 'sin')
  const ok = evaluarMes([mes(90, 4), mes(10, 4)], 1)
  assert.equal(ok.filas.find((f) => f.id === 'cumplimiento').estado, 'rojo')
})

test('prioridades: ordenadas por puntos recuperables', () => {
  const r = evaluarMes([mes(90, 4.5), mes(50, 4.4)], 1) // cumplimiento rojo (25), satisfacción ámbar (20)
  assert.deepEqual(r.prioridades.map((p) => p.id), ['cumplimiento', 'satisfaccion'])
  assert.ok(r.prioridades[0].recuperable > r.prioridades[1].recuperable)
  assert.ok(r.prioridades.every((p) => p.pasos.length >= 3 && p.donde))
})

test('cada indicador trae qué decir, qué preguntar y plazo', () => {
  for (const k of KPIS) for (const c of ['decir', 'preguntar', 'plazo']) assert.ok(GUIA[k.id][c]?.length > 10, `${k.id}.${c}`)
})

test('veredicto según la nota', () => {
  assert.equal(veredicto(null).nivel, 'sin')
  assert.equal(veredicto(80).nivel, 'bien')
  assert.equal(veredicto(75).nivel, 'bien')
  assert.equal(veredicto(60).nivel, 'atencion')
  assert.equal(veredicto(31).nivel, 'accion')
})
