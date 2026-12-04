// Bonificaciones y descuentos docentes (APB). Cálculo puro.
//  pago base = Σ líneas (minutos dictados × tarifa) − tiempo no trabajado que aún no estaba descontado
//  bonificación = mín(A, B), nunca negativa:  A = base × %máx − penalizaciones;  B = base × % del tramo de puntos
//  pago final = pago base + bonificación

const cent = (n) => Math.round((n + Number.EPSILON) * 100) / 100
const num = (v) => Number(v) || 0

export const valorMinutos = (minutos, precioHora) => cent((num(minutos) / 60) * num(precioHora))
export const cuenta = (i) => i.estado === 'aprobada'
export const puntosDe = (i) => (!cuenta(i) ? 0 : i.puntos_manual ?? num(i.cantidad) * num(i.puntos_unidad))
export const penalizacionDe = (i) =>
  !cuenta(i) ? 0 : i.penalizacion_manual != null ? num(i.penalizacion_manual) : cent(num(i.cantidad) * cent((num(i.precio_hora) * num(i.pct_unidad)) / 100))

// Tramo que corresponde a los puntos. Si cambia el máximo (p. ej. de 10 % a 5 %), todos los límites bajan en la misma proporción.
export function tramoDe(puntos, config) {
  const tramos = [...config.tramos].sort((a, b) => a.desde - b.desde)
  const tramo = tramos.filter((t) => puntos >= t.desde).pop() ?? tramos[0]
  const base = num(tramos[0].pct)
  return { ...tramo, pct: base ? (num(tramo.pct) * num(config.pct_max)) / base : 0 }
}

// Líneas del mes: las del sistema (horas_resumen de ese docente) con las correcciones de administración encima, más las agregadas a mano.
export function lineasDe(filas, correcciones) {
  const porClave = new Map(correcciones.map((c) => [c.clave, c]))
  const delSistema = filas.map((f) => {
    const c = porClave.get(f.salon_id)
    porClave.delete(f.salon_id)
    const base = {
      clave: f.salon_id,
      nombre: f.salon,
      programa: f.servicio ?? '',
      minutos_programados: num(f.minutos_programados),
      minutos_dictados: num(f.minutos_pagables),
      precio_hora: f.precio_hora == null ? null : num(f.precio_hora),
      manual: false,
    }
    return c ? { ...base, minutos_programados: num(c.minutos_programados), minutos_dictados: num(c.minutos_dictados), precio_hora: num(c.precio_hora), motivo: c.motivo, manual: true } : base
  })
  const agregadas = [...porClave.values()].map((c) => ({
    clave: c.clave,
    nombre: c.nombre,
    programa: '',
    minutos_programados: num(c.minutos_programados),
    minutos_dictados: num(c.minutos_dictados),
    precio_hora: num(c.precio_hora),
    motivo: c.motivo,
    manual: true,
  }))
  return [...delSistema, ...agregadas]
}

// Las horas escritas a mano ya vienen netas. Una incidencia general (sin curso) cuenta como a mano si alguna línea lo es.
export const horasAMano = (curso, lineas) => lineas.some((l) => l.manual && (!curso || l.nombre === curso))
// ¿Se restan del pago los minutos de esta incidencia? No, si sus horas se escribieron a mano.
export const seDescuenta = (i, lineas) => cuenta(i) && !!i.descontar && !horasAMano(i.curso, lineas)

