import { useMemo, useRef, useState } from 'react'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import Modal from '../ui/Modal'
import { inputClass } from '../ui/Field'
import { claveDeEstudiante, mensajeAcceso, usuarioSpark, validarClaveNueva } from '../../lib/clave'
import { matriculasDeAlumno } from '../../lib/matriculas'
import * as servicioReal from '../../services/accesos'

// Crea de una vez los accesos al portal de los estudiantes de un salón y deja la lista (correo y contraseña) para cargar en SPARK.
const ESTADOS = {
  creada: ['brand', 'Created'],
  vinculada: ['slate', 'Already had access'],
  existe: ['peach', 'Email has another account'],
  error: ['peach', 'Error'],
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

  return (
    <Modal title="Create access for a classroom" subtitulo="Password: document number + initials + _" wide="xl" onClose={avance ? () => {} : cerrar}>
      <select value={salonId} disabled={Boolean(avance)} onChange={(e) => { setSalonId(e.target.value); setCopiado('') }} className={`${inputClass} w-full`} aria-label="Classroom">
        <option value="">Choose a classroom…</option>
        {salones.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nombre} {s.nivel ? `· ${s.nivel}` : ''}
          </option>
        ))}
      </select>

      {salonId && filas.length === 0 && <p className="mt-4 text-sm text-slate-500">This classroom has no active students.</p>}
      {filas.length > 0 && (
        <>
          <div className="mt-4 max-h-[50dvh] overflow-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Student</th>
                  <th className="px-3 py-2 font-medium">Email (portal)</th>
                  <th className="px-3 py-2 font-medium">SPARK user</th>
                  <th className="px-3 py-2 font-medium">Password</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filas.map((f) => {
                  const r = resultados[f.id]
                  return (
                    <tr key={f.id}>
                      <td className="px-3 py-2 font-medium text-slate-900">{f.nombre}</td>
                      <td className="px-3 py-2 text-slate-600">{f.correo || '—'}</td>
                      <td className="px-3 py-2 font-mono text-xs text-slate-700">{f.spark}</td>
                      <td className="px-3 py-2 font-mono text-xs text-slate-700">{f.clave || '—'}</td>
                      <td className="px-3 py-2">
                        {f.falta ? <Badge color="peach">{f.falta}</Badge> : r ? <Badge color={ESTADOS[r.estado][0]}>{ESTADOS[r.estado][1]}</Badge> : <span className="text-slate-400">Ready</span>}
                        {r?.detalle && <p className="mt-1 text-xs text-red-600">{r.detalle}</p>}
                        {r?.estado === 'creada' && (
                          <button type="button" className="ml-2 text-xs text-brand-700 hover:underline" onClick={() => copiar(mensajeAcceso({ ...f, url: window.location.origin }), `Message for ${f.nombre} copied`)}>
                            Copy message
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button onClick={crear} disabled={Boolean(avance) || pendientes.length === 0}>
              {avance ? `Creating ${avance.hechos + 1} of ${avance.total}…` : `Create ${pendientes.length} portal access`}
            </Button>
            <Button variant="secondary" disabled={paraSpark.length === 0} onClick={() => copiar(lista(), 'List copied: paste it into Excel to load it in SPARK')}>
              Copy list for SPARK
            </Button>
            {copiado && <span className="text-sm text-brand-700">{copiado}</span>}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Students who already had access keep their current password, which may not follow this rule. Missing email or document is fixed in the student's record.
          </p>
        </>
      )}
    </Modal>
  )
}
