import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom'
import './entry.css'
import PortalApp from '../src/PortalApp.jsx'

try { localStorage.setItem('universa:ayuda-vista', '1') } catch { /* sin almacenamiento */ }

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/docente/*" element={<PortalApp vista="docente" email="teacher.demo@universa.test" vistas={['docente']} onCambiarVista={() => {}} onSignOut={() => {}} onRecargar={() => {}} />} />
      <Route path="*" element={<Navigate to="/docente/salones" replace />} />
    </Routes>
  </BrowserRouter>,
)
