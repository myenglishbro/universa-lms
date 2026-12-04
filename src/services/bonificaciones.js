import { supabase } from '../lib/supabase'
import { datos } from './util'
import { resumenHoras } from './horas'

const rpc = async (nombre, args) => datos(await supabase.rpc(nombre, args))

// Solo administración. Un periodo = del 28 al 27.
export async function cargarMes(desde, hasta) {
  const [resumen, apb] = await Promise.all([resumenHoras(desde, hasta), rpc('apb_datos', { p_desde: desde, p_hasta: hasta })])
  return { resumen, datos: apb }
}
export const guardarIncidencia = (incidencia) => rpc('apb_guardar_incidencia', { p: incidencia })
export const borrarIncidencia = (id) => rpc('apb_borrar_incidencia', { p_id: id })
export const guardarLinea = (docenteId, desde, clave, linea) => rpc('apb_guardar_linea', { p_docente: docenteId, p_desde: desde, p_clave: clave, p_linea: linea })
export const guardarLiquidacion = (docenteId, desde, hasta, foto) => rpc('apb_guardar_liquidacion', { p_docente: docenteId, p_desde: desde, p_hasta: hasta, p_datos: foto })
export const guardarReglas = (pctMax, tramos, plazos, tipos) => rpc('apb_guardar_reglas', { p_pct_max: pctMax, p_tramos: tramos, p_plazos: plazos, p_tipos: tipos })
export const guardarTarifas = (tarifas) => rpc('apb_guardar_tarifas', { p_tarifas: tarifas })
