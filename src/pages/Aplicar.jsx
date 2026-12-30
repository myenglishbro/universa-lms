import { Link } from 'react-router-dom'
import GuiaVideo from '../components/postulantes/GuiaVideo'
import Icon from '../components/ui/Icon'

// Página pública para las publicaciones de «We're hiring» (/apply). Morado y durazno de Universa, con paneles de vidrio.
// Solo afirma lo que dicen las publicaciones de Universa, el folleto «Academic Talent Pool» y lo que el formulario realmente pide.
const MENU = [
  ['#why', 'Why us'],
  ['#video', 'Your video'],
  ['#pool', 'Talent pool'],
  ['#pay', 'Pay'],
  ['#process', 'Process'],
]
const DATOS = [
  { icono: 'pin', valor: '100% remote', texto: 'Teach from anywhere' },
  { icono: 'calendar', valor: 'Flexible hours', texto: 'You tell us when you are free' },
  { icono: 'chart', valor: 'S/ 13.50 – 25.00', texto: 'Hourly rate range' },
  { icono: 'users', valor: 'Adult students', texto: 'Motivated professionals' },
]
const BENEFICIOS = [
  { icono: 'teacher', titulo: 'Dynamic virtual classes', texto: 'Live, conversation-focused lessons on Zoom.' },
  { icono: 'book', titulo: 'Structured materials', texto: 'Ready material and a virtual campus, so you focus on teaching.' },
  { icono: 'headphones', titulo: 'Academic support', texto: 'Mentoring and ongoing training with our academic team.' },
  { icono: 'sparkle', titulo: 'Room to innovate', texto: 'Collaborate on curriculum design and new programs.' },
  { icono: 'users', titulo: 'Teaching community', texto: 'A collaborative culture where your voice matters.' },
  { icono: 'flag', titulo: 'Recognition', texto: 'Project bonuses and leadership opportunities for outstanding work.' },
]
const PERFIL = [
  { icono: 'mic', texto: 'Native speaker, or English level B2 and above' },
  { icono: 'teacher', texto: 'Experience teaching English, online or in person' },
  { icono: 'users', texto: 'Conversation-focused classes with natural, constructive feedback' },
  { icono: 'home', texto: 'Reliable internet and a quiet place to teach' },
]
const PLUS = ['TEFL · TESOL · CELTA · DELTA', 'Experience with Latin American students']
const TRAER = [
  { icono: 'camera', titulo: 'A photo of you', texto: 'A clear picture of your face' },
  { icono: 'doc', titulo: 'Your CV', texto: 'PDF, up to 5 MB' },
  { icono: 'play', titulo: 'Your video link', texto: 'Introduction and demo class' },
  { icono: 'clock', titulo: 'Your free hours', texto: 'Marked on a weekly grid' },
]
const PROGRAMAS = [
  { icono: 'users', texto: 'Ongoing group programs' },
  { icono: 'user', texto: 'Private programs' },
  { icono: 'upup', texto: 'Intensive courses' },
  { icono: 'building', texto: 'Corporate courses' },
  { icono: 'mic', texto: 'Conversation clubs' },
  { icono: 'wrench', texto: 'Specialized workshops' },
  { icono: 'checksquare', texto: 'Certification prep' },
  { icono: 'clock', texto: 'On-demand classes' },
  { icono: 'sparkle', texto: 'Special programs' },
]
const PUESTOS = [
  { icono: 'teacher', titulo: 'Virtual English teacher', texto: 'Full time, part time or hourly' },
  { icono: 'pin', titulo: 'Native teacher in Peru', texto: 'For residents in Peru' },
  { icono: 'external', titulo: 'Native teacher abroad', texto: 'For residents outside Peru' },
  { icono: 'list', titulo: 'Academic coordinator', texto: 'Full time' },
]
const FACTORES = [
  { icono: 'clock', titulo: 'Arrangement', texto: 'Full time, part time or hourly' },
  { icono: 'users', titulo: 'Program', texto: 'Group, private or corporate' },
  { icono: 'book', titulo: 'Experience', texto: 'Your teaching background' },
  { icono: 'key', titulo: 'Responsibility', texto: 'The roles you take on' },
]
const CARRERA = ['Talent pool', 'Hourly teacher', 'Part time teacher', 'Full time teacher', 'Lead teacher', 'Academic coordinator', 'Academic leader']
const PASOS = [
  { icono: 'search', titulo: 'CV and video review', texto: 'We look at your experience and method.' },
  { icono: 'headphones', titulo: 'Interview', texto: 'A conversation about your career.' },
  { icono: 'pen', titulo: 'Contract', texto: 'You sign and send it back.' },
  { icono: 'book', titulo: 'Training', texto: 'A session with our team.' },
  { icono: 'flag', titulo: 'Your first course', texto: 'When one matches your hours.' },
]

