import { generarCourseAdvance } from './courseAdvanceBuild.js'

// Course Advance por defecto: documento (Drive, carpeta «GRUPAL CONTINUO | 120H») según nivel y estructura semanal.
// Se identifica por el código de nivel del catálogo y por «clases por semana × minutos por clase».
// Master (C11-C12) no tiene documento. Los salones particulares no usan este atajo.
const d = (id) => `https://drive.google.com/file/d/${id}/view?usp=drive_link`

// clave = `${clases}x${minutos}`: 5x60 (1 h diaria), 3x90, 3x120, 2x180.
const documentos = {
  funcional: { '5x60': '1KVThPwXWiF_PRh-pZkkRDo1-c5c7XFjh', '3x90': '1VnV_eVeGj86lLB75juN7Mk9FVKKnvfSo', '3x120': '1aHxV5uSi_uAFQTN2hEfCk1KVmGg0pyQN', '2x180': '1Gli6P6HsBzfHCgv2HQcaMHTm08DUCnfO' },
  basico: { '5x60': '11KZjYdQG4Q5zh2W8TP3fL0sdJGZuLhBc', '3x90': '1Ah850oHpCTvljjam4DMUVIZb0z4Rgaib', '3x120': '1Lyv1rCAhEZhM_66MmR3A2x4ex4yU9-3r', '2x180': '1eWLzvoY391oP1YsuQlc3XMVGhJahMRyh' },
  intermedio: { '5x60': '1zpWeJ8qyBmAeN1Hhl8AFn9n3bgGDVPpv', '3x90': '1UyYv0gnpVoz3dKXswtahqPinoW0nLr54', '3x120': '1NZtfy9oJO9MXBrK8JywWhc510_IYs5GS', '2x180': '1xJOQ1HbSuChKP6tc8dgmK9TntqwBJZ8z' },
  intermedio_alto: { '5x60': '1f8MgH51fe6GXVWlLW4DT3IqOlRtzkdvv', '3x90': '1AUGAKBLpPws65J2nHpxT4rMPwLYZyi0_', '3x120': '12-L7TmYuAJYwdjNrMMB5wVPRgOelFrEL', '2x180': '1H7074Iv0Z848xqvUwUIA-nZmtoc0q0Ff' },
  avanzado: { '2x180': '1bD66anqNt3daPVuipLoPexzjXB-E1dsu', '3x120': '10bTiR-ZD-qsFv4HVWMruPH9bNn9pN2yf', '3x90': '1rt1j6rK9E4ul7SgAlH0ajYQdKbTP2Zxs', '5x60': '1NqwhAif1ebGjSmaeiGMywzdFQDC_2WQm' },
  proficiency: { '5x60': '1oQPhv-pI2CN6PZLc_8AXZiKlciYEVhiw', '3x90': '1JKFT8S-Q1eDdRxHLnx8rB5MC8ab-wLwv', '3x120': '1TqldZqMK9K7P9rTns__B4UiJLxDkXymb', '2x180': '14EOR0B2ndOpFigcU501fCcFrmODTjxCE' },
}

// `clases` = clases por semana; `minutos` = duración de cada una. Devuelve '' si no hay documento para esa combinación.
export function courseAdvanceUrl(nivelCodigo, clases, minutos) {
  const id = documentos[nivelCodigo]?.[`${Number(clases)}x${Number(minutos)}`]
  return id ? d(id) : ''
}

// Estructura semanal del salón: la frecuencia elegida manda; sin frecuencia se usa la del plan académico.
// Solo cuenta si todas las clases de la semana duran lo mismo.
export function estructuraSemanal({ frecuencia, plan }) {
  if (frecuencia?.minutos?.length) {
    const [m] = frecuencia.minutos
    return frecuencia.minutos.every((x) => Number(x) === Number(m)) ? { clases: frecuencia.minutos.length, minutos: Number(m) } : null
  }
  if (plan) return { clases: plan.sesionesSemana, minutos: plan.minutos }
  return null
}

// ¿El salón es privado (paquete de horas, 1 a 1)? Los privados usan el Course Advance «Acelerado privado» (80 h), no el grupal (120 h).
// `p` = { paquete (la base dice que es de un paquete), capacidad, modalidadCodigo, formato (de la frecuencia), nombre }.
// Sin respuesta de la base se deduce: capacidad 1, modalidad «Acelerado Privado 1 a 1», frecuencia privada o el nombre «Private · …» que se pone a los salones de paquete.
export function esSalonPrivado(p) {
  return Boolean(p?.paquete) || Number(p?.capacidad) === 1 || p?.modalidadCodigo === 'acelerado' || p?.formato === 'privado' || /^private\b/i.test(String(p?.nombre ?? '').trim())
}

// ---- Course Advance virtual: contenido de cada clase del aula ----
const NIVEL_GENERADOR = { funcional: 'functional', basico: 'basic', intermedio: 'intermediate', intermedio_alto: 'upper', avanzado: 'advanced', proficiency: 'proficient', master: 'master' }

// Genera el Course Advance del aula a partir de sus datos. Devuelve null si no corresponde (nivel o duración sin documento).
// `p` = { nivelCodigo, minutos, tipoAlumno, capacidad }
export function courseAdvanceDeSalon(p) {
  const nivel = NIVEL_GENERADOR[p?.nivelCodigo]
  if (!nivel || !p.minutos) return null
  return generarCourseAdvance({ nivel, min: Number(p.minutos), tipo: p.tipoAlumno === 'continuo' ? 'continuo' : 'nuevo', grupo: Number(p.capacidad) > 0 && Number(p.capacidad) <= 4 ? 'small' : 'large', desdeCiclo: p.cicloDesde ?? null, hastaCiclo: p.cicloHasta ?? null, privado: esSalonPrivado(p) })
}

// Asigna a cada clase del calendario su contenido del Course Advance, por número de clase dada:
// las canceladas y las clases extra no avanzan el temario; la recuperación ocupa el lugar de la clase cancelada.
// `sesiones`: [{ id, fecha, hora, tipo, cancelada }]. Devuelve Map(id → { numero, clase }).
export function contenidoPorSesion(ca, sesiones) {
  const mapa = new Map()
  if (!ca) return mapa
  sesiones
    .filter((s) => !s.cancelada && s.tipo !== 'extra')
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora))
    .forEach((s, i) => {
      if (ca.clases[i]) mapa.set(s.id, { numero: i + 1, clase: ca.clases[i] })
    })
  return mapa
}
