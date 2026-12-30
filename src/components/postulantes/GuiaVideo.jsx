import Icon from '../ui/Icon'

// Instructivo del video de postulación (resumen del PDF oficial). Se muestra en /apply y antes de pegar el enlace en el formulario.
const ARCHIVOS = [
  { href: '/teachers/demo-class-guide.pdf', icono: 'doc', titulo: 'Video and demo class guide', nota: 'Instructions and evaluation criteria' },
  { href: '/teachers/demo-class-material.pdf', icono: 'book', titulo: 'Demo class material', nota: 'Unit 5 · Threats to Survival' },
]
const PARTES = [
  {
    icono: 'mic',
    titulo: 'Introduce yourself',
    tiempo: '3–5 min',
    puntos: ['Who you are, where you live and your time zone', 'Languages, English level and certifications', 'Studies and teaching experience', 'Platforms and digital tools you use', 'Availability and why you want to join Universa'],
  },
  {
    icono: 'teacher',
    titulo: 'Teach a demo class',
    tiempo: '15–20 min',
    puntos: ['Intermediate adult students, all in English', 'Keep our topic, design your own slides', 'Share your screen', 'Involve your students and check understanding'],
  },
]
const ETAPAS_CLASE = [
  { icono: 'sparkle', titulo: 'Warm-up', texto: 'Break the ice' },
  { icono: 'book', titulo: 'Presentation', texto: 'Vocabulary and grammar' },
  { icono: 'users', titulo: 'Main activity', texto: 'Students practise' },
  { icono: 'flag', titulo: 'Wrap-up', texto: 'Check and say goodbye' },
]
const vidrio = 'rounded-2xl border border-white bg-white/70 shadow-[0_8px_30px_rgba(69,28,156,0.08)] backdrop-blur-xl'

// `compacta`: dentro del formulario, donde el ancho es menor.
export default function GuiaVideo({ compacta = false, className = '' }) {
  return (
    <div className={`space-y-4 ${className}`}>
      <ul className="grid gap-3 sm:grid-cols-2">
        {ARCHIVOS.map((a) => (
          <li key={a.href}>
            <a href={a.href} target="_blank" rel="noreferrer" className={`group flex h-full items-center gap-3 p-4 transition hover:-translate-y-0.5 hover:border-brand-600 ${vidrio}`}>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#5a2fc2] to-[#2b1070] text-[#f6c083]">
                <Icon name={a.icono} className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-brand-900">{a.titulo}</span>
                <span className="block text-xs text-slate-500">{a.nota} · PDF</span>
              </span>
              <Icon name="external" className="h-4 w-4 shrink-0 text-brand-600 opacity-60 group-hover:opacity-100" />
            </a>
          </li>
        ))}
      </ul>

      <div className={`grid gap-3 ${compacta ? '' : 'md:grid-cols-2'}`}>
        {PARTES.map((p, i) => (
          <section key={p.titulo} className={`p-5 ${vidrio}`}>
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f6c083] text-[#2b1070]">
                <Icon name={p.icono} className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">Part {i + 1}</p>
                <h3 className="font-bold text-slate-900">{p.titulo}</h3>
              </div>
              <span className="shrink-0 rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand-700">{p.tiempo}</span>
            </div>
            <ul className="mt-4 space-y-2">
              {p.puntos.map((t) => (
                <li key={t} className="flex gap-2 text-sm text-slate-600">
                  <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> {t}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <ol className={`grid grid-cols-2 gap-3 ${compacta ? '' : 'md:grid-cols-4'}`}>
        {ETAPAS_CLASE.map((e, i) => (
          <li key={e.titulo} className={`p-4 ${vidrio}`}>
            <div className="flex items-center justify-between text-brand-600">
              <Icon name={e.icono} className="h-5 w-5" />
              <span className="text-xs font-bold text-slate-400">0{i + 1}</span>
            </div>
            <p className="mt-3 text-sm font-bold text-slate-900">{e.titulo}</p>
            <p className="text-xs text-slate-500">{e.texto}</p>
          </li>
        ))}
      </ol>

      <div className="flex gap-3 rounded-2xl border border-peach-200 bg-peach-50 p-4">
        <Icon name="link" className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
        <p className="text-sm text-slate-700">
          Record <strong>one video in one take</strong> with Zoom. Upload it to Google Drive, set access to <strong>Anyone with the link</strong> and paste that link in your application.
        </p>
      </div>
    </div>
  )
}
