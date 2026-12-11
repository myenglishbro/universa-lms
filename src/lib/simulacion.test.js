import test from 'node:test'
import assert from 'node:assert/strict'
import { simularAlumno, notaNecesaria, notaSim, editableSim } from './simulacion.js'

const datos = (metodo = 'suma_puntos') => ({
  consolidacion: { metodo, confirmada: true },
  modulos: [
    { id: 'm1', ciclo: 1, evaluaciones: [{ id: 'a', peso: 50 }, { id: 'b', peso: 50 }] },
    { id: 'm2', ciclo: 1, evaluaciones: [{ id: 'c', peso: 100 }] },
  ],
})
const alumno = {
  celdas: { a: { estado: 'publicada', puntaje: 80 }, b: { estado: 'sin_nota' }, c: { estado: 'sin_nota' } },
  resumen: { modulos: [{ modulo_id: 'm1', peso_total: 100 }, { modulo_id: 'm2', peso_total: 100 }] },
}

test('lo publicado cuenta; lo no evaluado no penaliza', () => {
  const r = simularAlumno(datos(), alumno)
  assert.equal(r.modulos[0].nota, 80)
  assert.equal(r.modulos[0].parcial, true)
  assert.equal(r.nivel.nota, 80)
})

test('una nota hipotética se suma y no toca lo publicado', () => {
  const r = simularAlumno(datos(), alumno, { b: 60, c: 50 })
  assert.equal(r.modulos[0].nota, 70)
  assert.equal(r.modulos[0].parcial, false)
  assert.equal(r.nivel.nota, 60) // (70+50)/2 módulos con 100 pts c/u
  assert.equal(r.nivel.resultado, 'reforzamiento')
  assert.equal(notaSim(alumno.celdas.a, 10), 80)
})

test('promedio de módulos y borrador como base', () => {
  const a = { ...alumno, celdas: { ...alumno.celdas, b: { estado: 'borrador', puntaje: 100 } } }
  const r = simularAlumno(datos('promedio_modulos'), a, { c: 40 })
  assert.equal(r.modulos[0].nota, 90)
  assert.equal(r.nivel.nota, 65)
  assert.equal(r.nivel.oficial, 65)
})

test('remedial y sin plantilla se respetan', () => {
  const d = datos()
  const a = { ...alumno, resumen: { modulos: [{ modulo_id: 'm1', peso_total: 100, remedial: true, puntos: 90, peso_evaluado: 100, nota: 90, parcial: false }, { modulo_id: 'm2', sin_plantilla: true }] } }
  const r = simularAlumno(d, a, { c: 0 })
  assert.equal(r.modulos[0].nota, 90)
  assert.equal(r.nivel.nota, 90)
})

test('nota necesaria para llegar a 70', () => {
  assert.equal(notaNecesaria(datos(), alumno), 66.67) // 70% de 200 = 140; lleva 40; faltan 100 en 150 de peso
})

test('editable', () => {
  assert.equal(editableSim({ estado: 'publicada', puntaje: 80 }), false)
  assert.equal(editableSim({ estado: 'publicada', puntaje: 0 }), true)
  assert.equal(notaSim({ estado: 'publicada', puntaje: 0 }, 75), 75)
  assert.equal(editableSim({ estado: 'sin_clases' }), false)
  assert.equal(editableSim({ estado: 'sin_nota' }), true)
  assert.equal(editableSim(undefined), true)
})
