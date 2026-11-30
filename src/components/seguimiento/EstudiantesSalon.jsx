import { useCallback, useMemo, useState } from 'react'
import Badge from '../ui/Badge'
import Card from '../ui/Card'
import useCarga from '../../hooks/useCarga'
import { porcentajeAsistencia, riesgoAsistencia } from '../../lib/asistencia'
import { fmtNota, notaBaja, notaSobreEvaluado } from '../../lib/evaluaciones'
import { formatFecha } from '../../lib/salones'
import * as asistenciaReal from '../../services/asistencia'
import * as evaluacionesReal from '../../services/evaluaciones'

// Lista de estudiantes del salón con lo que el docente necesita para actuar: asistencia, nota publicada y alertas.
// La asistencia y las notas son extras: si alguna no se puede consultar, la lista sigue mostrando los nombres.
export default function EstudiantesSalon({ salonId, estudiantes, asistencia = asistenciaReal, evaluaciones = evaluacionesReal }) {
  const cargarResumen = useCallback(() => asistencia.resumenDelSalon(salonId).catch(() => null), [asistencia, salonId])
  const cargarProgreso = useCallback(() => asistencia.progresoDelSalon(salonId).catch(() => null), [asistencia, salonId])
  const cargarNotas = useCallback(() => evaluaciones.matrizSalon(salonId).catch(() => null), [evaluaciones, salonId])
  const resumen = useCarga(cargarResumen, null)
  const progreso = useCarga(cargarProgreso, null)
  const notas = useCarga(cargarNotas, null)
  const [soloAlertas, setSoloAlertas] = useState(false)

  const filas = useMemo(() => {
    const asis = new Map((resumen.datos ?? []).map((r) => [r.alumno_id, r]))
    const nota = new Map((notas.datos?.alumnos ?? []).map((a) => [a.alumno_id, a]))
    const total = progreso.datos?.total ?? null
    return estudiantes
      .map((e) => {
        const r = asis.get(e.alumno_id)
        const conteo = r ? { presente: r.presentes, ausente: r.ausentes, tardanza: r.tardanzas, justificado: r.justificados } : null
        const pctAsis = conteo ? porcentajeAsistencia(conteo) : null
        const riesgo = conteo ? riesgoAsistencia(conteo, total) : null
        const m = nota.get(e.alumno_id)
        const prom = m ? notaSobreEvaluado(m.resumen?.acumulado) : null
        const alertas = [riesgo?.enRiesgo && 'Absence limit reached', riesgo?.cercano && 'Close to the absence limit', prom != null && notaBaja(prom) && 'Grade below the minimum'].filter(Boolean)
        return { ...e, conteo, pctAsis, prom, alertas, grave: !!riesgo?.enRiesgo }
      })
      .sort((x, y) => Number(y.grave) - Number(x.grave) || y.alertas.length - x.alertas.length || x.nombre.localeCompare(y.nombre))
  }, [estudiantes, resumen.datos, notas.datos, progreso.datos])

  const conAlerta = filas.filter((f) => f.alertas.length > 0).length
  const lista = soloAlertas ? filas.filter((f) => f.alertas.length > 0) : filas
  const cargando = resumen.cargando || notas.cargando

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <h2 className="text-base font-semibold text-slate-900">Students</h2>
        {conAlerta > 0 && (
          <button
            type="button"
            aria-pressed={soloAlertas}
            onClick={() => setSoloAlertas((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${soloAlertas ? 'bg-peach-500 text-white' : 'bg-peach-50 text-peach-800 hover:bg-peach-100'}`}
          >
            {conAlerta} need{conAlerta === 1 ? 's' : ''} attention {soloAlertas ? '· show all' : ''}
          </button>
        )}
      </div>
      {estudiantes.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-slate-400">This classroom has no students enrolled yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2">Student</th>
                <th className="px-2 py-2 text-center">Attendance</th>
                <th className="px-2 py-2 text-center">Absent</th>
                <th className="px-2 py-2 text-center">Published average</th>
                <th className="px-4 py-2">Alerts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lista.map((f) => (
                <tr key={f.alumno_id}>
                  <td className="px-4 py-2">
                    <span className="font-medium text-slate-900">{f.nombre}</span>
                    <span className="block text-xs text-slate-400">Since {formatFecha(f.desde)}</span>
                  </td>
                  <td className="px-2 py-2 text-center tabular-nums">{cargando ? '…' : f.pctAsis == null ? '—' : `${f.pctAsis}%`}</td>
                  <td className="px-2 py-2 text-center tabular-nums">{f.conteo ? f.conteo.ausente : '—'}</td>
                  <td className={`px-2 py-2 text-center font-semibold tabular-nums ${f.prom != null && notaBaja(f.prom) ? 'text-rose-700' : 'text-slate-900'}`}>{cargando ? '…' : f.prom == null ? '—' : fmtNota(f.prom)}</td>
                  <td className="px-4 py-2">
                    <span className="flex flex-wrap gap-1">
                      {f.alertas.map((t) => (
                        <Badge key={t} color={t === 'Close to the absence limit' ? 'peach' : 'rose'}>
                          {t}
                        </Badge>
                      ))}
                    </span>
                  </td>
                </tr>
              ))}
              {lista.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-sm text-slate-400">
                    No student needs attention.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">Averages count published grades only. Attendance is calculated over the classes already recorded.</p>
    </Card>
  )
}
