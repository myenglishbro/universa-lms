import { supabase } from '../lib/supabase'
import { datos } from './util'

const rpc = async (nombre, args) => datos(await supabase.rpc(nombre, args))

// Administración.
export const anunciosAdmin = () => rpc('anuncios_admin')
export const guardarAnuncio = ({ id, titulo, mensaje, imagen_url, enlace_url, importante, vence, audiencia }) =>
  rpc('guardar_anuncio', { p_id: id ?? null, p_titulo: titulo, p_mensaje: mensaje, p_imagen: imagen_url, p_enlace: enlace_url, p_importante: importante, p_vence: vence || null, p_audiencia: audiencia })
export const eliminarAnuncio = (id) => rpc('eliminar_anuncio', { p_id: id })
// Portal (docente o estudiante).
export const misAnuncios = (rol) => rpc('mis_anuncios', { p_rol: rol })
export const marcarAnuncioLeido = (id, rol) => rpc('marcar_anuncio_leido', { p_id: id, p_rol: rol })
