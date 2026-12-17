import { useMemo, useRef, useState } from 'react'
import Button from '../ui/Button'
import Icon from '../ui/Icon'
import Modal from '../ui/Modal'
import { inputClass } from '../ui/Field'
import { claveDeEstudiante, mensajeAcceso, usuarioSpark, validarClaveNueva } from '../../lib/clave'
import { matriculasDeAlumno } from '../../lib/matriculas'
import * as servicioReal from '../../services/accesos'

// Crea de una vez los accesos al portal de los estudiantes de un salón y deja la lista (correo y contraseña) para cargar en SPARK.
const ESTADOS = {
  lista: { icono: 'clock', texto: 'Ready to create', color: 'bg-slate-100 text-slate-600' },
  creada: { icono: 'check', texto: 'Access created', color: 'bg-emerald-100 text-emerald-700' },
  vinculada: { icono: 'key', texto: 'Already had access', color: 'bg-brand-100 text-brand-700' },
  existe: { icono: 'alert', texto: 'Email used by another account', color: 'bg-peach-100 text-peach-700' },
  error: { icono: 'alert', texto: 'Failed, try again', color: 'bg-red-100 text-red-700' },
  falta: { icono: 'alert', color: 'bg-peach-100 text-peach-700' },
}

function Paso({ numero, icono, titulo, ayuda, children }) {
  return (
    <section className="mb-5">
      <div className="mb-2 flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
          <Icon name={icono} />
        </span>
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Step {numero}. {titulo}
          </h3>
          <p className="text-xs text-slate-500">{ayuda}</p>
        </div>
      </div>
      <div className="sm:pl-[3.25rem]">{children}</div>
    </section>
  )
}

function Cifra({ icono, valor, texto, color }) {
  return (
    <div className={`flex items-center gap-3 rounded-2xl p-3 ${color}`}>
      <Icon name={icono} className="h-6 w-6 shrink-0" />
      <div>
        <p className="text-2xl font-bold leading-none">{valor}</p>
        <p className="mt-1 text-xs font-medium">{texto}</p>
      </div>
    </div>
  )
}

function Dato({ icono, etiqueta, valor, mono }) {
  return (
    <p className="flex items-center gap-1.5 text-xs" title={etiqueta}>
      <Icon name={icono} className="h-3.5 w-3.5 shrink-0 text-brand-500" />
      <span className="w-20 shrink-0 text-slate-400">{etiqueta}</span>
      <span className={`min-w-0 break-all ${mono ? 'font-mono' : ''} ${valor ? 'text-slate-800' : 'text-red-600'}`}>{valor || 'Missing'}</span>
    </p>
  )
}

