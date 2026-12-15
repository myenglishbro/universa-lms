import test from 'node:test'
import assert from 'node:assert/strict'
import { resumenCambioLibro } from './cambioLibro.js'

const fila = (cicloHasta, dias, estudiantes, estado = 'en_curso') => ({ salon: { estado, cicloHasta, estudiantes, codigo: 'X' }, a: { dias, fin: null } })

test('solo cuentan ciclos pares y salones en curso, por tramo de días', () => {
  const r = resumenCambioLibro([fila(2, 10, 8), fila(2, 45, 5), fila(3, 5, 9), fila(4, -2, 3), fila(4, 100, 7), fila(6, 5, 4, 'pendiente'), fila(2, null, 2)])
  assert.deepEqual(r.ciclos.map((c) => [c.ciclo, c.estudiantes, c.d30, c.d60, c.ya, c.mas, c.sinFecha]), [[2, 15, 8, 5, 0, 0, 2], [4, 10, 0, 0, 3, 7, 0]])
  assert.equal(r.urgentes, 11)
  assert.equal(r.proximos, 5)
})

test('sin dato de matrícula no inventa estudiantes', () => {
  const r = resumenCambioLibro([fila(2, 10, null)])
  assert.equal(r.ciclos[0].sinDatoEstudiantes, true)
  assert.equal(r.total, 0)
})

import { correoPedido, libroSiguiente, pedidoLibros } from './cambioLibro.js'

test('el libro a pedir es el del nivel siguiente', () => {
  assert.equal(libroSiguiente(2).libro, 'World English 2')
  assert.equal(libroSiguiente(4).libro, 'World English 3')
  assert.equal(libroSiguiente(12), null)
})

test('pedido: agrupa por libro, filtra por plazo y arma el correo', () => {
  const f = (id, ciclo, dias, fin) => ({ salon: { id, codigo: `SAL-${id}`, nombre: 'S', estado: 'en_curso', cicloHasta: ciclo }, a: { dias, fin } })
  const filas = [f(1, 2, 10, '2027-01-10'), f(2, 2, 90, '2027-03-20'), f(3, 4, 20, '2027-01-20')]
  const alumnos = { 1: ['Ana'], 2: ['Beto'], 3: ['Caro', 'Dani'] }
  const g = pedidoLibros(filas, alumnos, 30)
  assert.deepEqual(g.map((x) => [x.libro, x.estudiantes.length]), [['World English 2', 1], ['World English 3', 2]])
  assert.equal(pedidoLibros(filas, alumnos, null).length, 2)
  const c = correoPedido(g, { plazo: 30 })
  assert.match(c.asunto, /3 estudiantes/)
  assert.match(c.cuerpo, /Ana — salón SAL-1, termina 10\/01\/2027/)
})

test('salones planificados piden el libro del nivel en que arrancan', () => {
  const filas = [{ salon: { id: 9, codigo: 'SAL-9', nombre: 'N', estado: 'pendiente', cicloDesde: 1, fechaInicio: '2999-01-01' }, a: { dias: null, fin: null } }]
  const g = pedidoLibros(filas, { 9: ['Eva'] }, null)
  assert.deepEqual(g.map((x) => [x.libro, x.estudiantes[0].motivo]), [['World English 1', 'inicia']])
  assert.match(correoPedido(g).cuerpo, /Eva — salón SAL-9, inicia 01\/01\/2999/)
})

test('salones por abrir sin estudiantes, sin fecha o sin ciclo, y recién iniciados', () => {
  const hoy = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10)
  const filas = [
    { salon: { id: 1, codigo: 'SAL-1', nombre: 'A', estado: 'pendiente', cicloDesde: '', nivel: 'Básico', fechaInicio: '', capacidad: 8 }, a: { dias: null, fin: null } },
    { salon: { id: 2, codigo: 'SAL-2', nombre: 'B', estado: 'en_curso', cicloDesde: 3, cicloHasta: 3, nivel: 'Intermedio', fechaInicio: hoy }, a: { dias: 40, fin: '2999-01-01' } },
  ]
  const g = pedidoLibros(filas, { 2: ['Luz'] }, 30)
  assert.deepEqual(g.map((x) => [x.libro, x.estudiantes.length, x.porAbrir.length]), [['World English 1', 0, 1], ['World English 2', 1, 0]])
  assert.match(correoPedido(g).cuerpo, /Salón SAL-1 por abrir/)
})
