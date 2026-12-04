import assert from 'node:assert/strict'
import { test } from 'node:test'
import { agrupar, iconoSeccion, navItems } from './menu.js'
import { PANTALLAS_PANEL } from './permisos.js'

test('seis secciones, cada una con icono', () => {
  const nombres = agrupar(navItems).map((g) => g.nombre)
  assert.deepEqual(nombres, ['Home', 'Classes', 'People', 'Content', 'Reports', 'Settings'])
  assert.ok(nombres.every((n) => iconoSeccion[n]))
})
test('ninguna pantalla del panel queda fuera del menú', () => {
  assert.deepEqual([...navItems.map((i) => i.id)].sort(), [...PANTALLAS_PANEL].sort())
})
