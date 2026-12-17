import { useEffect, useState } from 'react'
import Button from '../ui/Button'
import Field from '../ui/Field'
import Modal from '../ui/Modal'
import { claveDeEstudiante, usuarioSpark } from '../../lib/clave'
import { calcularEdad, errorDocumento, generos, paises, tiposDocumento } from '../../lib/estudiantes'
import { hoyLima } from '../../lib/salones'
import * as servicioReal from '../../services/personas'

const grid = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'

function Seccion({ titulo, subtitulo, children }) {
  return (
    <section>
      <h3 className="text-sm font-semibold text-slate-900">{titulo}</h3>
      {subtitulo && <p className="mb-3 text-xs text-slate-500">{subtitulo}</p>}
      <div className={subtitulo ? '' : 'mt-3'}>{children}</div>
    </section>
  )
}

// Alta y edición de estudiantes: datos personales, contacto y acceso a SPARK, que se genera solo mientras se escribe
// (la contraseña solo la ven los administradores). En la base el acceso se sigue llamando «maskpark».
// Supabase rechaza nombre, correo, teléfono, documento o usuario de MaskPark repetidos y el mensaje se muestra aquí.
export default function EstudianteForm({ estudiante, onSave, onClose, servicio = servicioReal }) {
  const [v, setV] = useState({
    // Un estudiante registrado antes con un solo nombre completo lo conserva en «Nombres» hasta que se separe.
    nombres: estudiante?.nombres ?? estudiante?.nombre ?? '',
    apellidos: estudiante?.apellidos ?? '',
    tipoDocumento: estudiante?.tipo_documento ?? 'dni',
    numeroDocumento: estudiante?.numero_documento ?? '',
    fechaNacimiento: estudiante?.fecha_nacimiento ?? '',
    paisNacionalidad: estudiante?.pais_nacionalidad ?? (estudiante ? '' : 'Perú'),
    genero: estudiante?.genero ?? '',
    telefono: estudiante?.telefono ?? '',
    correo: estudiante?.correo ?? '',
    maskparkUsuario: '',
    maskparkClave: '',
    notas: estudiante?.notas ?? '',
    activo: estudiante?.activo ?? true,
  })
  // Estado de la carga del acceso de MaskPark: mientras carga no se puede guardar, y si no se pudo leer no se envía (así nunca se borra por error).
  const [plataforma, setPlataforma] = useState(estudiante ? 'cargando' : 'ok') // 'cargando' | 'ok' | 'error'
  const [tieneClave, setTieneClave] = useState(false) // ya hay una contraseña guardada (no se muestra: vacío = conservarla)
  const [verClave, setVerClave] = useState(!estudiante)
  const [guardado, setGuardado] = useState(false) // ya hay un acceso guardado: no se pisa con el generado
  const [escrito, setEscrito] = useState({}) // campos del acceso corregidos a mano
  const [copiado, setCopiado] = useState(false)
  const [errores, setErrores] = useState({})
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const cambiar = (e) => setV((x) => ({ ...x, [e.target.name]: e.target.value }))

  // Acceso de MaskPark ya guardado (solo se lee al editar).
  useEffect(() => {
    if (!estudiante) return undefined
    let vigente = true
    servicio
      .plataformaEstudiante(estudiante.id)
      .then((p) => {
        if (!vigente) return
        if (p) {
          setV((x) => ({ ...x, maskparkUsuario: p.usuario ?? '' }))
          setTieneClave(Boolean(p.clave))
          setGuardado(true)
        }
        setPlataforma('ok')
      })
      .catch(() => vigente && setPlataforma('error'))
    return () => {
      vigente = false
    }
  }, [estudiante, servicio])

  const edad = calcularEdad(v.fechaNacimiento)

  // Usuario: nombre completo en mayúsculas sin espacios. Contraseña: documento + iniciales + «_».
  const datosClave = { nombres: v.nombres, apellidos: v.apellidos, numero_documento: v.numeroDocumento }
  const automatico = plataforma === 'ok' && !guardado
  const usuario = automatico && !escrito.usuario ? usuarioSpark(datosClave) : v.maskparkUsuario
  const clave = automatico && !escrito.clave ? claveDeEstudiante(datosClave) : v.maskparkClave
  const escribir = (campo) => (e) => {
    setEscrito((x) => ({ ...x, [campo]: true }))
    setCopiado(false)
    cambiar(e)
  }
  const generar = () => {
    setV((x) => ({ ...x, maskparkUsuario: usuarioSpark(datosClave), maskparkClave: claveDeEstudiante(datosClave) }))
    setEscrito({ usuario: true, clave: true })
    setVerClave(true)
    setCopiado(false)
  }

  const validar = () => {
    const e = {}
    if (!v.nombres.trim()) e.nombres = 'Required'
    if (!estudiante && !v.apellidos.trim()) e.apellidos = 'Required'
    const doc = errorDocumento(v.tipoDocumento, v.numeroDocumento)
    if (doc) e.numeroDocumento = doc
    if (v.fechaNacimiento && (v.fechaNacimiento > hoyLima() || v.fechaNacimiento < '1900-01-01')) e.fechaNacimiento = 'Invalid date'
    if (clave && !usuario.trim()) e.maskparkUsuario = 'Enter the username to save the password'
    return e
  }

  const enviar = async (ev) => {
    ev.preventDefault()
    const e = validar()
    setErrores(e)
    if (Object.keys(e).length) return
    setGuardando(true)
    setError('')
    try {
      const resto = { ...v }
      delete resto.maskparkUsuario
      delete resto.maskparkClave
      await onSave({
        ...resto,
        ...(plataforma === 'ok' ? { maskparkUsuario: usuario, maskparkClave: clave } : {}),
        nombre: `${v.nombres.trim()} ${v.apellidos.trim()}`.trim(),
      })
    } catch (err) {
      setError(err.message)
      setGuardando(false)
    }
  }

  return (
    <Modal wide="xl" title={estudiante ? 'Edit student' : 'New student'} onClose={onClose}>
      <form onSubmit={enviar} className="space-y-6" noValidate>
        <Seccion titulo="Personal details">
          <div className={grid}>
            <Field label="First names" name="nombres" value={v.nombres} onChange={cambiar} error={errores.nombres} required />
            <Field label="Last names" name="apellidos" value={v.apellidos} onChange={cambiar} error={errores.apellidos} required={!estudiante} />
            <Field label="Gender" name="genero" value={v.genero} onChange={cambiar} options={generos} />
            <Field label="Document type" name="tipoDocumento" value={v.tipoDocumento} onChange={cambiar} options={tiposDocumento} />
            <Field
              label="Document no."
              name="numeroDocumento"
              value={v.numeroDocumento}
              onChange={cambiar}
              error={errores.numeroDocumento}
              inputMode={v.tipoDocumento === 'dni' ? 'numeric' : undefined}
              maxLength={20}
              disabled={!v.tipoDocumento}
            />
            <Field label="Date of birth" name="fechaNacimiento" type="date" min="1900-01-01" max={hoyLima()} value={v.fechaNacimiento} onChange={cambiar} error={errores.fechaNacimiento} />
            <div>
              <Field label="Country of nationality" name="paisNacionalidad" value={v.paisNacionalidad} onChange={cambiar} list="paises-estudiante" autoComplete="off" />
              <datalist id="paises-estudiante">
                {paises.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
            <Field label="Age" value={edad === null ? '—' : `${edad} years`} disabled readOnly hint="Calculated from the date of birth." />
          </div>
        </Seccion>

        <Seccion titulo="Contact">
          <div className={grid}>
            <Field label="Email (optional)" name="correo" type="email" value={v.correo} onChange={cambiar} />
            <Field label="Mobile (optional)" name="telefono" type="tel" value={v.telefono} onChange={cambiar} placeholder="+51 999 999 999" />
          </div>
        </Seccion>

        <Seccion titulo="SPARK access" subtitulo="Filled in automatically from the name and document. Only the administrator can see it.">
          {plataforma === 'error' && <p className="mb-2 text-xs text-peach-700">Could not read the saved access: what you type here will not be saved until you reload.</p>}
          <div className={grid}>
            <Field label="Username" name="maskparkUsuario" value={usuario} onChange={escribir('usuario')} error={errores.maskparkUsuario} autoComplete="off" disabled={plataforma !== 'ok'} />
            <div>
              <Field
                label="Password"
                name="maskparkClave"
                type={verClave ? 'text' : 'password'}
                value={clave}
                onChange={escribir('clave')}
                autoComplete="new-password"
                disabled={plataforma !== 'ok'}
                placeholder={tieneClave ? 'Leave empty to keep the current one' : ''}
              />
              <button type="button" onClick={() => setVerClave((x) => !x)} className="mt-1 text-xs text-brand-700 hover:underline">
                {verClave ? 'Hide password' : 'Show password'}
              </button>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {guardado && (
              <Button type="button" variant="secondary" className="px-3 py-1 text-xs" onClick={generar} disabled={plataforma !== 'ok'}>
                Generate again
              </Button>
            )}
            {usuario && clave && (
              <Button type="button" variant="secondary" className="px-3 py-1 text-xs" onClick={() => navigator.clipboard.writeText(`SPARK\nUsuario: ${usuario}\nContraseña: ${clave}`).then(() => setCopiado(true))}>
                {copiado ? 'Copied' : 'Copy SPARK access'}
              </Button>
            )}
          </div>
        </Seccion>

        <Field label="Notes (optional)" name="notas" as="textarea" rows="2" value={v.notas} onChange={cambiar} />
        {estudiante && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={v.activo} onChange={(e) => setV({ ...v, activo: e.target.checked })} className="h-4 w-4 accent-brand-600" />
            Active student
          </label>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={guardando || plataforma === 'cargando'}>
            {guardando ? 'Saving…' : estudiante ? 'Save changes' : 'Register student'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
