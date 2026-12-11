import { supabase } from '../lib/supabase'
import { datos } from './util'

// Administración: indicadores mensuales del área (solo agregados). Devuelve los últimos `meses` meses, el más antiguo primero.
export const kpiCoordinador = async (hasta = null, meses = 12) => datos(await supabase.rpc('admin_kpi_coordinador', { p_hasta: hasta, p_meses: meses }))
