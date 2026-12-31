// Reglas de la subida de grabaciones. `usuario` consulta con la sesión de quien sube; `servidor` usa la llave de servicio.
import { ErrorDrive } from './drive.ts'

export const MAX_BYTES = 5 * 1024 ** 3
const RAIZ = 'Grabaciones'
const POCO_ESPACIO = 0.15
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const ok = (cuerpo: Record<string, unknown>) => ({ status: 200, cuerpo })
const error = (status: number, texto: string) => ({ status, cuerpo: { error: texto } as Record<string, unknown> })

export const nombreArchivo = (fecha: string, titulo: string) =>
  `${fecha}_${titulo.replace(/[\\/\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Clase'}.mp4`

const MENSAJES = {
  conexion: 'The Google Drive connection is not working. Tell the administrator.',
  lleno: 'Google Drive is full. You can still paste a link below. Tell the administrator.',
  otro: 'Google Drive did not respond as expected. Try again.',
}

const urlDe = (archivo: string) => `https://drive.google.com/file/d/${archivo}/view`
const esAdmin = async (usuario: any) => (await usuario.rpc('es_admin')).data === true
const gestiona = async (usuario: any, salon: string) => (await usuario.rpc('puede_gestionar_curso', { p_salon: salon })).data === true
// `piloto`: salones con el botón activado, separados por comas. '*' = todos; vacío = apagado.
const activado = (piloto: string, salon: string) => {
  const lista = (piloto ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
  return lista.includes('*') || lista.includes(salon.toLowerCase())
}

async function estado({ usuario, piloto }: any, v: any) {
  const salon = String(v.salon_id ?? '')
  return ok({ activa: UUID.test(salon) && activado(piloto, salon) && (await gestiona(usuario, salon)) })
}

// Usa la carpeta guardada si sigue viva; si no, crea una y la anota. Ante dos creaciones a la vez, manda la primera anotada.
async function carpeta(servidor: any, drive: any, clave: string, nombre: string, padre?: string): Promise<string> {
  const leer = async () => (await servidor.from('drive_carpetas').select('carpeta_id').eq('clave', clave).maybeSingle()).data?.carpeta_id as string | undefined
  const guardada = await leer()
  if (guardada && (await drive.buscar(guardada))) return guardada
  const nueva = await drive.crearCarpeta(nombre, padre)
  const r = guardada
    ? await servidor.from('drive_carpetas').update({ carpeta_id: nueva }).eq('clave', clave)
    : await servidor.from('drive_carpetas').upsert({ clave, carpeta_id: nueva }, { onConflict: 'clave', ignoreDuplicates: true })
  if (r.error) throw new Error('No se pudo anotar la carpeta')
  return (await leer()) ?? nueva
}

async function iniciar({ usuario, servidor, drive, uid, origen, piloto }: any, v: any) {
  const salon = String(v.salon_id ?? '')
  const sesion = String(v.sesion_id ?? '')
  const titulo = String(v.titulo ?? '').trim()
  const bytes = Number(v.bytes)
  if (!UUID.test(salon)) return error(400, 'Invalid course')
  if (!UUID.test(sesion)) return error(400, 'Choose the calendar class first')
  if (!titulo) return error(400, 'Write the lesson title first')
  if (v.tipo_mime !== 'video/mp4') return error(400, 'The recording must be an MP4 video')
  if (!Number.isSafeInteger(bytes) || bytes <= 0 || bytes > MAX_BYTES) return error(400, 'The video must be 5 GB or smaller')

  if (!(await gestiona(usuario, salon))) return error(403, 'You do not have permission to upload to this course')
  if (!activado(piloto, salon)) return error(403, 'Recording uploads are not enabled for this course yet')

  const clase = (await servidor.from('salon_sesiones').select('fecha, estado').eq('id', sesion).eq('salon_id', salon).maybeSingle()).data
  if (!clase || clase.estado === 'cancelada') return error(400, 'That class does not belong to this course')
  const datosSalon = (await servidor.from('salones').select('nombre').eq('id', salon).maybeSingle()).data
  if (!datosSalon) return error(400, 'Invalid course')

  const espacio = await drive.espacio()
  if (espacio && bytes > espacio.libre) return error(507, MENSAJES.lleno)

  const raiz = await carpeta(servidor, drive, 'raiz', RAIZ)
  const destino = await carpeta(servidor, drive, salon, datosSalon.nombre, raiz)
  const nombre = nombreArchivo(clase.fecha, titulo)
  const url = await drive.abrirSubida(nombre, destino, bytes, origen)
  const fila = await servidor.from('grabacion_subidas').insert({ salon_id: salon, sesion_id: sesion, carpeta_id: destino, nombre, bytes, creado_por: uid }).select('id').single()
  if (fila.error) return error(500, 'Could not start the upload. Try again.')
  return ok({ id: fila.data.id, url, nombre })
}

// Comprueba en Drive que el archivo llegó entero y a su carpeta antes de compartirlo.
// Basta con ser quien inició la subida: una suplencia puede haber terminado mientras se subía.
async function completar({ servidor, drive, uid }: any, v: any) {
  const id = String(v.id ?? '')
  const archivo = String(v.archivo_id ?? '')
  if (!UUID.test(id) || !/^[\w-]{5,200}$/.test(archivo)) return error(400, 'Invalid upload')
  const fila = (await servidor.from('grabacion_subidas').select('carpeta_id, bytes, estado, archivo_id, creado_por').eq('id', id).maybeSingle()).data
  if (!fila || fila.creado_por !== uid) return error(404, 'Upload not found')
  const url = urlDe(archivo)
  if (fila.estado === 'completa') return fila.archivo_id === archivo ? ok({ url }) : error(409, 'This upload was already finished')

  const real = await drive.buscar(archivo)
  if (!real || !real.parents?.includes(fila.carpeta_id) || Number(real.size) !== Number(fila.bytes)) return error(409, 'The video did not arrive complete. Upload it again.')
  await drive.compartir(archivo)
  const r = await servidor.from('grabacion_subidas').update({ estado: 'completa', archivo_id: archivo, completada_at: new Date().toISOString() }).eq('id', id)
  if (r.error) return error(500, 'Could not finish the upload. Try again.')
  return ok({ url })
}

// Videos subidos y espacio de la cuenta. Solo administración.
async function videos({ usuario, servidor, drive }: any) {
  if (!(await esAdmin(usuario))) return error(403, 'Only an administrator can see this')
  const r = await servidor.from('grabacion_subidas').select('id, salon_id, nombre, bytes, archivo_id, completada_at, reemplazada_at').eq('estado', 'completa').is('borrada_at', null).order('completada_at', { ascending: false }).limit(500)
  if (r.error) return error(500, 'Could not load the recordings')
  const filas = r.data as any[]
  const lecciones = filas.length ? (await servidor.from('curso_lecciones').select('titulo, url').in('url', filas.map((f) => urlDe(f.archivo_id)))).data ?? [] : []
  const salones = filas.length ? (await servidor.from('salones').select('id, nombre').in('id', [...new Set(filas.map((f) => f.salon_id).filter(Boolean))])).data ?? [] : []
  const nombre = new Map(salones.map((s: any) => [s.id, s.nombre]))
  const espacio = await drive.espacio()
  return ok({
    espacio: espacio && { ...espacio, poco: espacio.libre / espacio.total < POCO_ESPACIO },
    videos: filas.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      salon: nombre.get(f.salon_id) ?? null,
      bytes: f.bytes,
      fecha: f.completada_at,
      reemplazado: Boolean(f.reemplazada_at),
      lecciones: lecciones.filter((l: any) => l.url === urlDe(f.archivo_id)).map((l: any) => l.titulo),
      url: urlDe(f.archivo_id),
    })),
  })
}

