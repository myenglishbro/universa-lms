import { useCallback, useState } from 'react'
import Button from '../ui/Button'
import Field from '../ui/Field'
import Icon from '../ui/Icon'
import Modal from '../ui/Modal'
import SubirGrabacion from './SubirGrabacion'
import useCarga from '../../hooks/useCarga'
import { agruparContenido, validarEnlace } from '../../lib/recursos'
import { seccionSugerida, tituloDeClase, fechaCorta } from '../../lib/subidaRapida'
import { subidaActiva, subirGrabacion } from '../../services/grabaciones'
import * as servicioReal from '../../services/portal'

// Secciones visibles del curso. Si no hay ninguna, se crea una al publicar.
function useSecciones(salonId, servicio) {
  const cargar = useCallback(() => servicio.contenidoDelCurso(salonId).then(agruparContenido), [servicio, salonId])
  const { datos, error } = useCarga(cargar, null)
  return { secciones: datos, error }
}

const asegurarSeccion = async (servicio, salonId, id, nombre) => id || (await servicio.guardarSeccion(null, salonId, nombre))

function SelectorSeccion({ secciones, valor, onChange, porDefecto, disabled }) {
  const visibles = (secciones ?? []).filter((s) => !s.oculta)
  return (
    <Field
      label="Section"
      value={valor}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      options={visibles.length ? visibles.map((s) => ({ value: s.id, label: s.titulo })) : [{ value: '', label: `${porDefecto} (will be created)` }]}
    />
  )
}

function Hecho({ titulo, texto, onClose }) {
  return (
    <div className="space-y-4 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
        <Icon name="check" className="h-8 w-8" />
      </span>
      <p role="status" className="text-lg font-bold text-slate-900">
        “{titulo}” is published
      </p>
      <p className="text-sm text-slate-600">{texto}</p>
      <Button type="button" className="min-h-12 w-full text-base" onClick={onClose}>
        <Icon name="check" className="h-5 w-5" /> Done
      </Button>
    </div>
  )
}

// Ventana «Upload recording» de una clase sin grabación. `pendientes`: clases dictadas sin grabación, la más reciente primero.
export default function VentanaGrabacion({ salonId, pendientes, sesionInicial, servicio = servicioReal, onClose, onCambio }) {
  const { secciones, error: errorSecciones } = useSecciones(salonId, servicio)
  const cargarSubida = useCallback(() => subidaActiva(salonId).catch(() => false), [salonId])
  const subida = useCarga(cargarSubida, null)
  // La lista se fija al abrir: al publicar, la clase deja de estar pendiente.
  const [clases] = useState(pendientes)
  const [sesionId, setSesionId] = useState(sesionInicial ?? clases[0]?.sesion_id ?? '')
  const clase = clases.find((c) => c.sesion_id === sesionId)
  const [propio, setPropio] = useState(null) // título escrito a mano; si no, sigue a la clase
  const titulo = propio ?? (clase ? tituloDeClase(clase) : '')
  const [elegida, setElegida] = useState(null)
  const seccionId = elegida ?? seccionSugerida(secciones ?? [])
  const [enlace, setEnlace] = useState('')
  const [subido, setSubido] = useState('') // enlace del video que ya llegó a Drive
  const [subiendo, setSubiendo] = useState(false)
  const [publicando, setPublicando] = useState(false)
  const [publicada, setPublicada] = useState(false)
  const [error, setError] = useState('')

  const publicar = async (url) => {
    setPublicando(true)
    setError('')
    try {
      const seccion = await asegurarSeccion(servicio, salonId, seccionId, 'Class recordings')
      await servicio.guardarLeccion(null, seccion, { titulo: titulo.trim(), descripcion: '', tipo: 'grabacion', url, sesionId })
      setPublicada(true)
      await onCambio?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setPublicando(false)
    }
  }
  const pegar = (e) => {
    e.preventDefault()
    const url = enlace.trim()
    const mal = !titulo.trim() ? 'Write the title' : validarEnlace(url, 'grabacion')
    if (mal) return setError(mal)
    publicar(url)
  }
  const ocupado = subiendo || publicando
  const cerrar = () => !ocupado && onClose()

  const conEnlace = (
    <form onSubmit={pegar} className="space-y-3">
      <Field label="Recording link" type="url" value={enlace} onChange={(e) => setEnlace(e.target.value)} placeholder="Google Drive, YouTube or Vimeo" />
      <Button type="submit" className="min-h-12 w-full text-base" disabled={ocupado || !enlace.trim()}>
        <Icon name="check" className="h-5 w-5" /> {publicando ? 'Publishing…' : 'Publish recording'}
      </Button>
    </form>
  )

  return (
    <Modal title="Upload recording" onClose={cerrar}>
      {publicada ? (
        <Hecho titulo={titulo} texto={subido ? 'Google Drive is still processing the video: students may see a “processing” message for a while. You do not need to upload it again.' : 'Students can see it now.'} onClose={onClose} />
      ) : errorSecciones ? (
        <p className="text-sm text-red-600">Could not load the course: {errorSecciones}</p>
      ) : !secciones || subida.cargando ? (
        <p className="py-6 text-center text-sm text-slate-500">Loading…</p>
      ) : clases.length === 0 ? (
        <p className="py-4 text-center text-base text-slate-600">Every class you have taught already has a recording. To replace one, open “Videos &amp; Materials” and edit the lesson.</p>
      ) : (
        <div className="space-y-4">
          <Field label="Class" value={sesionId} onChange={(e) => setSesionId(e.target.value)} disabled={ocupado} options={clases.map((c) => ({ value: c.sesion_id, label: `Class ${c.numero} · ${fechaCorta(c.fecha)} · ${c.hora_inicio.slice(0, 5)}` }))} />
          <Field label="Title" value={titulo} onChange={(e) => setPropio(e.target.value)} disabled={ocupado} />
          <SelectorSeccion secciones={secciones} valor={seccionId} onChange={setElegida} porDefecto="Class recordings" disabled={ocupado} />
          {subida.datos ? (
            <>
              {!subido && (
                <SubirGrabacion
                  texto="Choose the video"
                  automatico
                  falta={!titulo.trim() ? 'Write the title first: it names the video.' : ''}
                  subir={(opciones) => subirGrabacion({ ...opciones, salonId, sesionId, titulo: titulo.trim() })}
                  onListo={(url) => {
                    setSubido(url)
                    publicar(url)
                  }}
                  onOcupado={setSubiendo}
                />
              )}
              {publicando && (
                <p role="status" className="text-sm text-brand-700">
                  Publishing the lesson…
                </p>
              )}
              {subido && !publicando && (
                <Button type="button" className="min-h-12 w-full text-base" onClick={() => publicar(subido)}>
                  <Icon name="check" className="h-5 w-5" /> Try publishing again
                </Button>
              )}
              {!subido && !subiendo && (
                <details>
                  <summary className="cursor-pointer py-2 text-sm font-semibold text-brand-700">I already have a link</summary>
                  {conEnlace}
                </details>
              )}
            </>
          ) : (
            <>
              <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">Video upload is not turned on for this classroom yet. Paste the link of your recording.</p>
              {conEnlace}
            </>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
        </div>
      )}
    </Modal>
  )
}
