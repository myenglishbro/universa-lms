// UNIVERSA · Lógica de la Edge Function `postulacion` (sin dependencias de Deno, para poder probarla).
// Formulario público de postulantes: valida los datos y los archivos, crea la fila y sube foto y CV a un bucket privado.
// No crea cuentas y no registra en logs ningún dato de la persona.

export const MAX_ARCHIVO = 5 * 1024 * 1024
const CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '')
const error = (status: number, mensaje: string) => ({ status, cuerpo: { error: mensaje } as Record<string, unknown> })

// El tipo se decide por los primeros bytes, no por el nombre ni por lo que diga el navegador.
export function tipoDe(b: Uint8Array): { mime: string; ext: string } | null {
  const es = (firma: number[], desde = 0) => firma.every((x, i) => b[desde + i] === x)
  if (es([0xff, 0xd8, 0xff])) return { mime: 'image/jpeg', ext: 'jpg' }
  if (es([0x89, 0x50, 0x4e, 0x47])) return { mime: 'image/png', ext: 'png' }
  if (es([0x52, 0x49, 0x46, 0x46]) && es([0x57, 0x45, 0x42, 0x50], 8)) return { mime: 'image/webp', ext: 'webp' }
  if (es([0x25, 0x50, 0x44, 0x46])) return { mime: 'application/pdf', ext: 'pdf' }
  return null
}

async function leer(archivo: any) {
  if (!archivo || typeof archivo.arrayBuffer !== 'function' || !archivo.size || archivo.size > MAX_ARCHIVO) return null
  const bytes = new Uint8Array(await archivo.arrayBuffer())
  const tipo = tipoDe(bytes)
  return tipo && { bytes, ...tipo }
}

function horarios(v: unknown) {
  try {
    const lista = JSON.parse(typeof v === 'string' ? v : '[]')
    if (!Array.isArray(lista) || lista.length > 112) return []
    return lista
      .filter((x) => Number.isInteger(x?.dia) && Number.isInteger(x?.hora) && x.dia >= 1 && x.dia <= 7 && x.hora >= 7 && x.hora <= 22)
      .map((x) => ({ dia: x.dia, hora: x.hora }))
  } catch {
    return []
  }
}

export async function postular(servidor: any, form: { get(k: string): any }) {
  if (form.get('web')) return { status: 200, cuerpo: {} as Record<string, unknown> } // campo trampa para robots

  const anios = texto(form.get('anios_experiencia'), 2)
  const datos = {
    nombre: texto(form.get('nombre'), 200),
    correo: texto(form.get('correo'), 200).toLowerCase(),
    celular: texto(form.get('celular'), 40),
    ciudad: texto(form.get('ciudad'), 100) || null,
    presentacion: texto(form.get('presentacion'), 600) || null,
    formacion: texto(form.get('formacion'), 500) || null,
    nivel_ingles: texto(form.get('nivel_ingles'), 10) || null,
    anios_experiencia: /^\d{1,2}$/.test(anios) && Number(anios) <= 60 ? Number(anios) : null,
    demo_url: texto(form.get('demo_url'), 2000),
    disponibilidad: horarios(form.get('disponibilidad')),
  }
  if (!datos.nombre) return error(400, 'Write your full name')
  if (!CORREO.test(datos.correo)) return error(400, 'Write a valid email')
  if (datos.celular.replace(/\D/g, '').length < 9) return error(400, 'Write a valid mobile number')
  if (datos.nivel_ingles && !['B2', 'C1', 'C2', 'Native'].includes(datos.nivel_ingles)) return error(400, 'Choose your English level')
  if (!/^https:\/\/\S+$/.test(datos.demo_url)) return error(400, 'Paste the link to your demo class (it starts with https://)')
  if (!datos.disponibilidad.length) return error(400, 'Mark the hours you are available')

  const foto = await leer(form.get('foto'))
  if (!foto || !foto.mime.startsWith('image/')) return error(400, 'Add a photo (JPG, PNG or WEBP, up to 5 MB)')
  const cv = await leer(form.get('cv'))
  if (!cv || cv.mime !== 'application/pdf') return error(400, 'Add your CV as a PDF up to 5 MB')

  const { data, error: fallo } = await servidor.rpc('registrar_postulacion', { p_datos: datos })
  if (fallo) return fallo.message?.includes('DEMASIADAS') ? error(429, 'We are receiving too many applications. Try again in an hour.') : error(500, 'Could not save your application. Try again.')
  if (data.duplicado) return error(409, 'We already have an application with this email or mobile. Write to us on WhatsApp.')

  const rutas = { foto_path: `${data.id}/foto.${foto.ext}`, cv_path: `${data.id}/cv.${cv.ext}` }
  const bucket = servidor.storage.from('postulantes')
  const subidas = await Promise.all([
    bucket.upload(rutas.foto_path, foto.bytes, { contentType: foto.mime }),
    bucket.upload(rutas.cv_path, cv.bytes, { contentType: cv.mime }),
  ])
  const guardado = subidas.some((s: any) => s.error) ? { error: true } : await servidor.from('postulantes').update(rutas).eq('id', data.id)
  if (guardado.error) {
    // No quedan postulaciones a medias: se borra todo para que pueda reintentar.
    await bucket.remove(Object.values(rutas))
    await servidor.from('postulantes').delete().eq('id', data.id)
    return error(500, 'Could not upload your files. Try again.')
  }
  return { status: 200, cuerpo: { token: data.token } as Record<string, unknown> }
}
