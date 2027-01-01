// Algunos nombres se guardaron en español (p. ej. «Módulo 1»). Se muestran en inglés sin tocar el dato.
export const enIngles = (t) => (t ?? '').replace(/\bMódulos\b/g, 'Modules').replace(/\bMódulo\b/g, 'Module')

// Los niveles académicos se guardan en español; en pantalla se muestran en inglés.
const NIVELES = { Funcional: 'Functional', 'Básico': 'Basic', Intermedio: 'Intermediate', 'Intermedio Alto': 'Upper Intermediate', Avanzado: 'Advanced', Proficiente: 'Proficient' }
export const nivelEnIngles = (nombre) => NIVELES[nombre] ?? nombre
