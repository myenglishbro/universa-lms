// Lo mínimo de la API de Google Drive que usa la plataforma. Con el permiso `drive.file` solo ve lo que ella misma crea.
export type ConfigDrive = { clienteId: string; secreto: string; refresco: string; api?: string; tokenUrl?: string }

export class ErrorDrive extends Error {
  motivo: 'conexion' | 'lleno' | 'otro'
  constructor(motivo: 'conexion' | 'lleno' | 'otro') {
    super(motivo)
    this.motivo = motivo
  }
}

const CARPETA = 'application/vnd.google-apps.folder'

export function crearDrive(cfg: ConfigDrive, pedir: typeof fetch = fetch) {
  const api = cfg.api ?? 'https://www.googleapis.com'
  let acceso = ''

  const token = async () => {
    if (acceso) return acceso
    const r = await pedir(cfg.tokenUrl ?? 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({ client_id: cfg.clienteId, client_secret: cfg.secreto, refresh_token: cfg.refresco, grant_type: 'refresh_token' }),
    })
    if (!r.ok) throw new ErrorDrive('conexion')
    acceso = (await r.json()).access_token
    return acceso
  }
  const llamar = async (ruta: string, init: RequestInit = {}) =>
    pedir(`${api}${ruta}`, { ...init, headers: { Authorization: `Bearer ${await token()}`, ...(init.headers ?? {}) } })
  const fallo = async (r: Response) => new ErrorDrive(/storageQuotaExceeded/.test(await r.text()) ? 'lleno' : r.status === 401 ? 'conexion' : 'otro')
  const json = async (r: Response) => {
    if (!r.ok) throw await fallo(r)
    return r.json()
  }

  return {
    // Devuelve los datos del archivo o carpeta; null si ya no existe o está en la papelera.
    async buscar(id: string) {
      const r = await llamar(`/drive/v3/files/${encodeURIComponent(id)}?fields=id,name,size,parents,trashed,mimeType`)
      if (r.status === 404) return null
      const a = await json(r)
      return a.trashed ? null : (a as { id: string; size?: string; parents?: string[]; mimeType: string })
    },
    // Espacio de la cuenta en bytes. null si la cuenta no tiene límite.
    async espacio() {
      const q = (await json(await llamar('/drive/v3/about?fields=storageQuota'))).storageQuota
      return q?.limit ? { total: Number(q.limit), libre: Math.max(0, Number(q.limit) - Number(q.usage)) } : null
    },
    // A la papelera de Drive (se puede recuperar durante 30 días). Si ya no existe, no es un error.
    async papelera(id: string) {
      const r = await llamar(`/drive/v3/files/${encodeURIComponent(id)}?fields=id`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trashed: true }),
      })
      if (r.status !== 404) await json(r)
    },
    async crearCarpeta(nombre: string, padre?: string) {
      const r = await llamar('/drive/v3/files?fields=id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: nombre, mimeType: CARPETA, ...(padre ? { parents: [padre] } : {}) }),
      })
      return (await json(r)).id as string
    },
    // Abre una subida por partes y devuelve su dirección. `origen` hace que Google permita al navegador enviar ahí el video.
    async abrirSubida(nombre: string, carpeta: string, bytes: number, origen: string) {
      const r = await llamar('/upload/drive/v3/files?uploadType=resumable&fields=id', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': 'video/mp4',
          'X-Upload-Content-Length': String(bytes),
          Origin: origen,
        },
        body: JSON.stringify({ name: nombre, parents: [carpeta] }),
      })
      const url = r.headers.get('Location')
      if (!r.ok || !url) throw await fallo(r)
      return url
    },
    // Cualquiera con el enlace puede verlo, como lector.
    async compartir(id: string) {
      await json(
        await llamar(`/drive/v3/files/${encodeURIComponent(id)}/permissions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'anyone', role: 'reader' }),
        }),
      )
    },
  }
}
