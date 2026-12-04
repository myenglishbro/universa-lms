import { fmtMinutos } from '../../lib/horasDocentes'
import Badge from '../ui/Badge'

export default function EstadoAdicional({ fila }) {
  if (fila.estado === 'pendiente') return <Badge color="peach">Pending</Badge>
  if (fila.estado === 'rechazada') return <Badge color="rose">Rejected</Badge>
  return <Badge color="brand">Approved{fila.minutos_aprobados < fila.minutos ? ` · ${fmtMinutos(fila.minutos_aprobados)}` : ''}</Badge>
}
