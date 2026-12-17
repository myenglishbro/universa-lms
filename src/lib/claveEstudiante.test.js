import { test } from 'node:test'
import assert from 'node:assert/strict'
import { claveDeEstudiante, usuarioSpark, validarClaveNueva } from './clave.js'

test('documento + iniciales (primera en mayúscula) + guion bajo', () => {
  const clave = claveDeEstudiante({ numero_documento: '42495303', nombres: 'Hugo Bruno', apellidos: 'Élias Muñoz' })
  assert.equal(clave, '42495303Hbem_')
  assert.equal(validarClaveNueva(clave), '')
})

test('sin partículas; usa «nombre» si no hay nombres separados', () => {
  assert.equal(claveDeEstudiante({ numero_documento: '12345678', nombre: 'María de los Ángeles Ruiz' }), '12345678Mar_')
})

test('sin documento no se inventa una contraseña', () => {
  assert.equal(claveDeEstudiante({ nombre: 'Ana Ruiz' }), '')
})

test('usuario de SPARK: nombre completo en mayúsculas, sin espacios ni tildes', () => {
  assert.equal(usuarioSpark({ nombres: 'Mery Luz', apellidos: 'Sánchez Suárez' }), 'MERYLUZSANCHEZSUAREZ')
  assert.equal(claveDeEstudiante({ numero_documento: '76441034', nombre: 'Mery Luz Sánchez Suárez' }), '76441034Mlss_')
})
