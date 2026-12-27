// UNIVERSA · Lógica de la Edge Function `postulacion` (sin dependencias de Deno, para poder probarla).
// Formulario público de postulantes: valida los datos y los archivos, crea la fila y sube foto y CV a un bucket privado.
// Crea la cuenta del postulante (sin acceso a datos académicos). La contraseña no se guarda ni se registra, y no hay logs.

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

  // Con `token` se completa un perfil que ya existe: lo que ya está guardado no se vuelve a exigir.
  const token = texto(form.get('token'), 36)
  let previo: any = null
  if (token) {
    const r = /^[0-9a-f-]{36}$/i.test(token) ? await servidor.rpc('datos_para_completar', { p_token: token }) : null
    if (!r?.data) return error(404, 'This link is no longer valid. Write to us on WhatsApp.')
    previo = r.data
  }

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
  if ((datos.demo_url || !previo?.demo_url) && !/^https:\/\/\S+$/.test(datos.demo_url)) return error(400, 'Paste the link to your demo class (it starts with https://)')
  if (!datos.disponibilidad.length) return error(400, 'Mark the hours you are available')

  // Un archivo solo se exige si aún no hay uno; si llega, debe ser válido.
  const foto = await leer(form.get('foto'))
  if ((form.get('foto') || !previo?.tiene_foto) && !foto?.mime.startsWith('image/')) return error(400, 'Add a photo (JPG, PNG or WEBP, up to 5 MB)')
  const cv = await leer(form.get('cv'))
  if ((form.get('cv') || !previo?.tiene_cv) && cv?.mime !== 'application/pdf') return error(400, 'Add your CV as a PDF up to 5 MB')

  // La cuenta se crea antes de guardar: si el correo ya tiene una, no se toca nada.
  const conCuenta = Boolean(previo?.tiene_cuenta)
  const correo = previo?.correo || datos.correo
  let usuario = ''
  if (!conCuenta) {
    const clave = typeof form.get('password') === 'string' ? form.get('password') : ''
    if (clave.length < 8 || clave.length > 72 || !/[A-Za-z]/.test(clave) || !/[0-9]/.test(clave) || clave.toLowerCase() === correo)
      return error(400, 'Your password needs at least 8 characters, with letters and numbers')
    const alta = await servidor.auth.admin.createUser({ email: correo, password: clave, email_confirm: true })
    if (alta.error) {
      const existe = alta.error.code === 'email_exists' || /already|registered|exists/i.test(alta.error.message ?? '')
      return existe ? error(409, 'You already have an account with this email. Sign in.') : error(500, 'Could not create your account. Try again.')
    }
    usuario = alta.data.user.id
  }
  const deshacer = async () => {
    if (usuario) await servidor.auth.admin.deleteUser(usuario)
  }

  let id: string
  let enlace = token
  if (token) {
    const r = await servidor.rpc('completar_postulacion', { p_token: token, p_datos: { ...datos, demo_url: datos.demo_url || null } })
    if (r.error) {
      await deshacer()
      return r.error.message?.includes('CORREO') ? error(409, 'That email belongs to another application. Write to us on WhatsApp.') : error(500, 'Could not save your profile. Try again.')
    }
    id = r.data
  } else {
    const { data, error: fallo } = await servidor.rpc('registrar_postulacion', { p_datos: datos })
    if (fallo || data.duplicado) {
      await deshacer()
      if (data?.duplicado) return error(409, 'We already have an application with this email or mobile. Write to us on WhatsApp.')
      return fallo.message?.includes('DEMASIADAS') ? error(429, 'We are receiving too many applications. Try again in an hour.') : error(500, 'Could not save your application. Try again.')
    }
    id = data.id
    enlace = data.token
  }
  if (usuario) {
    const vinculo = await servidor.rpc('vincular_cuenta_postulante', { p_id: id, p_user: usuario })
    if (vinculo.error) {
      await deshacer()
      if (!token) await servidor.from('postulantes').delete().eq('id', id)
      return error(500, 'Could not create your account. Try again.')
    }
  }

  const archivos = [
    foto && { columna: 'foto_path', ruta: `${id}/foto.${foto.ext}`, ...foto },
    cv && { columna: 'cv_path', ruta: `${id}/cv.${cv.ext}`, ...cv },
  ].filter(Boolean) as { columna: string; ruta: string; bytes: Uint8Array; mime: string }[]
  if (archivos.length) {
    const bucket = servidor.storage.from('postulantes')
    const subidas = await Promise.all(archivos.map((x) => bucket.upload(x.ruta, x.bytes, { contentType: x.mime, upsert: true })))
    const guardado = subidas.some((x: any) => x.error)
      ? { error: true }
      : await servidor.from('postulantes').update({ ...Object.fromEntries(archivos.map((x) => [x.columna, x.ruta])), ...(token ? {} : { etapa: 'validacion' }) }).eq('id', id)
    if (guardado.error) {
      // Una postulación nueva no queda a medias: se borra para que pueda reintentar. Un perfil existente no se toca.
      if (!token) {
        await bucket.remove(archivos.map((x) => x.ruta))
        await servidor.from('postulantes').delete().eq('id', id)
        await deshacer()
      }
      return error(500, 'Could not upload your files. Try again.')
    }
  }
  return { status: 200, cuerpo: { token: enlace } as Record<string, unknown> }
}
