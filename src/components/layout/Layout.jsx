import { useState } from 'react'
import Sidebar from './Sidebar'
import Riel, { Subsecciones } from './Riel'
import Icon from '../ui/Icon'

const COLAPSO_KEY = 'universa:menu-colapsado'
const leerColapso = () => {
  try {
    return localStorage.getItem(COLAPSO_KEY) === '1'
  } catch {
    return false
  }
}

export default function Layout({ base, current, onNavigate, usuario, onSignOut, items, badges, vistas, vista, onCambiarVista, children }) {
  const [open, setOpen] = useState(false)
  const [colapsado, setColapsado] = useState(leerColapso)
  const alternar = () =>
    setColapsado((c) => {
      try {
        localStorage.setItem(COLAPSO_KEY, c ? '0' : '1')
      } catch {
        /* sin almacenamiento: solo dura esta sesión */
      }
      return !c
    })

  // El panel de gestión usa el riel de secciones; los portales conservan su menú lateral.
  const panel = base === '/panel'

  const navigate = (id) => {
    onNavigate(id)
    setOpen(false)
  }

  return (
    <div className="fondo-aurora min-h-screen print:bg-none">
      {panel && <Riel base={base} current={current} onNavigate={navigate} usuario={usuario} onSignOut={onSignOut} badges={badges} vistas={vistas} vista={vista} onCambiarVista={onCambiarVista} />}
      <Sidebar
        soloMovil={panel}
        base={base}
        current={current}
        onNavigate={navigate}
        open={open}
        onClose={() => setOpen(false)}
        colapsado={!panel && colapsado}
        onAlternarColapso={panel ? undefined : alternar}
        usuario={usuario}
        onSignOut={onSignOut}
        items={items}
        badges={badges}
        vistas={vistas}
        vista={vista}
        onCambiarVista={(v) => {
          onCambiarVista(v)
          setOpen(false)
        }}
      />

      <div className={`transition-[padding] duration-200 print:pl-0 ${panel ? 'lg:pl-24' : colapsado ? 'lg:pl-[4.5rem]' : 'lg:pl-64'}`}>
        {/* Barra superior solo en móvil */}
        <header className="flex h-14 items-center gap-3 bg-brand-700 px-4 lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Open menu" className="text-brand-100">
            <Icon name="menu" className="h-6 w-6" />
          </button>
          <img src="/landing/logo.png" alt="Universa" className="h-6 w-auto" />
        </header>

        <main className="mx-auto max-w-6xl p-4 sm:p-6 lg:max-w-7xl lg:py-5">
          {panel && <Subsecciones base={base} current={current} onNavigate={navigate} rol={usuario.rol} badges={badges} />}
          {children}
        </main>
      </div>
    </div>
  )
}
