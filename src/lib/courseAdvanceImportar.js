// Importar el temario desde un JSON (por ejemplo, convertido desde el PDF del Departamento Académico).
// Solo se reemplazan las clases que vienen en el archivo; las demás quedan como están. Si el archivo trae el temario
// completo con otra cantidad de clases ("complete": true), reemplaza toda la lista.

export const PEDIDO_JSON = (total) => `Convierte el PDF adjunto (Course Advance) a JSON. Responde SOLO con el JSON, sin explicaciones, con este formato:

{ "classes": [
  { "number": 1, "unit": "Unit 01", "activities": [ { "text": "Lesson A", "minutes": "30 min", "bold": false } ] }
] }

Reglas:
- "number" es el número de clase, de 1 a ${total}.
- "unit" es la unidad o sección de esa clase (por ejemplo "Unit 01" o "Evaluation 01").
- Copia cada actividad tal como está en el PDF, sin resumir ni traducir. "minutes" es opcional.
- Marca "bold": true en proyectos, tests y exámenes.
- Incluye todas las clases del PDF, sin saltarte ninguna.`

// Devuelve { lista, cambiadas } o lanza un Error con un mensaje claro. `lista` es la de la pantalla de organizar.
export function importarClases(lista, texto) {
  let datos
  try {
    datos = JSON.parse(String(texto).replace(/^\s*```(json)?|```\s*$/g, ''))
  } catch {
    throw new Error('This is not valid JSON. Copy the whole answer, from { to }.')
  }
  const clases = Array.isArray(datos) ? datos : datos?.classes
  if (!Array.isArray(clases) || !clases.length) throw new Error('The file has no "classes" list.')

  const completo = datos?.complete === true
  const nueva = completo ? clases.map((_, i) => ({ id: i, titulo: '', kind: 'unit', lines: [], seccion: null })) : [...lista]
  if (completo && clases.length > 400) throw new Error('Too many classes (400 maximum).')
  const vistos = new Set()
  for (const c of clases) {
    const n = Number(c?.number)
    if (!Number.isInteger(n) || n < 1 || n > nueva.length) throw new Error(`Class number "${c?.number}" is not between 1 and ${nueva.length}.`)
    if (vistos.has(n)) throw new Error(`Class ${n} appears twice.`)
    vistos.add(n)
    const lineas = (Array.isArray(c.activities) ? c.activities : [])
      .map((a) => (typeof a === 'string' ? { text: a } : a))
      .filter((a) => String(a?.text ?? '').trim())
      .map((a) => {
        const m = String(a.minutes ?? '').trim()
        return { t: String(a.text).trim().slice(0, 500), fw: a.bold ? 700 : 400, ...(m ? { m: (/^\d+$/.test(m) ? `${m} min` : m).slice(0, 20) } : {}) }
      })
    if (!lineas.length || lineas.length > 30) throw new Error(`Class ${n} needs between 1 and 30 activities.`)
    const unidad = String(c.unit ?? '').trim()
    const anterior = nueva[n - 1]
    const sub = String(c.section ?? '').trim() || (anterior.seccion?.title === unidad ? anterior.seccion.sub : '')
    nueva[n - 1] = { ...anterior, lines: lineas, ...(unidad ? { titulo: unidad, seccion: { title: unidad, sub } } : {}) }
    if (completo) {
      const evaluacion = lineas.some((l) => l.fw >= 700)
      const kind = /^intro/i.test(unidad) ? 'intro' : /^final/i.test(unidad) ? 'final' : evaluacion ? 'eval' : 'unit'
      Object.assign(nueva[n - 1], { kind, completo: true, note: String(c.note ?? '').trim().slice(0, 200), week: Number(c.week) || 0, month: Number(c.month) || 0 })
    }
  }
  return { lista: nueva, cambiadas: vistos.size, completo }
}
