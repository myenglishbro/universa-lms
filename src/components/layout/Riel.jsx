import { useState } from 'react'
import { Link } from 'react-router-dom'
import { agrupar, iconoSeccion, navItems } from '../../lib/menu'
import { puedeVer } from '../../lib/permisos'
import Icon from '../ui/Icon'

// Clic normal = navegación interna; con Ctrl/⌘/clic central el enlace se abre en otra pestaña.
const clicNormal = (e) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey
const enlazar = (onNavigate, id) => (e) => {
  if (!clicNormal(e)) return
  e.preventDefault()
  onNavigate(id)
}
const secciones = (rol) => agrupar(navItems.filter((i) => puedeVer(rol, i.id)))
const vistaLabel = { gestion: 'Administration', docente: 'Teacher portal', estudiante: 'Student portal' }

// Riel de secciones (solo computadora). Al pie, la cuenta: cambiar de vista y salir.
export default function Riel({ base, current, onNavigate, usuario, onSignOut, badges = {}, vistas = [], vista, onCambiarVista }) {
  const [cuenta, setCuenta] = useState(false)
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-24 flex-col items-center border-r border-white bg-white/60 py-4 backdrop-blur-xl print:hidden lg:flex">
      <img src="/favicon.svg" alt="Universa" className="mb-4 h-10 w-10 shrink-0" />
      <nav aria-label="Main menu" className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto">
        {secciones(usuario.rol).map((g) => {
          const on = g.items.some((i) => i.id === current)
          const nuevos = g.items.reduce((t, i) => t + (badges[i.id] ?? 0), 0)
          // Si la sección tiene un aviso, se entra directo a la pantalla que lo tiene.
          const destino = (g.items.find((i) => badges[i.id] > 0) ?? g.items[0]).id
          return (
            <Link
              key={g.nombre}
              to={`${base}/${destino}`}
              onClick={enlazar(onNavigate, on ? g.items[0].id : destino)}
              aria-current={on ? 'true' : undefined}
              className={`relative flex w-[4.75rem] shrink-0 flex-col items-center gap-1 rounded-2xl py-2.5 text-[13px] transition-colors ${g.nombre === 'Settings' ? 'mt-auto' : ''} ${on ? 'bg-brand-100 font-semibold text-brand-700' : 'font-medium text-slate-500 hover:bg-brand-50 hover:text-brand-700'}`}
            >
              <Icon name={iconoSeccion[g.nombre]} className="h-6 w-6" />
              {g.nombre}
              {nuevos > 0 && (
                <span aria-label={`${nuevos} unread`} className="absolute right-2 top-1 min-w-4 rounded-full bg-peach-500 px-1 text-center text-[10px] font-bold text-brand-900">
                  {nuevos}
                </span>
              )}
            </Link>
          )
        })}
      </nav>

      <div className="relative mt-2 shrink-0" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setCuenta(false)}>
        <button type="button" onClick={() => setCuenta(!cuenta)} aria-expanded={cuenta} aria-label="Account" className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-600 text-sm font-bold uppercase text-white">
          {usuario.email.charAt(0)}
        </button>
        {cuenta && (
          <div className="absolute bottom-0 left-full z-50 ml-3 w-64 rounded-2xl border border-brand-100 bg-white p-2 shadow-xl">
            <p className="truncate px-3 pt-1 text-sm font-semibold text-ink">{usuario.email}</p>
            <p className="px-3 pb-2 text-xs text-slate-500">{usuario.rol === 'admin' ? 'Administrator' : usuario.rol === 'rrhh' ? 'Human Resources' : 'Sales'}</p>
            {vistas.length > 1 &&
              vistas.map((v) => (
                <button key={v} type="button" onClick={() => onCambiarVista(v)} aria-current={vista === v ? 'true' : undefined} className={`block w-full rounded-xl px-3 py-2 text-left text-sm ${vista === v ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-600 hover:bg-slate-50'}`}>
                  {vistaLabel[v]}
                </button>
              ))}
            <button type="button" onClick={onSignOut} className="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-slate-100 px-3 py-2 text-left text-sm font-medium text-rose-600 hover:bg-rose-50">
              <Icon name="logout" className="h-4 w-4" /> Sign out
            </button>
          </div>
        )}
      </div>
    </aside>
  )
}

// Opciones de la sección actual, arriba de la pantalla (solo computadora; en celular están en el cajón).
export function Subsecciones({ base, current, onNavigate, rol, badges = {} }) {
  const grupo = secciones(rol).find((g) => g.items.some((i) => i.id === current))
  if (!grupo || grupo.items.length < 2) return null
  return (
    <nav aria-label={`${grupo.nombre} pages`} className="mb-6 hidden flex-wrap gap-1 print:hidden lg:flex">
      {grupo.items.map((i) => (
        <Link
          key={i.id}
          to={`${base}/${i.id}`}
          onClick={enlazar(onNavigate, i.id)}
          aria-current={i.id === current ? 'page' : undefined}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-base font-semibold transition-colors ${i.id === current ? 'bg-brand-600 text-white' : 'text-slate-500 hover:bg-brand-100 hover:text-brand-700'}`}
        >
          {i.label}
          {badges[i.id] > 0 && <span className="rounded-full bg-peach-500 px-1.5 text-xs text-brand-900">{badges[i.id]}</span>}
        </Link>
      ))}
    </nav>
  )
}
