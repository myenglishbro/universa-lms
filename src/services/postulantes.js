import { supabase } from '../lib/supabase'
import { datos } from './util'

const rpc = async (nombre, args) => datos(await supabase.rpc(nombre, args))

const BUCKET = 'postulantes'
const firmar = async (rutas) => {
  if (!rutas.length) return {}
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(rutas, 3600)
  return Object.fromEntries((data ?? []).filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl]))
}

// La foto y el CV son privados: se piden enlaces firmados de 1 hora.
export async function listarPostulantes() {
  const lista = await rpc('admin_postulantes')
  const urls = await firmar(lista.flatMap((p) => [p.foto_path, p.cv_path]).filter(Boolean))
  return lista.map((p) => ({ ...p, foto: urls[p.foto_path] ?? '', cv_url: urls[p.cv_path] ?? p.cv_url }))
}

// ---- Público (sin sesión) ----
export async function enviarPostulacion(form) {
  const { data, error } = await supabase.functions.invoke('postulacion', { body: form })
  if (!error) return data
  if (error.context?.status === 404) throw new Error('Applications are not open yet. Write to us on WhatsApp.')
  const cuerpo = await error.context?.json?.().catch(() => null)
  throw new Error(cuerpo?.error || 'Could not send your application. Check your connection and try again.')
}
export const datosParaCompletar = (token) => rpc('datos_para_completar', { p_token: token })
export const miPostulacion = () => rpc('mi_postulacion')
export async function entrar(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw new Error(error.message)
}
export const seguimientoPostulacion = (token) => rpc('seguimiento_postulacion', { p_token: token })
export const guardarPostulante = (v) => rpc('admin_guardar_postulante', { p_datos: v })
export const moverPostulante = (id, cambios) => rpc('admin_mover_postulante', { p_id: id, p_cambios: cambios })
export async function historialPostulante(id) {
  return datos(await supabase.from('postulante_eventos').select('*').eq('postulante_id', id).order('created_at', { ascending: false }).order('id', { ascending: false }))
}
