import test from 'node:test'
import assert from 'node:assert/strict'
import { enlaceWhatsapp, filasResultado, resultadoDelCiclo, telefonoWa } from './resultadosCiclo.js'

const al = (ciclos) => ({ alumno_id: 'a', nombre: 'Ana Pérez', resumen: { ciclos } })
const c = (ciclo, puntos, parcial = false) => ({ ciclo, puntos, escala_evaluada: 100, parcial })

test('aprueba con 70 o más, no aprueba con menos, parcial queda pendiente', () => {
  assert.equal(resultadoDelCiclo(al([c(2, 69.5)]), 2).grupo, 'aprobo') // 69,5 redondea a 70
  assert.equal(resultadoDelCiclo(al([c(2, 69.4)]), 2).grupo, 'desaprobo')
  assert.equal(resultadoDelCiclo(al([c(2, 85)]), 2).grupo, 'aprobo')
  assert.equal(resultadoDelCiclo(al([c(2, 90, true)]), 2).grupo, 'pendiente')
  assert.equal(resultadoDelCiclo(al([]), 2).grupo, 'pendiente')
})

test('usa el ciclo con que termina el salón y, si no existe, el último con notas', () => {
  const a = al([c(1, 50), c(2, 80)])
  assert.equal(resultadoDelCiclo(a, 1).grupo, 'desaprobo')
  assert.equal(resultadoDelCiclo(a, null).nota, 80)
})

test('teléfonos y enlaces', () => {
  assert.equal(telefonoWa('987 654 321'), '51987654321')
  assert.equal(telefonoWa('+51 987654321'), '51987654321')
  assert.equal(telefonoWa('123'), '')
  const [f] = filasResultado({ id: 's', codigo: 'SAL-1', nombre: 'Sala', cicloHasta: 2 }, { alumnos: [al([c(2, 80)])] }, [{ id: 'a', telefono: '987654321', correo: 'a@b.c' }])
  assert.match(enlaceWhatsapp(f), /^https:\/\/wa\.me\/51987654321\?text=/)
  assert.equal(f.grupo, 'aprobo')
})