export function liquidar(lineas, incidencias, config) {
  const programado = cent(lineas.reduce((a, l) => a + valorMinutos(l.minutos_programados, l.precio_hora), 0))
  const dictado = cent(lineas.reduce((a, l) => a + valorMinutos(l.minutos_dictados, l.precio_hora), 0))
  const aprobadas = incidencias.filter(cuenta)
  const descuentoExtra = cent(aprobadas.filter((i) => seDescuenta(i, lineas)).reduce((a, i) => a + valorMinutos(i.minutos, i.precio_hora), 0))
  const base = Math.max(0, cent(dictado - descuentoExtra))
  const puntos = aprobadas.reduce((a, i) => a + puntosDe(i), 0)
  const penalizaciones = cent(aprobadas.reduce((a, i) => a + penalizacionDe(i), 0))
  const tramo = tramoDe(puntos, config)
  const potencial = cent((base * num(config.pct_max)) / 100)
  const bonoA = Math.max(0, cent(potencial - penalizaciones))
  const bonoB = cent((base * tramo.pct) / 100)
  const bono = Math.max(0, Math.min(bonoA, bonoB))
  const contar = (categoria) => aprobadas.filter((i) => i.categoria === categoria).reduce((a, i) => a + num(i.cantidad), 0)
  return {
    minutos_programados: lineas.reduce((a, l) => a + num(l.minutos_programados), 0),
    minutos_dictados: lineas.reduce((a, l) => a + num(l.minutos_dictados), 0),
    programado,
    base,
    descuento_extra: descuentoExtra,
    // Todo lo que se dejó de pagar por tiempo no trabajado (ya excluido de las horas o restado aquí).
    descuento_tiempo: cent(aprobadas.reduce((a, i) => a + valorMinutos(i.minutos, i.precio_hora), 0)),
    tardanzas: contar('tardanza'),
    inasistencias: contar('inasistencia'),
    administrativas: contar('administrativa'),
    pendientes: incidencias.filter((i) => i.estado === 'pendiente').length,
    puntos,
    penalizaciones,
    potencial,
    bono_a: bonoA,
    bono_b: bonoB,
    bono,
    total: cent(base + bono),
    pct_tramo: tramo.pct,
    medida: tramo.medida,
    sin_tarifa: lineas.filter((l) => l.precio_hora == null && l.minutos_dictados > 0).length,
  }
}

// Filas de la tabla general. Un docente con liquidación guardada muestra la foto guardada, no el cálculo de hoy.
export function tablaMensual({ docentes, resumen, datos }) {
  const categoria = new Map(datos.tipos.map((t) => [t.id, t.categoria]))
  const incidencias = datos.incidencias.map((i) => ({ ...i, categoria: categoria.get(i.tipo_id) }))
  const guardadas = new Map(datos.liquidaciones.map((q) => [q.docente_id, q]))
  const conDatos = new Set([...resumen.map((f) => f.docente_id), ...incidencias.map((i) => i.docente_id), ...datos.lineas.map((l) => l.docente_id), ...guardadas.keys()])
  return docentes
    .filter((d) => d.activo !== false || conDatos.has(d.id))
    .map((d) => {
      const guardada = guardadas.get(d.id)
      if (guardada) return { id: d.id, nombre: d.nombre, ...guardada.datos, guardada: guardada.guardado_at }
      const lineas = lineasDe(resumen.filter((f) => f.docente_id === d.id), datos.lineas.filter((l) => l.docente_id === d.id))
      const suyas = incidencias.filter((i) => i.docente_id === d.id)
      return { id: d.id, nombre: d.nombre, lineas, incidencias: suyas, totales: liquidar(lineas, suyas, datos.config), guardada: null }
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
}

const celda = (v) => {
  const s = String(v ?? '')
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`
}
export function liquidacionCsv(filas, periodo) {
  const cab = ['Teacher', 'Period', 'Scheduled hours', 'Hours taught', 'Base pay', 'Lateness', 'Absences', 'Other incidents', 'Points', 'Unworked time', 'Incentive penalties', 'Potential bonus', 'Final bonus', 'Total pay', 'Performance level', 'Status']
  const h = (m) => (m / 60).toFixed(2)
  const lineas = filas.map(({ nombre, totales: t, guardada }) => [nombre, `${periodo.desde} to ${periodo.hasta}`, h(t.minutos_programados), h(t.minutos_dictados), t.base.toFixed(2), t.tardanzas, t.inasistencias, t.administrativas, t.puntos, t.descuento_tiempo.toFixed(2), t.penalizaciones.toFixed(2), t.potencial.toFixed(2), t.bono.toFixed(2), t.total.toFixed(2), t.medida, guardada ? 'Saved' : 'Simulation'])
  return `﻿${[cab, ...lineas].map((l) => l.map(celda).join(',')).join('\r\n')}`
}
