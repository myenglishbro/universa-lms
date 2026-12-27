import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bloqueo, enlaceWhatsapp, tarea, fechaHora, mensajeDe, origenPublico, siguienteEtapa, vistaDe } from './postulantes.js'

const p = { nombre: 'Ana María Pérez', etapa: 'entrevista', situacion: 'en_proceso', motivo: 'interno', entrevista_at: '2027-01-05T16:00:00' }

test('la bandeja usa la etapa, salvo en stand by o no continúa', () => {
  assert.equal(vistaDe(p), 'entrevista')
  assert.equal(vistaDe({ ...p, situacion: 'stand_by' }), 'stand_by')
})
test('etapa siguiente', () => {
  assert.equal(siguienteEtapa('contrato').id, 'capacitacion')
  assert.equal(siguienteEtapa('listo'), null)
})
test('fecha y hora en español', () => {
  assert.equal(fechaHora('2027-01-05T16:00:00'), '05/01 a las 4:00 p. m.')
  assert.equal(fechaHora('2027-01-05T00:30'), '05/01 a las 12:30 a. m.')
  assert.equal(fechaHora(null), '')
})
test('el mensaje sigue la etapa y nunca revela el motivo', () => {
  assert.match(mensajeDe(p), /^Hola Ana, .*05\/01 a las 4:00 p\. m\./)
  assert.doesNotMatch(mensajeDe({ ...p, situacion: 'no_continua' }), /interno/)
  assert.equal(mensajeDe({ ...p, situacion: 'no_continua', no_recontactar: true }), '')
})
test('enlace de WhatsApp con prefijo de Perú', () => {
  assert.equal(enlaceWhatsapp('954 660 818', 'a b'), 'https://wa.me/51954660818?text=a%20b')
  assert.equal(enlaceWhatsapp('54 9 3571 62 8088', 'x'), 'https://wa.me/5493571628088?text=x')
  assert.equal(enlaceWhatsapp('', 'x'), null)
})
test('los enlaces no apuntan a localhost y llevan el seguimiento privado', () => {
  assert.equal(origenPublico('http://localhost:5173'), '')
  assert.equal(origenPublico('http://localhost:5173', 'https://u.test/'), 'https://u.test')
  assert.equal(origenPublico('https://u.test'), 'https://u.test')
  assert.match(mensajeDe({ ...p, token: 'abc' }, 'https://u.test'), /https:\/\/u\.test\/application\/abc$/)
  assert.match(mensajeDe({ ...p, token: 'abc', user_id: 'u' }, 'https://u.test'), /https:\/\/u\.test\/ingresar$/)
})
test('a quien le falta foto u horarios se le pide completar el perfil', () => {
  const q = { ...p, token: 'abc', situacion: 'stand_by' }
  assert.match(mensajeDe(q, 'https://u.test'), /\/apply\/abc$/)
  assert.match(mensajeDe({ ...q, foto_path: 'f', disponibilidad: [{ dia: 1, hora: 8 }] }, 'https://u.test'), /\/application\/abc$/)
})
test('solo se pide lo que falta', () => {
  const q = { ...p, etapa: 'postulacion' }
  assert.match(mensajeDe({ ...q, cv_path: 'c', demo_url: 'd' }), /nos falta tu foto y tus horarios\./)
  assert.doesNotMatch(mensajeDe({ ...q, cv_path: 'c', demo_url: 'd', foto_path: 'f', disponibilidad: [1] }), /falta|envíanos/)
})
test('qué toca hacer y qué impide avanzar', () => {
  assert.equal(tarea(p, '2027-01-01T00:00').mio, false)
  assert.equal(tarea(p, '2027-02-01T00:00').texto, 'Record the interview result')
  assert.equal(tarea({ ...p, etapa: 'contrato' }).texto, 'Waiting for the signed contract')
  assert.match(bloqueo({ etapa: 'contrato' }), /contract/)
  assert.equal(bloqueo(p), '')
})
