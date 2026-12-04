import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lineasDe, liquidar, penalizacionDe, puntosDe, tramoDe, valorMinutos } from './bonificaciones.js'

const config = {
  pct_max: 10,
  tramos: [
    { desde: 0, pct: 10 },
    { desde: 3, pct: 8 },
    { desde: 6, pct: 6 },
    { desde: 10, pct: 4 },
    { desde: 15, pct: 2 },
    { desde: 20, pct: 0 },
  ],
}
const linea = (minutos, extra = {}) => ({ clave: 'a', nombre: 'A', minutos_programados: 4800, minutos_dictados: minutos, precio_hora: 14, manual: false, ...extra })
const inc = (puntos, pct, cantidad = 1, extra = {}) => ({ estado: 'aprobada', cantidad, puntos_unidad: puntos, pct_unidad: pct, precio_hora: 14, curso: 'A', minutos: 0, descontar: false, ...extra })
const falta = (n) => inc(6, 100, n, { minutos: 60 * n, categoria: 'inasistencia' })

test('tiempo no trabajado: proporcional a la tarifa', () => {
  assert.deepEqual([5, 10, 15, 30, 60].map((m) => valorMinutos(m, 14)), [1.17, 2.33, 3.5, 7, 14])
  assert.equal(valorMinutos(90, 13), 19.5)
})
test('ejemplo 1: sin incidencias recibe el 10 %', () => {
  const r = liquidar([linea(4800)], [], config)
  assert.deepEqual([r.base, r.bono, r.total], [1120, 112, 1232])
})
test('ejemplo 2: manda el límite por puntos', () => {
  const r = liquidar([linea(4800)], [inc(1, 10, 3), inc(1, 10, 2), inc(2, 25), inc(1, 10)], config)
  assert.deepEqual([r.penalizaciones, r.puntos, r.bono_a, r.bono_b, r.bono, r.total], [11.9, 8, 100.1, 67.2, 67.2, 1187.2])
})
test('ejemplos 3 y 4: inasistencias ya fuera de las horas dictadas, sin doble descuento', () => {
  const esperado = [
    [0, 1120, 112, 1232],
    [1, 1106, 66.36, 1172.36],
    [2, 1092, 43.68, 1135.68],
    [3, 1078, 21.56, 1099.56],
    [4, 1064, 0, 1064],
  ]
  for (const [faltas, base, bono, total] of esperado) {
    const r = liquidar([linea(4800 - 60 * faltas)], faltas ? [falta(faltas)] : [], config)
    assert.deepEqual([r.base, r.bono, r.total, r.puntos], [base, bono, total, 6 * faltas])
  }
})
test('el tiempo se resta solo si las horas vienen del sistema', () => {
  const tarde = inc(3, 25, 1, { minutos: 15, descontar: true })
  assert.equal(liquidar([linea(4800)], [tarde], config).base, 1116.5)
  assert.equal(liquidar([linea(4800, { manual: true })], [tarde], config).base, 1120)
  assert.equal(liquidar([linea(4800, { manual: true })], [{ ...tarde, curso: '' }], config).base, 1120)
})
test('solo cuentan las aprobadas', () => {
  for (const estado of ['pendiente', 'justificada', 'universa', 'anulada']) {
    const r = liquidar([linea(4800)], [inc(6, 100, 1, { estado, minutos: 60, descontar: true })], config)
    assert.deepEqual([r.base, r.puntos, r.penalizaciones, r.total], [1120, 0, 0, 1232])
  }
})
test('ajuste manual reemplaza al calculado', () => {
  const i = inc(1, 10, 4, { puntos_manual: 2, penalizacion_manual: 0 })
  assert.deepEqual([puntosDe(i), penalizacionDe(i)], [2, 0])
  assert.deepEqual([puntosDe(inc(1, 10, 4)), penalizacionDe(inc(1, 10, 4))], [4, 5.6])
})
test('al bajar el máximo a 5 % los límites bajan en proporción', () => {
  const cinco = { ...config, pct_max: 5 }
  assert.deepEqual([0, 3, 6, 10, 15, 20].map((p) => tramoDe(p, cinco).pct), [5, 4, 3, 2, 1, 0])
})
test('el bono nunca es negativo', () => {
  assert.equal(liquidar([linea(60)], [inc(1, 100, 20)], config).bono, 0)
})
test('líneas: la corrección reemplaza a la del sistema y las manuales se agregan', () => {
  const filas = [{ salon_id: 's1', salon: 'Uno', minutos_programados: 600, minutos_pagables: 540, precio_hora: '14.00' }]
  const r = lineasDe(filas, [
    { clave: 's1', nombre: 'Uno', minutos_programados: 600, minutos_dictados: 500, precio_hora: 15 },
    { clave: 'manual-1', nombre: 'Extra', minutos_programados: 60, minutos_dictados: 60, precio_hora: 13 },
  ])
  assert.deepEqual(r.map((l) => [l.clave, l.minutos_dictados, l.manual]), [['s1', 500, true], ['manual-1', 60, true]])
})
