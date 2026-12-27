import assert from 'node:assert/strict'
import { test } from 'node:test'
import { postular } from './logica.ts'

const archivo = (bytes) => ({ size: bytes.length, arrayBuffer: async () => new Uint8Array(bytes).buffer })
const JPG = [0xff, 0xd8, 0xff, 0]
const PDF = [0x25, 0x50, 0x44, 0x46]
const base = { nombre: 'Ana', correo: 'ANA@x.test', celular: '999111222', demo_url: 'https://x.test/v', disponibilidad: '[{"dia":1,"hora":8},{"dia":9,"hora":8}]', foto: archivo(JPG), cv: archivo(PDF) }
const form = (cambios = {}) => new Map(Object.entries({ ...base, ...cambios }))

function servidor({ rpc = { data: { id: 'i', token: 't' } }, subida = {} } = {}) {
  const hecho = []
  const tabla = { update: (v) => ({ eq: async () => (hecho.push(['update', v]), {}) }), delete: () => ({ eq: async () => (hecho.push(['delete']), {}) }) }
  return {
    hecho,
    rpc: async (n, a) => (hecho.push(['rpc', a.p_datos]), rpc),
    from: () => tabla,
    storage: { from: () => ({ upload: async (ruta) => (hecho.push(['upload', ruta]), subida), remove: async () => hecho.push(['remove']) }) },
  }
}

test('guarda datos limpios y sube foto y CV', async () => {
  const s = servidor()
  assert.deepEqual(await postular(s, form()), { status: 200, cuerpo: { token: 't' } })
  assert.equal(s.hecho[0][1].correo, 'ana@x.test')
  assert.deepEqual(s.hecho[0][1].disponibilidad, [{ dia: 1, hora: 8 }])
  assert.deepEqual(s.hecho.at(-1), ['update', { foto_path: 'i/foto.jpg', cv_path: 'i/cv.pdf' }])
})
test('rechaza archivos que no son lo que dicen, sin crear nada', async () => {
  for (const cambios of [{ foto: archivo(PDF) }, { cv: archivo(JPG) }, { foto: undefined }, { demo_url: 'javascript:alert(1)' }, { disponibilidad: 'x' }]) {
    const s = servidor()
    assert.equal((await postular(s, form(cambios))).status, 400)
    assert.equal(s.hecho.length, 0)
  }
})
test('duplicado, límite de envíos y robot', async () => {
  const s = servidor({ rpc: { data: { duplicado: true } } })
  assert.equal((await postular(s, form())).status, 409)
  assert.equal(s.hecho.length, 1)
  assert.equal((await postular(servidor({ rpc: { error: { message: 'DEMASIADAS' } } }), form())).status, 429)
  assert.equal((await postular(servidor(), form({ web: 'x' }))).status, 200)
})
test('si falla la subida no queda una postulación a medias', async () => {
  const s = servidor({ subida: { error: {} } })
  assert.equal((await postular(s, form())).status, 500)
  assert.deepEqual(s.hecho.slice(-2), [['remove'], ['delete']])
})