export default function AccesosModal({ estudiantes, matriculas, salones, onClose, servicio = servicioReal }) {
  const [salonId, setSalonId] = useState('')
  const [resultados, setResultados] = useState({}) // id → { estado, detalle }
  const [avance, setAvance] = useState(null) // { hechos, total } mientras se crean
  const [copiado, setCopiado] = useState('')
  const cancelado = useRef(false)

  const filas = useMemo(() => {
    if (!salonId) return []
    return estudiantes
      .filter((e) => e.activo && matriculasDeAlumno(matriculas, e.id).some((m) => m.estado === 'activa' && m.salon_id === salonId))
      .map((e) => {
        const correo = (e.correo ?? '').trim().toLowerCase()
        const clave = claveDeEstudiante(e)
        const falta = !correo ? 'No email' : !clave ? 'No document' : validarClaveNueva(clave, correo) ? 'Password too short' : ''
        return { id: e.id, nombre: e.nombre, correo, clave, falta, spark: usuarioSpark(e) }
      })
  }, [salonId, estudiantes, matriculas])
  const listas = filas.filter((f) => !f.falta)
  const pendientes = listas.filter((f) => !resultados[f.id] || resultados[f.id].estado === 'error')

  const crear = async () => {
    cancelado.current = false
    const total = pendientes.length
    for (const [i, f] of pendientes.entries()) {
      if (cancelado.current) break
      setAvance({ hechos: i, total })
      let res
      try {
        const r = await servicio.crearAcceso({ correo: f.correo, password: f.clave, rol: 'estudiante', personaId: f.id })
        res = { estado: r?.estado === 'existe' ? 'existe' : 'creada' }
      } catch (e) {
        res = /ya tiene una cuenta/i.test(e.message) ? { estado: 'vinculada' } : { estado: 'error', detalle: e.message }
      }
      setResultados((x) => ({ ...x, [f.id]: res }))
    }
    setAvance(null)
  }

  const copiar = async (texto, aviso) => {
    await navigator.clipboard.writeText(texto)
    setCopiado(aviso)
  }
  const paraSpark = filas.filter((f) => f.clave) // SPARK no usa correo: basta el nombre y el documento
  // Separado por tabuladores: se pega directo en Excel o Google Sheets.
  const lista = () => [['Name', 'SPARK user', 'Password', 'Email'], ...paraSpark.map((f) => [f.nombre, f.spark, f.clave, f.correo])].map((r) => r.join('\t')).join('\n')

  const cerrar = () => {
    cancelado.current = true
    onClose()
  }

  const creadas = filas.filter((f) => resultados[f.id]?.estado === 'creada').length
  const incompletas = filas.length - listas.length

  return (
    <Modal title="Create portal access" subtitulo="For all the students of a classroom at once" wide="xl" onClose={avance ? () => {} : cerrar}>
      <Paso numero={1} icono="building" titulo="Choose the classroom" ayuda="Pick the classroom whose students need to sign in.">
        <select value={salonId} disabled={Boolean(avance)} onChange={(e) => { setSalonId(e.target.value); setCopiado('') }} className={`${inputClass} w-full`} aria-label="Classroom">
          <option value="">Choose a classroom…</option>
          {salones.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nombre} {s.nivel ? `· ${s.nivel}` : ''}
            </option>
          ))}
        </select>
        {salonId && filas.length === 0 && <p className="mt-2 text-sm text-slate-500">This classroom has no active students.</p>}
      </Paso>

      {filas.length > 0 && (
        <>
          <Paso numero={2} icono="users" titulo="Check the students" ayuda="If something is missing, open that student, press Edit and complete it.">
            <div className="mb-3 grid grid-cols-3 gap-2">
              <Cifra icono="clock" valor={pendientes.length} texto="To create" color="bg-brand-50 text-brand-700" />
              <Cifra icono="check" valor={creadas} texto="Created now" color="bg-emerald-50 text-emerald-700" />
              <Cifra icono="alert" valor={incompletas} texto="Missing data" color={incompletas ? 'bg-peach-50 text-peach-700' : 'bg-slate-50 text-slate-400'} />
            </div>
            <ul className="max-h-[42dvh] space-y-2 overflow-auto pr-1">
              {filas.map((f) => {
                const r = resultados[f.id]
                const estado = ESTADOS[f.falta ? 'falta' : (r?.estado ?? 'lista')]
                return (
                  <li key={f.id} className="rounded-2xl border border-slate-200 p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <Icon name="user" className="h-4 w-4 text-slate-400" /> {f.nombre}
                      </p>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${estado.color}`}>
                        <Icon name={estado.icono} className="h-3.5 w-3.5" /> {f.falta || estado.texto}
                      </span>
                    </div>
                    <div className="grid gap-1 sm:grid-cols-2">
                      <Dato icono="mail" etiqueta="Email" valor={f.correo} />
                      <Dato icono="lock" etiqueta="Password" valor={f.clave} mono />
                      <Dato icono="book" etiqueta="SPARK user" valor={f.spark} mono />
                    </div>
                    {r?.detalle && <p className="mt-1 text-xs text-red-600">{r.detalle}</p>}
                    {r?.estado === 'creada' && (
                      <Button variant="secondary" className="mt-2 px-3 py-1 text-xs" onClick={() => copiar(mensajeAcceso({ ...f, url: window.location.origin }), `Message for ${f.nombre} copied. Paste it in WhatsApp.`)}>
                        <Icon name="copy" className="h-3.5 w-3.5" /> Copy message for WhatsApp
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          </Paso>

          <Paso numero={3} icono="key" titulo="Create and share" ayuda="First create the access. Then copy each message and send it to the student.">
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={crear} disabled={Boolean(avance) || pendientes.length === 0}>
                <Icon name="userplus" className="h-4 w-4" />
                {avance ? `Creating ${avance.hechos + 1} of ${avance.total}…` : `Create access (${pendientes.length})`}
              </Button>
              <Button variant="secondary" disabled={paraSpark.length === 0} onClick={() => copiar(lista(), 'List copied. Paste it into Excel to load it in SPARK.')}>
                <Icon name="copy" className="h-4 w-4" /> Copy list for SPARK
              </Button>
            </div>
            {avance && (
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-brand-50">
                <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${(avance.hechos / avance.total) * 100}%` }} />
              </div>
            )}
            {copiado && (
              <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                <Icon name="check" className="h-4 w-4" /> {copiado}
              </p>
            )}
            <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-500">
              <Icon name="info" className="h-4 w-4 shrink-0" /> Password = document number + initials + _. Students who already had access keep their old password.
            </p>
          </Paso>
        </>
      )}
    </Modal>
  )
}
