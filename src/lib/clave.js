// Reglas de contraseña. La contraseña inicial la valida también la Edge Function (mismas reglas); Supabase Auth guarda solo su hash.
export const CLAVE_MIN = 8

// Devuelve el mensaje de error o '' si la contraseña es aceptable.
export function validarClaveNueva(clave, correo = '') {
  if (!clave || clave.length < CLAVE_MIN) return `Must be at least ${CLAVE_MIN} characters long`
  if (clave.length > 72) return 'It is too long (maximum 72 characters)'
  if (correo && clave.toLowerCase() === correo.toLowerCase()) return 'It cannot be the same as the email'
  if (!/[A-Za-z]/.test(clave) || !/[0-9]/.test(clave)) return 'It must combine letters and numbers'
  return ''
}

const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789' // sin caracteres que se confunden (0/O, 1/l/I)

// Contraseña inicial aleatoria y legible, generada en el navegador (no se guarda ni se envía a ningún lado hasta crear el acceso).
export function generarClave(largo = 12, cripto = globalThis.crypto) {
  for (;;) {
    const bytes = cripto.getRandomValues(new Uint32Array(largo))
    const clave = Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join('')
    if (!validarClaveNueva(clave)) return clave
  }
}

// Contraseña de estudiante que usa Universa (la misma para el portal y para SPARK):
// número de documento + iniciales de nombres y apellidos (la primera en mayúscula, las demás en minúscula) + «_».
// Ejemplo: 42495303 + «Hbem» + «_». Las partículas («de», «la»…) no cuentan. Devuelve '' si falta el documento o el nombre.
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y'])

export function claveDeEstudiante(e) {
  const documento = String(e?.numero_documento ?? '').replace(/\s+/g, '')
  const completo = [e?.nombres, e?.apellidos].filter(Boolean).join(' ') || e?.nombre || ''
  const iniciales = completo
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((p) => p && !PARTICULAS.has(p))
    .map((p) => p[0])
    .join('')
  if (!documento || !iniciales) return ''
  return `${documento}${iniciales[0].toUpperCase()}${iniciales.slice(1)}_`
}

// Usuario de SPARK: nombre completo en mayúsculas, sin espacios ni tildes. Ejemplo: MERYLUZSANCHEZSUAREZ.
export function usuarioSpark(e) {
  const completo = [e?.nombres, e?.apellidos].filter(Boolean).join(' ') || e?.nombre || ''
  return completo
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
}

// Texto listo para enviar al estudiante.
export const mensajeAcceso = ({ nombre, correo, clave, url }) =>
  `Hola ${nombre}, estos son tus accesos.\n\n*Plataforma Universa*\n${url}\nUsuario: ${correo}\nContraseña: ${clave}\n\n*SPARK (National Geographic Learning)*\nUsuario: ${usuarioSpark({ nombre })}\nContraseña: ${clave} (la misma de la Plataforma)\n\nTu libro digital queda disponible cuando National Geographic Learning active tu código: te avisaremos por WhatsApp.`