const ancho = 'mx-auto w-full max-w-6xl px-5 sm:px-8'
const vidrio = 'border border-white bg-white/65 shadow-[0_10px_40px_rgba(69,28,156,0.09)] backdrop-blur-xl'
const vidrioOscuro = 'border border-white/20 bg-white/10 backdrop-blur-xl'
const icono = 'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5a2fc2] to-[#2b1070] text-[#f6c083] shadow-lg shadow-[#451c9c]/25'

// Manchas de color detrás de los paneles: sin ellas el vidrio no se nota.
const Manchas = () => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
    <div className="absolute -left-32 top-10 h-96 w-96 rounded-full bg-[#8b5cf6]/25 blur-3xl" />
    <div className="absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-[#f6c083]/40 blur-3xl" />
  </div>
)

const Boton = ({ className = '' }) => (
  <Link to="/apply/form" className={`inline-flex min-h-13 items-center justify-center gap-2 rounded-full bg-[#f6c083] px-8 text-base font-bold text-[#2b1070] shadow-lg shadow-black/15 transition hover:-translate-y-0.5 hover:bg-[#ffd09b] active:translate-y-0 active:scale-[0.98] ${className}`}>
    Apply now <Icon name="external" className="h-4 w-4" />
  </Link>
)

const Encabezado = ({ sobre, titulo, texto, claro = false }) => (
  <div className="max-w-2xl">
    <p className={`text-xs font-bold uppercase tracking-[0.2em] ${claro ? 'text-[#f6c083]' : 'text-brand-600'}`}>{sobre}</p>
    <h2 className={`mt-3 text-balance text-3xl font-extrabold tracking-tight sm:text-4xl ${claro ? 'text-white' : 'text-[#2b1070]'}`}>{titulo}</h2>
    {texto && <p className={`mt-3 text-base leading-relaxed ${claro ? 'text-white/80' : 'text-slate-600'}`}>{texto}</p>}
  </div>
)

const Seccion = ({ id, className = '', manchas = false, children }) => (
  <section id={id} className={`relative scroll-mt-16 py-20 sm:py-24 ${className}`}>
    {manchas && <Manchas />}
    <div className={`relative ${ancho}`}>{children}</div>
  </section>
)

