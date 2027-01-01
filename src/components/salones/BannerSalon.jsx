// Franja de cabecera de un salón: nombre grande sobre un tono claro, lo esencial debajo, acciones a la derecha y la mascota de la academia.
// La clase `salon-amplio` hace que la página del salón aproveche las pantallas anchas (ver index.css).
export default function BannerSalon({ sobre, titulo, children, acciones }) {
  return (
    <header className="salon-amplio relative z-30 mb-4 rounded-3xl border border-white bg-gradient-to-br from-white via-brand-50 to-brand-100 shadow-lg shadow-brand-700/10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
        <span className="absolute -bottom-28 right-40 h-64 w-64 rounded-full bg-brand-200/60 blur-3xl" />
        <span className="absolute -top-20 right-4 h-52 w-52 rounded-full bg-sky-200/60 blur-3xl" />
        <img src="/login/mascota.webp" alt="" className="absolute -bottom-6 right-4 hidden h-40 w-auto drop-shadow-xl md:block" />
      </div>
      <div className="relative flex flex-wrap items-center justify-between gap-4 px-5 py-6 sm:px-8 md:min-h-40 md:pr-48">
        <div className="min-w-0 flex-1 basis-80">
          {sobre && <p className="text-sm font-semibold text-brand-700">{sobre}</p>}
          <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-ink sm:text-3xl">{titulo}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-base">{children}</div>
        </div>
        {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
      </div>
    </header>
  )
}
// Dato de la franja, en una pastilla de vidrio.
export const Pastilla = ({ children }) => <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/80 px-3 py-1 font-medium text-ink">{children}</span>