async function borrar({ usuario, servidor, drive, uid }: any, v: any) {
  if (!(await esAdmin(usuario))) return error(403, 'Only an administrator can delete recordings')
  const id = String(v.id ?? '')
  if (!UUID.test(id) || v.confirmar !== true) return error(400, 'Confirm which recording you want to delete')
  const fila = (await servidor.from('grabacion_subidas').select('archivo_id, estado, borrada_at').eq('id', id).maybeSingle()).data
  if (!fila || fila.estado !== 'completa' || fila.borrada_at) return error(404, 'Recording not found')
  await drive.papelera(fila.archivo_id)
  const r = await servidor.from('grabacion_subidas').update({ borrada_at: new Date().toISOString(), borrada_por: uid }).eq('id', id)
  if (r.error) return error(500, 'The video went to the Drive bin but the record was not updated. Try again.')
  return ok({})
}

const ACCIONES: Record<string, (contexto: any, v: any) => Promise<{ status: number; cuerpo: Record<string, unknown> }>> = { estado, iniciar, completar, videos, borrar }

export async function manejar(contexto: any, cuerpo: any) {
  const accion = Object.hasOwn(ACCIONES, cuerpo?.accion) ? ACCIONES[cuerpo.accion] : null
  if (!accion) return error(400, 'Invalid request')
  try {
    return await accion(contexto, cuerpo)
  } catch (e) {
    return e instanceof ErrorDrive ? error(502, MENSAJES[e.motivo]) : error(500, 'Unexpected server error')
  }
}