export default function Aplicar() {
  return (
    <div className="min-h-dvh bg-white">
      <header className="sticky top-0 z-30 border-b border-white/15 bg-[#2b1070]/80 text-white backdrop-blur-xl">
        <div className={`flex h-16 items-center justify-between gap-4 ${ancho}`}>
          <img src="/landing/logo.png" alt="Universa" className="h-7 w-auto" />
          <nav aria-label="Sections" className="hidden gap-7 text-sm font-medium text-white/75 lg:flex">
            {MENU.map(([href, texto]) => (
              <a key={href} href={href} className="hover:text-white">{texto}</a>
            ))}
          </nav>
          <div className="flex items-center gap-4">
            <Link to="/ingresar" className="text-sm font-semibold text-white/80 hover:text-white hover:underline">Sign in</Link>
            <Link to="/apply/form" className="rounded-full bg-[#f6c083] px-5 py-2 text-sm font-bold text-[#2b1070] hover:bg-[#ffd09b]">Apply</Link>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden bg-gradient-to-br from-[#2b1070] via-[#451c9c] to-[#5a2fc2] text-white">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-[30rem] w-[30rem] rounded-full bg-[#f6c083]/25 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-[#a78bfa]/30 blur-3xl" />
          <div className={`relative grid items-center gap-12 pb-32 pt-14 lg:grid-cols-[1.15fr_1fr] lg:pt-20 ${ancho}`}>
            <div>
              <p className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${vidrioOscuro}`}>
                <Icon name="sparkle" className="h-4 w-4 text-[#f6c083]" /> We’re hiring
              </p>
              <h1 className="mt-6 text-5xl font-black uppercase leading-[0.95] tracking-tight sm:text-7xl">
                English <span className="block text-[#f6c083]">teachers</span>
              </h1>
              <p className="mt-6 max-w-md text-lg leading-relaxed text-white/85">Join Universa and help adults and professionals speak English with confidence. We teach the English that works in real life.</p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Boton />
                <a href="#video" className={`inline-flex min-h-13 items-center justify-center gap-2 rounded-full px-7 font-semibold hover:bg-white/20 ${vidrioOscuro}`}>
                  <Icon name="play" className="h-4 w-4" /> Prepare your video
                </a>
              </div>
            </div>
            <div className={`relative mx-auto w-full max-w-md overflow-hidden rounded-[2.5rem] pt-6 ${vidrioOscuro}`}>
              <img src="/landing/teacher.webp" alt="An English teacher waving to students during an online class" className="ml-auto block h-auto w-[92%]" />
              <div className="absolute bottom-4 left-4 flex items-center gap-3 rounded-2xl border border-white/30 bg-[#2b1070]/70 px-4 py-3 backdrop-blur-xl">
                <Icon name="pin" className="h-5 w-5 text-[#f6c083]" />
                <p className="text-sm font-semibold">100% online classes</p>
              </div>
            </div>
          </div>
        </section>

        <div className={`relative z-10 -mt-16 ${ancho}`}>
          <ul className="grid overflow-hidden rounded-3xl border border-white bg-white/95 shadow-[0_18px_50px_rgba(43,16,112,0.18)] backdrop-blur-xl sm:grid-cols-2 lg:grid-cols-4">
            {DATOS.map((d) => (
              <li key={d.valor} className="flex items-center gap-4 p-5 sm:p-6">
                <span className={icono}>
                  <Icon name={d.icono} className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-extrabold text-[#2b1070]">{d.valor}</p>
                  <p className="text-xs text-slate-500">{d.texto}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <Seccion id="why">
          <Encabezado sobre="Why Universa" titulo="A place to teach, and to keep growing" />
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {BENEFICIOS.map((b) => (
              <li key={b.titulo} className="rounded-3xl border border-brand-100 bg-gradient-to-br from-white to-brand-50 p-7 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-brand-900/10">
                <span className={icono}>
                  <Icon name={b.icono} className="h-6 w-6" />
                </span>
                <h3 className="mt-5 text-lg font-bold text-slate-900">{b.titulo}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{b.texto}</p>
              </li>
            ))}
          </ul>
        </Seccion>

        <Seccion className="bg-brand-50" manchas>
          <div className="grid gap-12 lg:grid-cols-2">
            <div>
              <Encabezado sobre="Your profile" titulo="Who we are looking for" />
              <ul className="mt-8 space-y-3">
                {PERFIL.map((p) => (
                  <li key={p.texto} className={`flex items-center gap-4 rounded-2xl p-4 ${vidrio}`}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                      <Icon name={p.icono} className="h-5 w-5" />
                    </span>
                    <span className="text-sm font-medium text-slate-800">{p.texto}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-sm font-bold text-[#2b1070]">Nice to have</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {PLUS.map((t) => (
                  <li key={t} className="rounded-full border border-peach-200 bg-peach-50 px-4 py-1.5 text-sm font-medium text-slate-700">{t}</li>
                ))}
              </ul>
            </div>
            <div className={`self-start rounded-3xl p-7 sm:p-9 ${vidrio}`}>
              <h3 className="text-2xl font-extrabold text-[#2b1070]">Have these ready</h3>
              <p className="mt-1 text-sm text-slate-500">The application takes three short steps.</p>
              <ul className="mt-7 space-y-5">
                {TRAER.map((t) => (
                  <li key={t.titulo} className="flex items-center gap-4">
                    <span className={icono}>
                      <Icon name={t.icono} className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="font-bold text-slate-900">{t.titulo}</p>
                      <p className="text-sm text-slate-500">{t.texto}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <Boton className="mt-8 w-full" />
            </div>
          </div>
        </Seccion>

        <Seccion id="video" manchas>
          <Encabezado sobre="Before you apply" titulo="Your application video" texto="One recording with two parts: your professional introduction and a demo class based on our material. We are not looking for a perfect production, we want to see how you teach." />
          <GuiaVideo className="mt-10" />
        </Seccion>

        <Seccion id="pool" className="bg-brand-50" manchas>
          <Encabezado sobre="Talent pool" titulo="An open door to new opportunities" texto="A community of pre-vetted teachers with priority access to new academic work. It is not immediate employment." />
          <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PROGRAMAS.map((p) => (
              <li key={p.texto} className={`flex items-center gap-3 rounded-2xl p-4 ${vidrio}`}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                  <Icon name={p.icono} className="h-5 w-5" />
                </span>
                <span className="text-sm font-semibold text-slate-800">{p.texto}</span>
              </li>
            ))}
          </ul>
          <h3 className="mt-14 text-xl font-extrabold text-[#2b1070]">Positions that may open</h3>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PUESTOS.map((p) => (
              <li key={p.titulo} className={`rounded-3xl p-6 ${vidrio}`}>
                <span className={icono}>
                  <Icon name={p.icono} className="h-5 w-5" />
                </span>
                <p className="mt-5 font-bold text-slate-900">{p.titulo}</p>
                <p className="mt-1 text-sm text-slate-500">{p.texto}</p>
              </li>
            ))}
          </ul>
        </Seccion>

        <section id="pay" className="relative scroll-mt-16 overflow-hidden bg-gradient-to-br from-[#2b1070] via-[#3a178a] to-[#5a2fc2] py-20 text-white sm:py-24">
          <div aria-hidden="true" className="pointer-events-none absolute -right-24 top-10 h-96 w-96 rounded-full bg-[#f6c083]/25 blur-3xl" />
          <div className={`relative ${ancho}`}>
            <Encabezado claro sobre="Compensation" titulo="Pay that grows with you" />
            <div className="mt-10 grid gap-5 lg:grid-cols-[1fr_1.2fr]">
              <div className={`flex flex-col justify-center rounded-3xl p-8 sm:p-10 ${vidrioOscuro}`}>
                <p className="text-sm font-semibold text-white/75">Hourly rate range</p>
                <p className="mt-2 text-4xl font-black tracking-tight text-[#f6c083] sm:text-5xl">S/ 13.50 – 25.00</p>
                <p className="mt-6 text-sm leading-relaxed text-white/75">Part time and full time contracts also include a fixed salary. Hiring can also be per full course, and special programs may pay above this range.</p>
              </div>
              <ul className="grid gap-4 sm:grid-cols-2">
                {FACTORES.map((f) => (
                  <li key={f.titulo} className={`rounded-3xl p-6 ${vidrioOscuro}`}>
                    <Icon name={f.icono} className="h-6 w-6 text-[#f6c083]" />
                    <p className="mt-4 font-bold">{f.titulo}</p>
                    <p className="mt-1 text-sm text-white/70">{f.texto}</p>
                  </li>
                ))}
              </ul>
            </div>

            <h3 className="mt-16 text-xl font-extrabold">Your career path</h3>
            <p className="mt-1 text-sm text-white/70">Growth depends on openings, your performance and the needs of the organization.</p>
            <ol className="mt-6 grid gap-3 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7">
              {CARRERA.map((t, i) => (
                <li key={t} className={`flex items-center gap-3 rounded-2xl p-4 lg:block ${vidrioOscuro}`}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f6c083] text-sm font-black text-[#2b1070]">{i + 1}</span>
                  <p className="text-sm font-semibold leading-snug lg:mt-4">{t}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <Seccion id="process" manchas>
          <Encabezado sobre="Selection process" titulo="What happens after you apply" texto="Sign in any time to see which step you are on." />
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {PASOS.map((p, i) => (
              <li key={p.titulo} className={`rounded-3xl p-6 ${vidrio}`}>
                <div className="flex items-start justify-between">
                  <span className={icono}>
                    <Icon name={p.icono} className="h-5 w-5" />
                  </span>
                  <span aria-hidden="true" className="text-3xl font-black text-brand-200">{i + 1}</span>
                </div>
                <p className="mt-5 font-bold text-slate-900">{p.titulo}</p>
                <p className="mt-1 text-sm text-slate-500">{p.texto}</p>
              </li>
            ))}
          </ol>

          <div className="relative mt-20 overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-[#451c9c] to-[#2b1070] px-6 py-16 text-center text-white">
            <div aria-hidden="true" className="pointer-events-none absolute -top-20 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-[#f6c083]/30 blur-3xl" />
            <h2 className="relative text-balance text-3xl font-black tracking-tight sm:text-4xl">Ready to teach with us?</h2>
            <p className="relative mt-3 text-white/80">If you believe education changes lives, Universa is waiting for you.</p>
            <Boton className="relative mt-8" />
          </div>
        </Seccion>
      </main>

      <footer className="border-t border-brand-100 bg-brand-50">
        <div className={`flex flex-col items-center gap-5 py-10 text-sm text-slate-500 md:flex-row md:justify-between ${ancho}`}>
          <img src="/landing/logo-morado.png" alt="Universa" width="800" height="172" className="h-7 w-auto" />
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 font-semibold text-brand-700">
            <li><a href="https://wa.me/51910563442" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 hover:underline"><Icon name="phone" className="h-4 w-4" /> +51 910 563 442</a></li>
            <li><a href="https://www.somosuniversa.com" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 hover:underline"><Icon name="link" className="h-4 w-4" /> somosuniversa.com</a></li>
            <li><a href="https://www.instagram.com/somosuniversa" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 hover:underline"><Icon name="camera" className="h-4 w-4" /> @somosuniversa</a></li>
          </ul>
          <p className="text-center text-xs">We use your details only for teacher selection.</p>
        </div>
      </footer>
    </div>
  )
}
