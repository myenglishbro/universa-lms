import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aConjunto } from './disponibilidad.js'
import { clasificarDocentes, etiquetaSesion, mensajeDisponibilidad, sesionValida, sumarSesiones } from './docentesLibres.js'

const docentes = [
  { id: 'a', nombre: 'Ana', activo: true },
  { id: 'b', nombre: 'Beto', activo: true },
  { id: 'c', nombre: 'Carla', activo: true },
  { id: 'd', nombre: 'Dario', activo: true },
]
const franja = [{ dia: 3, horaInicio: '18:00', horaFin: '19:00' }]
const cubre = aConjunto([{ dia: 3, hora: 17 }, { dia: 3, hora: 18 }, { dia: 3, hora: 19 }])
const noCubre = aConjunto([{ dia: 1, hora: 17 }, { dia: 1, hora: 18 }])

test('clasificarDocentes: libres, sin datos, no disponibles y ocupados', () => {
  const g = clasificarDocentes({
    docentes,
    ocupados: new Map([['d', ['Inglés B1 (18:00–19:00)']]]),
    disp: new Map([['a', cubre], ['b', noCubre]]),
    franja,
  })
  assert.deepEqual(g.libres.map((x) => x.d.id), ['a'])
  assert.deepEqual(g.noDisponibles.map((x) => x.d.id), ['b'])
  assert.deepEqual(g.sinDatos.map((x) => x.d.id), ['c'])
  assert.deepEqual(g.ocupados.map((x) => x.d.id), ['d'])
  assert.match(g.ocupados[0].motivo, /Inglés B1/)
})

test('clasificarDocentes: incluir filtra y la carga ordena', () => {
  const g = clasificarDocentes({
    docentes,
    ocupados: new Map(),
    disp: new Map([['a', cubre], ['b', cubre], ['c', cubre], ['d', cubre]]),
    franja,
    incluir: (d) => d.id !== 'd',
    carga: new Map([['a', 3], ['b', 0], ['c', 1]]),
  })
  assert.deepEqual(g.libres.map((x) => x.d.id), ['b', 'c', 'a'])
})

test('sumarSesiones: sin repetidas, ordenadas y con tope', () => {
  const s1 = { fecha: '2026-12-10', inicio: '18:00', fin: '19:00' }
  const s0 = { fecha: '2026-12-03', inicio: '18:00', fin: '19:00' }
  assert.deepEqual(sumarSesiones([s1], [s0, s1]), [s0, s1])
  assert.equal(sumarSesiones([], Array.from({ length: 80 }, (_, i) => ({ fecha: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`, inicio: `${String(8 + Math.floor(i / 28)).padStart(2, '0')}:00`, fin: '23:00' })), 60).length, 60)
})

test('sesionValida: exige fecha y fin posterior al inicio', () => {
  assert.equal(sesionValida({ fecha: '2026-12-03', inicio: '18:00', fin: '19:00' }), true)
  assert.equal(sesionValida({ fecha: '2026-12-03', inicio: '19:00', fin: '18:00' }), false)
  assert.equal(sesionValida({ fecha: '', inicio: '18:00', fin: '19:00' }), false)
})

test('etiquetaSesion: fecha corta en español y horas', () => {
  assert.match(etiquetaSesion('2026-12-03', '18:00:00', '19:00'), /^jue 3 dic · 18:00–19:00$/)
})

test('mensajeDisponibilidad: lista libres por bloque y avisa si no hay', () => {
  const m = mensajeDisponibilidad(
    [
      { etiqueta: 'jue 3 dic · 18:00–19:00', libres: ['Ana', 'Beto'], confirmar: ['Carla'] },
      { etiqueta: 'vie 4 dic · 18:00–19:00', libres: [], confirmar: [] },
    ],
    { titulo: 'Conversation Club' },
  )
  assert.ok(m.startsWith('Docentes libres para Conversation Club:'))
  assert.ok(m.includes(['*jue 3 dic · 18:00–19:00*', '• Ana', '• Beto', ''].join(String.fromCharCode(10))))
  assert.ok(!m.includes('Carla'))
  assert.ok(m.includes('Sin docentes libres.'))
  const c = mensajeDisponibilidad([{ etiqueta: 'x', libres: [], confirmar: ['Carla'] }], { incluirConfirmar: true })
  assert.ok(c.includes('• Carla (por confirmar)'))
})
