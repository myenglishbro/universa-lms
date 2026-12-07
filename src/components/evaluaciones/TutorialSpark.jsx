import { useState } from 'react'
import { createPortal } from 'react-dom'
import Modal from '../ui/Modal'

// Botón al tutorial con capturas (public/tutorials), en una ventana sobre la pantalla donde se califica.
const TUTORIALES = {
  test: ['/tutorials/spark-test.html', 'How to assign the Module Test and see the grade'],
  tarea: ['/tutorials/spark-homework.html', 'How to assign SPARK homework and see the grade'],
}

export default function TutorialSpark({ tipo, corto = false }) {
  const [abierto, setAbierto] = useState(false)
  const [url, texto] = TUTORIALES[tipo]
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        title={texto}
        className={`inline-flex items-center gap-1.5 rounded-full border border-brand-300 bg-white font-semibold normal-case text-brand-700 hover:bg-brand-50 ${corto ? 'px-2 py-0.5 text-[11px]' : 'px-3 py-1.5 text-xs'}`}
      >
        {corto ? 'Step by step' : texto}
      </button>
      {abierto &&
        // En el body para quedar encima de otras ventanas; sus clics no deben llegar a la pantalla de abajo.
        createPortal(
          <div className="text-left normal-case" onClick={(e) => e.stopPropagation()}>
            <Modal title="SPARK step by step" wide="xl" onClose={() => setAbierto(false)}>
              <iframe src={url} title={texto} className="h-[72dvh] w-full rounded-xl border border-slate-200" />
            </Modal>
          </div>,
          document.body,
        )}
    </>
  )
}
