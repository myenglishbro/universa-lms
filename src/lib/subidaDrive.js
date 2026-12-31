// Sube un video a Google Drive por partes, desde el navegador. Si se corta el internet, pregunta a Drive cuánto llegó y sigue desde ahí.
export const PARTE = 8 * 1024 * 1024 // Drive exige múltiplos de 256 KiB
const FALLOS_SEGUIDOS = 8

const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
// Sin conexión se espera a que vuelva, sin gastar intentos.
const hayRed = (signal) =>
  typeof window === 'undefined' || navigator.onLine !== false
    ? Promise.resolve()
    : new Promise((r) => {
        window.addEventListener('online', r, { once: true })
        signal?.addEventListener('abort', r, { once: true })
      })

const siguiente = (respuesta, porDefecto) => {
  const fin = /bytes=0-(\d+)/.exec(respuesta.headers.get('Range') ?? '')
  return fin ? Number(fin[1]) + 1 : porDefecto
}

export async function subirPorPartes(url, archivo, { onProgreso = () => {}, onEstado = () => {}, signal, pedir = (...a) => fetch(...a), esperar = dormir, red = hayRed, parte = PARTE } = {}) {
  const total = archivo.size
  let desde = 0
  let fallos = 0
  let consultar = false
  for (;;) {
    await red(signal)
    signal?.throwIfAborted()
    const hasta = Math.min(desde + parte, total)
    let r
    try {
      r = await pedir(url, {
        method: 'PUT',
        signal,
        headers: { 'Content-Range': consultar ? `bytes */${total}` : `bytes ${desde}-${hasta - 1}/${total}` },
        body: consultar ? undefined : archivo.slice(desde, hasta),
      })
    } catch (e) {
      if (signal?.aborted) throw e
    }
    if (r && (r.status === 200 || r.status === 201)) {
      onProgreso(1)
      return (await r.json()).id
    }
    if (r?.status === 308) {
      // Al consultar sin «Range», Drive todavía no tiene nada.
      desde = siguiente(r, consultar ? 0 : hasta)
      consultar = false
      fallos = 0
      onEstado('uploading')
      onProgreso(desde / total)
      continue
    }
    // Estos no se arreglan insistiendo. Los demás (p. ej. un 400 porque el navegador reenvió solo una parte que ya había
    // llegado) se resuelven preguntando cuánto tiene Drive.
    if (r && [401, 403, 404, 410].includes(r.status)) {
      if (r.status === 404 || r.status === 410) throw new Error('This upload expired. Choose the video and upload it again.')
      const detalle = await r.text().catch(() => '')
      throw new Error(/storageQuotaExceeded/.test(detalle) ? 'Google Drive is full. You can still paste a link below. Tell the administrator.' : 'Google Drive rejected the video. Try again.')
    }
    if (++fallos > FALLOS_SEGUIDOS) throw new Error('The connection keeps failing. Check your internet and upload it again.')
    onEstado('retrying')
    consultar = true
    await esperar(Math.min(1000 * 2 ** (fallos - 1), 30000))
  }
}
