import { Link } from 'react-router-dom'
import Icon from '../components/ui/Icon'

// Página pública para las publicaciones de «We're hiring» (/apply). Sigue el estilo del volante de Universa (morado y durazno).
// Solo afirma lo que dicen las publicaciones de Universa y lo que el formulario realmente pide.
const BENEFICIOS = [
  { icono: 'pin', titulo: 'Teach from anywhere', texto: 'Online classes from your own space.' },
  { icono: 'calendar', titulo: 'Flexible schedule', texto: 'You tell us the hours you are free.' },
  { icono: 'chart', titulo: 'Professional growth', texto: 'Ongoing collaboration with our academic team.' },
  { icono: 'users', titulo: 'Supportive community', texto: 'Motivated adult and professional students.' },
]
const PERFIL = [
  'Native speaker, or English level B2 and above',
  'Experience teaching English, online or in person',
  'Conversation-focused classes with natural, constructive feedback',
  'Reliable internet and a quiet place to teach',
]
const PLUS = ['TEFL, TESOL, CELTA, DELTA or equivalent experience', 'Experience with Spanish-speaking or Latin American students']
const TRAER = [
  { icono: 'camera', texto: 'A photo of you' },
  { icono: 'doc', texto: 'Your CV in PDF (up to 5 MB)' },
  { icono: 'play', texto: 'A link to your demo class video' },
  { icono: 'clock', texto: 'The hours you are free' },
]
const PASOS = ['CV and demo review', 'Interview', 'Contract', 'Training', 'Your first course']

const Boton = ({ className = '' }) => (
  <Link to="/apply/form" className={`inline-flex min-h-13 items-center justify-center rounded-full bg-[#f6c083] px-9 text-base font-bold text-[#2b1070] transition hover:-translate-y-0.5 hover:bg-[#ffd09b] active:translate-y-0 active:scale-[0.98] ${className}`}>
    Apply now
  </Link>
)
const Titulo = ({ children }) => <h2 className="text-balance text-2xl font-extrabold tracking-tight text-brand-900 sm:text-3xl">{children}</h2>

export default function Aplicar() {
  return (
    <div className="min-h-dvh bg-white">
      <section className="bg-[#451c9c] text-white">
        <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <img src="/landing/logo.png" alt="Universa" className="h-8 w-auto" />
          <Link to="/ingresar" className="text-sm font-semibold text-white/80 hover:text-white hover:underline">Already applied? Sign in</Link>
        </header>
        <div className="mx-auto grid max-w-5xl items-center gap-10 px-5 pb-14 pt-6 md:grid-cols-[1.15fr_1fr] md:pb-12">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-white/80">We’re hiring</p>
            <h1 className="mt-3 text-5xl font-black uppercase leading-[0.95] tracking-tight text-[#f6c083] sm:text-7xl">English teachers</h1>
            <p className="mt-5 max-w-md text-lg text-white/90">Join Universa and make an impact through education. Help adults and professionals speak English with confidence.</p>
            <Boton className="mt-8 w-full sm:w-auto" />
          </div>
          <img src="/landing/teacher.webp" alt="An English teacher waving to students during an online class" className="mx-auto h-auto w-full max-w-xs md:max-w-sm" />
        </div>
      </section>

      <main>
        <section className="mx-auto max-w-5xl px-5 py-14">
          <Titulo>Why teach with us</Titulo>
          <ul className="mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {BENEFICIOS.map((b) => (
              <li key={b.titulo}>
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#451c9c] text-[#f6c083]">
                  <Icon name={b.icono} className="h-6 w-6" />
                </span>
                <h3 className="mt-3 font-bold text-slate-900">{b.titulo}</h3>
                <p className="mt-1 text-sm text-slate-500">{b.texto}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-brand-50/60">
          <div className="mx-auto grid max-w-5xl gap-10 px-5 py-14 md:grid-cols-2">
            <div>
              <Titulo>Who we are looking for</Titulo>
              <ul className="mt-6 space-y-3">
                {PERFIL.map((t) => (
                  <li key={t} className="flex gap-3 text-slate-700">
                    <Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" /> {t}
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-sm font-semibold text-brand-700">Nice to have</p>
              <ul className="mt-2 space-y-1 text-sm text-slate-500">
                {PLUS.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
            <div className="self-start rounded-3xl bg-white p-6 shadow-sm ring-1 ring-brand-100">
              <h2 className="text-xl font-extrabold text-brand-900">Have these ready</h2>
              <ul className="mt-5 space-y-4">
                {TRAER.map((t) => (
                  <li key={t.texto} className="flex items-center gap-3 text-slate-700">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                      <Icon name={t.icono} className="h-5 w-5" />
                    </span>
                    {t.texto}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-5 py-14">
          <Titulo>What happens after you apply</Titulo>
          <p className="mt-2 text-slate-500">Sign in any time to follow each step.</p>
          <ol className="mt-7 grid gap-4 sm:grid-cols-5">
            {PASOS.map((t, i) => (
              <li key={t} className="flex items-center gap-3 sm:block sm:border-t-2 sm:border-brand-100 sm:pt-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">{i + 1}</span>
                <p className="text-sm font-semibold text-slate-900 sm:mt-3">{t}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-[#451c9c] px-5 py-14 text-center text-white">
          <h2 className="text-balance text-3xl font-black uppercase tracking-tight text-[#f6c083]">Ready to teach with us?</h2>
          <p className="mt-2 text-white/80">Your application takes three short steps.</p>
          <Boton className="mt-6" />
        </section>
      </main>
      <footer className="px-5 py-6 text-center text-xs text-slate-400">Universa uses your details only for its teacher selection process.</footer>
    </div>
  )
}
