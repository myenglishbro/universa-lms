// Resultado de cada estudiante en el ciclo que termina su salón: aprobó (70 o más, igual que el informe de notas) o no.
// La nota sale de la matriz del salón (misma cuenta oficial que el informe: ciclo sobre 100, redondeo único, aprueba con 70).
import { NOTA_MINIMA, clasificarNota } from './evaluaciones.js'
import { nivelDeCiclo } from './curriculo.js'

export const GRUPOS = {
  aprobo: { etiqueta: 'Passed', tono: 'brand' },
  desaprobo: { etiqueta: 'Did not pass', tono: 'rose' },
  pendiente: { etiqueta: 'Pending', tono: 'slate' },
}

// Estado de un estudiante: { grupo: 'aprobo' | 'desaprobo' | 'pendiente', nota (oficial o null), detalle, ciclo }.
// Solo cuenta como resultado cuando el ciclo está completo (sin notas parciales); si no, queda pendiente.
export function resultadoDelCiclo(alumnoMatriz, ciclo = null) {
  const ciclos = alumnoMatriz?.resumen?.ciclos ?? []
  const evaluados = ciclos.filter((c) => Number(c.escala_evaluada) > 0)
  const c = (ciclo != null ? ciclos.find((x) => Number(x.ciclo) === Number(ciclo)) : null) ?? evaluados[evaluados.length - 1] ?? null
  if (!c || !(Number(c.escala_evaluada) > 0)) return { grupo: 'pendiente', nota: null, detalle: 'No published grades yet', ciclo: c?.ciclo ?? ciclo }
  const k = clasificarNota(c.puntos)
  if (c.parcial) return { grupo: 'pendiente', nota: k.oficial, detalle: `Partial grade (${k.oficial}): some grades are still missing`, ciclo: c.ciclo }
  return { grupo: k.oficial >= NOTA_MINIMA ? 'aprobo' : 'desaprobo', nota: k.oficial, detalle: k.etiqueta, ciclo: c.ciclo }
}

// Une matriz + contactos de un salón en filas de estudiantes con su resultado.
export function filasResultado(salon, matriz, contactos = []) {
  const por = new Map(contactos.map((c) => [c.id, c]))
  const ciclo = salon.cicloHasta === '' || salon.cicloHasta == null ? null : Number(salon.cicloHasta)
  return (matriz?.alumnos ?? []).map((a) => {
    const c = por.get(a.alumno_id) ?? {}
    return { alumnoId: a.alumno_id, nombre: a.nombre ?? c.nombre ?? '', telefono: c.telefono ?? '', correo: c.correo ?? '', salonId: salon.id, codigo: salon.codigo, salon: salon.nombre, ...resultadoDelCiclo(a, ciclo) }
  })
}

// Teléfono para wa.me: solo dígitos; 9 dígitos = celular de Perú (se antepone 51). '' si no sirve.
export function telefonoWa(tel) {
  const d = String(tel ?? '').replace(/\D/g, '')
  if (d.length === 9) return `51${d}`
  return d.length >= 10 && d.length <= 15 ? d : ''
}

// Mensaje listo para enviar (el equipo lo revisa y lo manda).
export function mensajeResultado(f) {
  const nombre = String(f.nombre).trim().split(/\s+/)[0] || ''
  const ciclo = f.ciclo != null ? `ciclo ${f.ciclo}` : 'ciclo'
  const sig = f.ciclo != null ? nivelDeCiclo(Number(f.ciclo) + 1) : null
  if (f.grupo === 'aprobo') {
    return `Hola ${nombre}, ¡felicitaciones! Aprobaste el ${ciclo} (${f.salon}) con una nota de ${f.nota}/100. ${Number(f.ciclo) % 2 === 0 && sig ? `Ya puedes continuar con el siguiente nivel (${sig.nombre}). ` : 'Ya puedes continuar con el siguiente ciclo. '}Cuéntanos si quieres que te ayudemos con tu matrícula. ¡Gracias por estudiar con nosotros!`
  }
  if (f.grupo === 'desaprobo') {
    return `Hola ${nombre}, te escribimos por tu resultado del ${ciclo} (${f.salon}): la nota fue ${f.nota}/100 y la mínima para aprobar es ${NOTA_MINIMA}. Queremos apoyarte para que sigas avanzando: ¿podemos coordinar contigo los pasos a seguir (reforzamiento y siguiente ciclo)? Quedamos atentos a tu respuesta.`
  }
  return `Hola ${nombre}, te escribimos sobre tu avance en el ${ciclo} (${f.salon}). Tus notas aún se están completando; te avisaremos apenas esté tu resultado final.`
}

export const enlaceWhatsapp = (f) => (telefonoWa(f.telefono) ? `https://wa.me/${telefonoWa(f.telefono)}?text=${encodeURIComponent(mensajeResultado(f))}` : '')
export const enlaceCorreo = (f) =>
  f.correo ? `mailto:${encodeURIComponent(f.correo)}?subject=${encodeURIComponent(`Resultado de tu ciclo — ${f.salon}`)}&body=${encodeURIComponent(mensajeResultado(f))}` : ''

export function resumenResultados(filas) {
  const r = { aprobo: 0, desaprobo: 0, pendiente: 0 }
  for (const f of filas) r[f.grupo]++
  return r
}
