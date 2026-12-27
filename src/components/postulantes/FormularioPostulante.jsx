import { useState } from 'react'
import { NIVELES_INGLES } from '../../lib/postulantes'
import Button from '../ui/Button'
import Field from '../ui/Field'

const VACIO = { nombre: '', correo: '', celular: '', formacion: '', nivel_ingles: '', cv_url: '', demo_url: '', disponibilidad_url: '', notas: '' }

export default function FormularioPostulante({ inicial, onGuardar, onCancelar, ocupado }) {
  // El CV subido a la plataforma llega como enlace firmado temporal: no se guarda como enlace.
  const [v, setV] = useState(() => Object.fromEntries(Object.keys(VACIO).map((k) => [k, (k === 'cv_url' && inicial?.cv_path ? '' : inicial?.[k]) ?? ''])))
  const campo = (k) => ({ value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) })
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault()
        onGuardar({ ...v, id: inicial?.id ?? '' })
      }}
    >
      <Field label="Full name" required {...campo('nombre')} className="sm:col-span-2" />
      <Field label="Email" type="email" {...campo('correo')} />
      <Field label="Mobile" {...campo('celular')} />
      <Field label="Education" {...campo('formacion')} />
      <Field label="English level" options={[{ value: '', label: 'Not set' }, ...NIVELES_INGLES]} {...campo('nivel_ingles')} />
      <Field label="CV link" type="url" placeholder="https://" {...campo('cv_url')} />
      <Field label="Demo class link" type="url" placeholder="https://" {...campo('demo_url')} />
      <Field label="Availability link" type="url" placeholder="https://" {...campo('disponibilidad_url')} className="sm:col-span-2" />
      <Field label="Internal notes (only your team)" as="textarea" rows={2} {...campo('notas')} className="sm:col-span-2" />
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="secondary" onClick={onCancelar}>
          Cancel
        </Button>
        <Button type="submit" disabled={ocupado}>
          Save
        </Button>
      </div>
    </form>
  )
}
