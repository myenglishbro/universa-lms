// Algunos nombres se guardaron en español (p. ej. «Módulo 1»). Se muestran en inglés sin tocar el dato.
export const enIngles = (t) => (t ?? '').replace(/\bMódulos\b/g, 'Modules').replace(/\bMódulo\b/g, 'Module')
