import { diasSemana } from './salones.js'

// «Mon–Fri 21:30–22:30»: junta los días con el mismo horario y resume los tramos de 3 o más días seguidos.
export function resumenHorario(horarios) {
  const porDia = new Map()
  for (const h of horarios) porDia.set(h.dia, [...(porDia.get(h.dia) ?? []), `${h.horaInicio.slice(0, 5)}–${h.horaFin.slice(0, 5)}`])
  const grupos = new Map()
  diasSemana.forEach((d, i) => {
    const hora = porDia.get(d.value)?.join(', ')
    if (!hora) return
    const tramos = grupos.get(hora) ?? []
    const ultimo = tramos[tramos.length - 1]
    if (ultimo && ultimo.fin === i - 1) ultimo.fin = i
    else tramos.push({ ini: i, fin: i })
    grupos.set(hora, tramos)
  })
  const corto = (i) => diasSemana[i].corto
  return [...grupos].map(([hora, tramos]) => `${tramos.map((t) => (t.fin - t.ini >= 2 ? `${corto(t.ini)}–${corto(t.fin)}` : t.fin > t.ini ? `${corto(t.ini)}, ${corto(t.fin)}` : corto(t.ini))).join(', ')} ${hora}`)
}
