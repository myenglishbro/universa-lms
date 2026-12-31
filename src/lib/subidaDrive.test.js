import { test } from 'node:test'
import assert from 'node:assert/strict'
import { subirPorPartes } from './subidaDrive.js'

const video = new Blob([new Uint8Array(25)])
const sinEspera = { parte: 10, esperar: async () => {}, red: async () => {} }
const resp = (status, rango, cuerpo = {}) => ({ status, headers: new Headers(rango ? { Range: rango } : {}), json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) })

// Drive de mentira: responde en orden y anota qué rango se le pidió.
const guion = (...pasos) => {
  const pedidos = []
  const pedir = async (_url, { headers }) => {
    pedidos.push(headers['Content-Range'])
    const paso = pasos.shift()
    if (paso instanceof Error) throw paso
    return paso
  }
  return { pedir, pedidos }
}

test('sube por partes y devuelve el id del archivo', async () => {
  const d = guion(resp(308, 'bytes=0-9'), resp(308, 'bytes=0-19'), resp(200, null, { id: 'abc' }))
  const avances = []
  assert.equal(await subirPorPartes('u', video, { ...sinEspera, pedir: d.pedir, onProgreso: (a) => avances.push(a) }), 'abc')
  assert.deepEqual(d.pedidos, ['bytes 0-9/25', 'bytes 10-19/25', 'bytes 20-24/25'])
  assert.deepEqual(avances, [0.4, 0.8, 1])
})

test('tras un corte pregunta cuánto llegó y sigue desde ahí', async () => {
  const d = guion(resp(308, 'bytes=0-9'), new Error('sin red'), resp(503), resp(308, 'bytes=0-14'), resp(200, null, { id: 'abc' }))
  const estados = []
  await subirPorPartes('u', video, { ...sinEspera, pedir: d.pedir, onEstado: (e) => estados.push(e) })
  assert.deepEqual(d.pedidos, ['bytes 0-9/25', 'bytes 10-19/25', 'bytes */25', 'bytes */25', 'bytes 15-24/25'])
  assert.ok(estados.includes('retrying'))
})

test('si el navegador reenvía una parte y Drive la rechaza, consulta y sigue', async () => {
  const d = guion(resp(308, 'bytes=0-9'), resp(400), resp(308, 'bytes=0-11'), resp(200, null, { id: 'abc' }))
  assert.equal(await subirPorPartes('u', video, { ...sinEspera, parte: 15, pedir: d.pedir }), 'abc')
  assert.deepEqual(d.pedidos, ['bytes 0-14/25', 'bytes 10-24/25', 'bytes */25', 'bytes 12-24/25'])
})

test('si el corte llegó después del último byte, la consulta devuelve el archivo', async () => {
  const d = guion(new Error('sin red'), resp(201, null, { id: 'z' }))
  assert.equal(await subirPorPartes('u', video, { ...sinEspera, parte: 100, pedir: d.pedir }), 'z')
})

test('errores que no se reintentan', async () => {
  await assert.rejects(subirPorPartes('u', video, { ...sinEspera, pedir: guion(resp(404)).pedir }), /expired/)
  await assert.rejects(subirPorPartes('u', video, { ...sinEspera, pedir: guion(resp(403, null, { reason: 'storageQuotaExceeded' })).pedir }), /Drive is full/)
})

test('se rinde si la conexión nunca vuelve y se puede cancelar', async () => {
  const caido = async () => {
    throw new Error('sin red')
  }
  await assert.rejects(subirPorPartes('u', video, { ...sinEspera, pedir: caido }), /connection keeps failing/)
  const control = new AbortController()
  control.abort()
  await assert.rejects(subirPorPartes('u', video, { ...sinEspera, pedir: caido, signal: control.signal }), { name: 'AbortError' })
})
