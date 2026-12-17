import { useState } from 'react'
import Icon from '../ui/Icon'
import Modal from '../ui/Modal'
import useCourseAdvance from '../../hooks/useCourseAdvance'
import VistaCourseAdvance from './VistaCourseAdvance'

// Botón «Course Advance» del aula: abre el documento completo, clase por clase. Sin Course Advance para el aula, no se muestra.
export default function BotonCourseAdvance({ salonId, className = '', puedeEditar = false }) {
  const ca = useCourseAdvance(salonId)
  const [abierto, setAbierto] = useState(false)
  if (!ca) return null
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={className || 'inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2 text-sm font-medium text-brand-700 shadow-sm transition hover:bg-brand-50'}
      >
        <Icon name="book" className="h-4 w-4" /> Course Advance
      </button>
      {abierto && (
        <Modal wide="full" title={ca.titulo} subtitulo={ca.modalidad} onClose={() => setAbierto(false)}>
          <VistaCourseAdvance ca={ca} salonId={salonId} puedeEditar={puedeEditar} />
        </Modal>
      )}
    </>
  )
}
