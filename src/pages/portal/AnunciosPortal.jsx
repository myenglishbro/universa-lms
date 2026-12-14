import TarjetaAnuncio from '../../components/anuncios/TarjetaAnuncio'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import PageHeader from '../../components/ui/PageHeader'

// Sección «Announcements» del docente y del estudiante. La lista y la confirmación las maneja el portal (comparte el contador del menú).
export default function AnunciosPortal({ anuncios, error, onLeido }) {
  return (
    <>
      <PageHeader title="Announcements" description="News from administration" />
      {error && <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!anuncios ? (
        !error && <p className="text-sm text-slate-500">Loading…</p>
      ) : anuncios.length === 0 ? (
        <Card className="p-6 text-sm text-slate-500">There are no announcements right now.</Card>
      ) : (
        <div className="max-w-2xl space-y-4">
          {anuncios.map((a) => (
            <Card key={a.id} className={`p-5 ${a.leido ? '' : 'ring-2 ring-brand-300'}`}>
              <TarjetaAnuncio anuncio={a} />
              {!a.leido && (
                <Button className="mt-4" onClick={() => onLeido(a.id)}>
                  Got it
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
