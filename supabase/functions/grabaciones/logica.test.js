import { test } from 'node:test'
import assert from 'node:assert/strict'
import { manejar, nombreArchivo } from './logica.ts'

const SALON = '11111111-1111-1111-1111-111111111111'
const SESION = '22222222-2222-2222-2222-222222222222'
const SUBIDA = '33333333-3333-3333-3333-333333333333'
const pedido = { accion: 'iniciar', salon_id: SALON, sesion_id: SESION, titulo: 'Intro I', bytes: 100, tipo_mime: 'video/mp4' }

// Base de mentira: cada tabla es una lista de filas.
function base(tablas) {
  return {
    tablas,
    from(nombre) {
      const filas = (tablas[nombre] ??= [])
      const filtros = []
      let cambio = null
      const hallar = () => filas.filter((f) => filtros.every(([k, v]) => f[k] === v))
      const q = {
        select: () => q,
        eq(k, v) {
          filtros.push([k, v])
          if (cambio) hallar().forEach((f) => Object.assign(f, cambio))
          return q
        },
        maybeSingle: async () => ({ data: hallar()[0] ?? null }),
        single: async () => ({ data: filas.at(-1) }),
        update(v) {
          cambio = v
          return q
        },
        upsert: async (v) => {
          if (!filas.some((f) => f.clave === v.clave)) filas.push(v)
          return {}
        },
        insert(v) {
          filas.push({ id: SUBIDA, estado: 'subiendo', ...v })
          return q
        },
        then: (ok) => ok({}),
      }
      return q
    },
  }
}

function escenario({ permiso = true } = {}) {
  const archivos = new Map()
  const compartidos = []
  const drive = {
    buscar: async (id) => archivos.get(id) ?? null,
    crearCarpeta: async (nombre, padre) => {
      const id = `carpeta-${archivos.size + 1}`
      archivos.set(id, { id, name: nombre, parents: padre ? [padre] : [] })
      return id
    },
    abrirSubida: async () => 'https://subida.test/1',
    compartir: async (id) => compartidos.push(id),
  }
  const servidor = base({
    salones: [{ id: SALON, nombre: 'Functional C0 - October' }],
    salon_sesiones: [{ id: SESION, salon_id: SALON, fecha: '2026-10-05', estado: 'realizada' }],
  })
  const usuario = { rpc: async () => ({ data: permiso }) }
  return { drive, servidor, usuario, uid: 'yo', origen: 'http://localhost', archivos, compartidos }
}

test('el archivo se llama fecha_título', () => {
  assert.equal(nombreArchivo('2026-10-05', 'Intro I'), '2026-10-05_Intro I.mp4')
  assert.equal(nombreArchivo('2026-10-05', ' a/b\\c '), '2026-10-05_a b c.mp4')
})

test('crea Grabaciones / salón una sola vez', async () => {
  const e = escenario()
  const r = await manejar(e, pedido)
  assert.equal(r.status, 200)
  assert.equal(r.cuerpo.nombre, '2026-10-05_Intro I.mp4')
  await manejar(e, pedido)
  assert.deepEqual([...e.archivos.values()].map((a) => a.name), ['Grabaciones', 'Functional C0 - October'])
})

test('si borraron la carpeta en Drive, crea otra', async () => {
  const e = escenario()
  await manejar(e, pedido)
  e.archivos.delete('carpeta-2')
  e.archivos.set('otra', {})
  await manejar(e, pedido)
  assert.equal(e.servidor.tablas.drive_carpetas.find((f) => f.clave === SALON).carpeta_id, 'carpeta-3')
})

test('rechaza sin permiso, sin clase, de otro salón, sin MP4 o demasiado grande', async () => {
  assert.equal((await manejar(escenario({ permiso: false }), pedido)).status, 403)
  const e = escenario()
  assert.equal((await manejar(e, { ...pedido, sesion_id: '' })).status, 400)
  assert.equal((await manejar(e, { ...pedido, sesion_id: SUBIDA })).status, 400)
  assert.equal((await manejar(e, { ...pedido, tipo_mime: 'video/webm' })).status, 400)
  assert.equal((await manejar(e, { ...pedido, bytes: 6 * 1024 ** 3 })).status, 400)
  assert.equal(e.archivos.size, 0)
})

test('solo comparte el video cuando llegó entero, a su carpeta y lo pide quien lo subió', async () => {
  const e = escenario()
  await manejar(e, pedido)
  const completar = { accion: 'completar', id: SUBIDA, archivo_id: 'video-1' }
  e.archivos.set('video-1', { parents: ['carpeta-2'], size: '40' })
  assert.equal((await manejar(e, completar)).status, 409)
  e.archivos.set('video-1', { parents: ['otra'], size: '100' })
  assert.equal((await manejar(e, completar)).status, 409)
  assert.equal((await manejar({ ...e, uid: 'otro' }, completar)).status, 404)
  assert.deepEqual(e.compartidos, [])
  e.archivos.set('video-1', { parents: ['carpeta-2'], size: '100' })
  const r = await manejar(e, completar)
  assert.equal(r.cuerpo.url, 'https://drive.google.com/file/d/video-1/view')
  assert.deepEqual(e.compartidos, ['video-1'])
})
