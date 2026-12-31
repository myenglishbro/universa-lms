// Menú del panel de gestión en 6 secciones. En computadora: riel con las secciones y, arriba de la pantalla, sus opciones.
// En celular, el cajón muestra las mismas secciones con sus opciones. El orden de la lista es el orden en pantalla.
export const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: 'home', grupo: 'Home' },
  { id: 'tickets', label: 'Task Board', icon: 'list', grupo: 'Home' },
  { id: 'agenda', label: 'Agenda', icon: 'calendar', grupo: 'Home' },
  { id: 'anuncios', label: 'Announcements', icon: 'flag', soloAdmin: true, grupo: 'Home' },

  { id: 'salones', label: 'Group classrooms', icon: 'building', grupo: 'Classes' },
  { id: 'paquetes', label: 'Hour packages', icon: 'box', grupo: 'Classes' },
  { id: 'archivo', label: 'Cycle archive', icon: 'copy', soloAdmin: true, grupo: 'Classes' },
  { id: 'grabaciones', label: 'Recordings', icon: 'box', soloAdmin: true, grupo: 'Classes' },

  { id: 'estudiantes', label: 'Students', icon: 'users', grupo: 'People' },
  { id: 'docentes', label: 'Teachers', icon: 'teacher', grupo: 'People' },
  { id: 'postulantes', label: 'Applicants', icon: 'inbox', soloAdmin: true, grupo: 'People' },
  { id: 'registros', label: 'Registered teachers', icon: 'userplus', soloAdmin: true, grupo: 'People' },

  { id: 'evaluaciones', label: 'Assessments', icon: 'doc', soloAdmin: true, grupo: 'Content' },
  { id: 'ejercicios', label: 'Exercise bank', icon: 'pen', soloAdmin: true, grupo: 'Content' },
  { id: 'zonas', label: 'Teacher & Student Zone', icon: 'book', soloAdmin: true, grupo: 'Content' },

  { id: 'horas', label: 'Teacher hours', icon: 'clock', grupo: 'Reports' },
  { id: 'bonificaciones', label: 'Bonuses & Deductions', icon: 'chart', soloAdmin: true, grupo: 'Reports' },
  { id: 'encuestas', label: 'Class feedback', icon: 'check', soloAdmin: true, grupo: 'Reports' },
  { id: 'supervision', label: 'Class supervision', icon: 'check', soloAdmin: true, grupo: 'Reports' },
  { id: 'coordinador', label: 'Coordinator scorecard', icon: 'chart', soloAdmin: true, grupo: 'Reports' },

  { id: 'frecuencias', label: 'Frequencies', icon: 'clock', soloAdmin: true, grupo: 'Settings' },
  { id: 'feriados', label: 'Holidays', icon: 'flag', grupo: 'Settings' },
  { id: 'usuarios', label: 'Staff users', icon: 'key', soloAdmin: true, grupo: 'Settings' },
]

export const iconoSeccion = { Home: 'home', Classes: 'building', People: 'users', Content: 'book', Reports: 'chart', Settings: 'wrench' }

// Agrupa conservando el orden: [{ nombre, items }]. Una sección sin opciones visibles no aparece.
export function agrupar(visibles) {
  const grupos = []
  for (const item of visibles) {
    const ultimo = grupos[grupos.length - 1]
    if (ultimo && ultimo.nombre === item.grupo) ultimo.items.push(item)
    else grupos.push({ nombre: item.grupo, items: [item] })
  }
  return grupos
}
