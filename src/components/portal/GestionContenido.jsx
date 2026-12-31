import { useCallback, useRef, useState } from 'react'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import Card from '../ui/Card'
import Icon from '../ui/Icon'
import ContenidoCurso from './ContenidoCurso'
import LeccionForm from './LeccionForm'
import SeccionForm from './SeccionForm'
import useCarga from '../../hooks/useCarga'
import { agruparContenido, claseDeEnlace, moverId, tipoLabel } from '../../lib/recursos'
import { formatFecha } from '../../lib/salones'
import * as servicioReal from '../../services/portal'
import { subidaActiva, subirGrabacion } from '../../services/grabaciones'

function Accion({ icono, texto, etiqueta, onClick, disabled }) {
  return (
    <button
      type="button"
      title={etiqueta}
      aria-label={etiqueta}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-slate-600 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-30 disabled:hover:bg-transparent"
    >
      <Icon name={icono} className="h-4 w-4" />
      {texto}
    </button>
  )
}

// Gestión del contenido de un curso: secciones y lecciones (crear, editar, reordenar, ocultar). La usan el docente y la administración;
// los permisos los valida Supabase (docente asignado o administración).
export default function GestionContenido({ salonId, servicio = servicioReal }) {
  const cargarContenido = useCallback(() => servicio.contenidoDelCurso(salonId).then(agruparContenido), [servicio, salonId])
  const cargarSesiones = useCallback(() => servicio.sesionesDelSalon(salonId), [servicio, salonId])
  const contenido = useCarga(cargarContenido, [])
  const sesiones = useCarga(cargarSesiones, [])
  // El servidor decide en qué salones se ofrece «Upload recording»; si no responde, queda solo el enlace.
  const cargarSubida = useCallback(() => subidaActiva(salonId), [salonId])
  const subida = useCarga(cargarSubida, false)

  const [modal, setModal] = useState(null) // { tipo: 'seccion' | 'leccion', seccion?, leccion? }
  const [error, setError] = useState('')
  const enCurso = useRef(false)
  const [comoAlumno, setComoAlumno] = useState(false)
  const [elegida, setElegida] = useState(null)

  // Acción directa (ocultar, mover): evita repeticiones mientras se procesa y vuelve a leer el contenido.
  const ejecutar = async (fn) => {
    if (enCurso.current) return
    enCurso.current = true
    setError('')
    try {
      await fn()
      await contenido.recargar()
    } catch (e) {
      setError(e.message)
    } finally {
      enCurso.current = false
    }
  }
  const enModal = async (fn) => {
    await fn()
    await contenido.recargar()
    setModal(null)
  }

  const secciones = contenido.datos
  const idsSecciones = secciones.map((s) => s.id)
  const mover = (lista, id, delta, guardar) => {
    const nuevo = moverId(lista, id, delta)
    if (nuevo) ejecutar(() => guardar(nuevo))
  }

  const cambiarVista = (
    <Button variant="secondary" onClick={() => setComoAlumno(!comoAlumno)}>
      <Icon name={comoAlumno ? 'pencil' : 'eye'} className="h-4 w-4" /> {comoAlumno ? 'Back to editing' : 'Student view'}
    </Button>
  )

  // Vista de alumno: el mismo contenido sin lo oculto. No marca lecciones como vistas ni guarda nada.
  if (comoAlumno)
    return (
      <>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-50 px-4 py-3">
          <p className="text-sm text-brand-800">This is how students see the content. Hidden items do not appear.</p>
          {cambiarVista}
        </div>
        <ContenidoCurso
          secciones={secciones.filter((s) => !s.oculta).map((s) => ({ ...s, lecciones: s.lecciones.filter((l) => !l.oculta) }))}
          cargando={contenido.cargando}
          elegida={elegida}
          onElegir={setElegida}
          vistas={new Set()}
          onMarcar={() => {}}
          errorMarca=""
        />
      </>
    )

  return (
    <>
      {error && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500">Organize the course into sections and lessons. Hidden items are not deleted: they just stop being visible to students.</p>
        <div className="flex flex-wrap gap-2">
          {cambiarVista}
          <Button onClick={() => setModal({ tipo: 'seccion' })}>
            <Icon name="plus" className="h-4 w-4" /> New section
          </Button>
        </div>
      </div>
      {contenido.error && <p className="mb-4 text-sm text-red-600">Could not load the content: {contenido.error}</p>}
      {contenido.cargando ? (
        <p className="py-10 text-center text-sm text-slate-500">Loading…</p>
      ) : secciones.length === 0 ? (
        !contenido.error && (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
            Start by creating a section (for example “Week 1”) and publish your recordings and materials inside it.
          </p>
        )
      ) : (
        <div className="space-y-4">
          {secciones.map((s, i) => (
            <Card key={s.id} className={s.oculta ? 'opacity-70' : ''}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  {s.titulo} {s.oculta && <Badge color="slate">Hidden</Badge>}
                </h2>
                <div className="flex flex-wrap items-center">
                  <Accion icono="up" texto="Up" etiqueta={`Move section ${s.titulo} up`} disabled={i === 0} onClick={() => mover(idsSecciones, s.id, -1, (ids) => servicio.reordenarSecciones(salonId, ids))} />
                  <Accion icono="down" texto="Down" etiqueta={`Move section ${s.titulo} down`} disabled={i === secciones.length - 1} onClick={() => mover(idsSecciones, s.id, 1, (ids) => servicio.reordenarSecciones(salonId, ids))} />
                  <Accion icono="pencil" texto="Edit" etiqueta={`Edit section ${s.titulo}`} onClick={() => setModal({ tipo: 'seccion', seccion: s })} />
                  <Accion icono={s.oculta ? 'eye' : 'eyeoff'} texto={s.oculta ? 'Show' : 'Hide'} etiqueta={`${s.oculta ? 'Show' : 'Hide'} section ${s.titulo}`} onClick={() => ejecutar(() => servicio.ocultarSeccion(s.id, !s.oculta))} />
                </div>
              </div>
              {s.lecciones.length === 0 ? (
                <p className="px-4 py-3 text-sm text-slate-400">No lessons.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {s.lecciones.map((l, j) => {
                    const ids = s.lecciones.map((x) => x.id)
                    return (
                      <li key={l.id} className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 ${l.oculta ? 'opacity-60' : ''}`}>
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                            <Icon name={claseDeEnlace(l.url)?.icono ?? 'link'} className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-base font-medium text-slate-900">
                              {l.titulo} {l.oculta && <Badge color="slate">Hidden</Badge>}
                            </p>
                            <p className="text-xs text-slate-500">
                              {tipoLabel(l.tipo)}
                              {l.sesionFecha && ` · Class of ${formatFecha(l.sesionFecha)}`}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center">
                          <Accion icono="up" texto="Up" etiqueta={`Move lesson ${l.titulo} up`} disabled={j === 0} onClick={() => mover(ids, l.id, -1, (n) => servicio.reordenarLecciones(s.id, n))} />
                          <Accion icono="down" texto="Down" etiqueta={`Move lesson ${l.titulo} down`} disabled={j === s.lecciones.length - 1} onClick={() => mover(ids, l.id, 1, (n) => servicio.reordenarLecciones(s.id, n))} />
                          <Accion icono="pencil" texto="Edit" etiqueta={`Edit lesson ${l.titulo}`} onClick={() => setModal({ tipo: 'leccion', seccion: s, leccion: l })} />
                          <Accion icono={l.oculta ? 'eye' : 'eyeoff'} texto={l.oculta ? 'Show' : 'Hide'} etiqueta={`${l.oculta ? 'Show' : 'Hide'} lesson ${l.titulo}`} onClick={() => ejecutar(() => servicio.ocultarLeccion(l.id, !l.oculta))} />
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
              <div className="border-t border-slate-100 px-4 py-2">
                <Button variant="ghost" className="min-h-11 px-3 text-base" onClick={() => setModal({ tipo: 'leccion', seccion: s })}>
                  <Icon name="plus" className="h-4 w-4" /> Add lesson
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}


      {modal?.tipo === 'seccion' && (
        <SeccionForm
          seccion={modal.seccion}
          onClose={() => setModal(null)}
          onSave={(titulo) => enModal(() => servicio.guardarSeccion(modal.seccion?.id ?? null, salonId, titulo))}
        />
      )}
      {modal?.tipo === 'leccion' && (
        <LeccionForm
          leccion={modal.leccion}
          sesiones={sesiones.datos}
          subir={subida.datos ? (o) => subirGrabacion({ ...o, salonId }) : undefined}
          onClose={() => setModal(null)}
          onSave={(v) => enModal(() => servicio.guardarLeccion(modal.leccion?.id ?? null, modal.seccion.id, v))}
        />
      )}
    </>
  )
}
