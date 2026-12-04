import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resumenHorario } from './resumenHorario.js'
import { diasSemana } from './salones.js'

const h = (i, ini = '21:30', fin = '22:30') => ({ dia: diasSemana[i].value, horaInicio: ini, horaFin: fin })

test('días seguidos con la misma hora se resumen', () => {
  assert.deepEqual(resumenHorario([0, 1, 2, 3, 4].map((i) => h(i))), [`${diasSemana[0].corto}–${diasSemana[4].corto} 21:30–22:30`])
})
test('días sueltos y horas distintas', () => {
  const r = resumenHorario([h(0), h(1), h(3), h(5, '09:00', '11:00')])
  const c = diasSemana.map((d) => d.corto)
  assert.deepEqual(r, [`${c[0]}, ${c[1]}, ${c[3]} 21:30–22:30`, `${c[5]} 09:00–11:00`])
})
