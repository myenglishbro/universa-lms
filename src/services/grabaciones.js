import { supabase } from '../lib/supabase'
import { subirPorPartes } from '../lib/subidaDrive'

async function invocar(body) {
  const { data, error } = await supabase.functions.invoke('grabaciones', { body })
  if (error) {
    const detalle = await error.context?.json?.().catch(() => null)
    throw new Error(detalle?.error ?? 'Could not reach the server. Try again.')
  }
  return data
}

// Devuelve el enlace de Drive cuando el video llegó entero y ya se puede ver con el enlace.
export async function subirGrabacion({ salonId, sesionId, titulo, archivo, ...opciones }) {
  const { id, url } = await invocar({ accion: 'iniciar', salon_id: salonId, sesion_id: sesionId, titulo, bytes: archivo.size, tipo_mime: archivo.type })
  const archivoId = await subirPorPartes(url, archivo, opciones)
  return (await invocar({ accion: 'completar', id, archivo_id: archivoId })).url
}

export const subidaActiva = async (salonId) => (await invocar({ accion: 'estado', salon_id: salonId })).activa
export const videosSubidos = () => invocar({ accion: 'videos' })
export const borrarVideo = (id) => invocar({ accion: 'borrar', id, confirmar: true })
