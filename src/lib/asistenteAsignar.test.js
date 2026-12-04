import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contextoModulo, ejerciciosPara } from './asistenteAsignar.js'

const lista = [
  { id: 'a', ciclo: 1, modulo: 2, unidad: 4, uso: 'formative', datos: {} },
  { id: 'b', ciclo: 3, modulo: 2, unidad: 4, uso: 'formative', datos: {} },
  { id: 'c', ciclo: 1, modulo: 2, unidad: null, uso: 'assessment', datos: { modo: 'assessment' } },
  { id: 'd', ciclo: null, modulo: null, unidad: null, uso: null, datos: {} },
]
const ids = (f) => ejerciciosPara(lista, f).map((e) => e.id)

test('solo los de la unidad y el ciclo del salón', () => {
  assert.deepEqual(ids({ que: 'formative', ciclo: 1, modulo: 2, unidad: 4 }), ['a'])
  assert.deepEqual(ids({ que: 'practica', ciclo: 3, modulo: 2, unidad: 4 }), ['b'])
})
test('assessment: por módulo, sin unidad', () => {
  assert.deepEqual(ids({ que: 'assessment', ciclo: 1, modulo: 2 }), ['c'])
})
test('sin ciclo conocido no se muestra nada', () => {
  assert.deepEqual(ids({ que: 'formative', ciclo: null, modulo: 2, unidad: 4 }), [])
})
test('el ciclo sale del módulo o, si falta, del nivel y la unidad', () => {
  assert.deepEqual(contextoModulo({ ciclo: 0, unidades: ['Unit 4'] }, 1), { ciclo: 0, modulo: 2 })
  assert.deepEqual(contextoModulo({ ciclo: null, unidades: ['Unit 7'] }, 4), { ciclo: 6, modulo: 3 })
})
