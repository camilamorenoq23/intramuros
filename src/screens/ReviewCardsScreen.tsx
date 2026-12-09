import { useEffect } from 'react'
import { PhotoCredit, PlaceCover } from '../components/PlaceCardParts.tsx'
import { CATEGORY_LABELS } from '../components/categories.ts'
import { descriptions } from '../data/descriptions.ts'
import { landmarks, referencePoints, type LandmarkCategory } from '../data/index.ts'
import { quizCtx } from '../logic/appModel.ts'
import { doorsText, placeAddress, walkText } from '../logic/placeCard.ts'
import { placePhoto, recognizeText } from '../logic/placePhotos.ts'
import { streetViewLink } from '../logic/streetView.ts'

// Galería INTERNA "#revisar-fichas" (Fase 5, Paso B): solo existe en la computadora de desarrollo
// (npm run dev); no tiene botón ni enlace en la app y la versión publicada no la incluye.
// Muestra las fichas una por una: la foto preseleccionada (y por qué), las demás candidatas en
// miniatura (Commons y Flickr), la descripción con sus fuentes y la dirección. Camila revisa aquí.

interface Candidate { file?: string; title?: string; page: string; thumb: string; author: string; license: string; width: number; height: number; origin?: string }
interface CommonsEntry { place: { id: string }; wikidata?: { id: string; label: string; how: string; distance: number; status: string }; photos: Candidate[] }
interface Pick { id: string; provider: string; ref: string; why: string }

// Datos privados de referencia/ (solo en desarrollo).
const commonsFiles = import.meta.glob<CommonsEntry[]>('../../referencia/fotos/candidatas.json', { eager: true, import: 'default' })
const flickrFiles = import.meta.glob<Record<string, Candidate[]>>('../../referencia/fotos/flickr.json', { eager: true, import: 'default' })
const pickFiles = import.meta.glob<{ photoPicks: Pick[]; NO_PICK: Record<string, string> }>('../../scripts/photo-picks.ts', { eager: true })
const commons = Object.values(commonsFiles)[0] ?? []
const flickr = Object.values(flickrFiles)[0] ?? {}
const picks = Object.values(pickFiles)[0] ?? { photoPicks: [], NO_PICK: {} }

const PLACES = [
  ...landmarks.map((l) => ({ id: l.id, name: l.name, category: l.category as LandmarkCategory, card: l, group: 'Lugar' })),
  ...(referencePoints ?? []).map((r) => ({ id: r.id, name: r.name, category: 'service' as LandmarkCategory, card: r, group: 'Punto de referencia' })),
]

export default function ReviewCardsScreen({ id, onGo }: { id?: string; onGo: (id: string) => void }) {
  const index = Math.max(0, PLACES.findIndex((p) => p.id === id))
  const place = PLACES[index]
  const go = (i: number) => onGo(PLACES[(i + PLACES.length) % PLACES.length].id)
  // Flechas del teclado: anterior y siguiente.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') go(index - 1)
      if (e.key === 'ArrowRight') go(index + 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const photo = placePhoto(place.id, place.card)
  const pick = picks.photoPicks.find((p) => p.id === place.id)
  const entry = commons.find((e) => e.place.id === place.id)
  const candidates = [
    ...(entry?.photos ?? []).map((c, i) => ({ ...c, tag: `C${i + 1}`, site: 'Commons', key: c.file! })),
    ...(flickr[place.id] ?? []).map((c, i) => ({ ...c, tag: `F${i + 1}`, site: 'Flickr', key: c.page })),
  ]
  const description = descriptions[place.id]
  const address = placeAddress(quizCtx, place.id)
  const walk = walkText(quizCtx, place.id)
  const streetView = streetViewLink(quizCtx, place.id)
  const withPhoto = PLACES.filter((p) => placePhoto(p.id, p.card)).length

  return (
    <div className="min-h-dvh bg-ground text-ink">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-line bg-white px-3 py-2">
        <h1 className="mr-auto text-base font-bold">Revisar fichas <span className="font-normal text-muted">(interno · {withPhoto} de {PLACES.length} con foto)</span></h1>
        <button type="button" onClick={() => go(index - 1)} className="min-h-[44px] rounded-btn border border-line px-3 font-semibold">← Anterior</button>
        <select
          value={place.id} onChange={(e) => onGo(e.target.value)} aria-label="Ir a la ficha"
          className="min-h-[44px] max-w-[11rem] rounded-btn border border-line bg-white px-2"
        >
          {PLACES.map((p, i) => <option key={p.id} value={p.id}>{i + 1}. {p.name}</option>)}
        </select>
        <button type="button" onClick={() => go(index + 1)} className="min-h-[44px] rounded-btn border border-line px-3 font-semibold">Siguiente →</button>
      </header>

      <main className="mx-auto grid max-w-6xl gap-5 p-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:p-5">
        <section className="space-y-3">
          <p className="text-sm text-muted">{index + 1} de {PLACES.length} · {place.group}{place.group === 'Lugar' ? ` · ${CATEGORY_LABELS[place.category]}` : ''}</p>
          <h2 className="font-display text-2xl font-bold">{place.name}</h2>
          <div className="overflow-hidden rounded-card border border-line bg-white">
            <PlaceCover id={place.id} name={place.name} category={place.category} photo={photo} streetView={streetView} eager />
            <div className="space-y-1.5 p-3 text-sm">
              {pick && <p><b>Preseleccionada:</b> {pick.why}</p>}
              {!pick && picks.NO_PICK[place.id] && <p><b>Sin preselección:</b> {picks.NO_PICK[place.id]}</p>}
              {!pick && !picks.NO_PICK[place.id] && <p><b>Sin foto libre.</b> Ver referencia/fotos-por-tomar.md.</p>}
              {photo && <PhotoCredit photo={photo} />}
            </div>
          </div>
          {entry?.wikidata && (
            <p className="text-sm">
              Wikidata: <a className="underline" href={`https://www.wikidata.org/wiki/${entry.wikidata.id}`} target="_blank" rel="noreferrer">{entry.wikidata.id}</a>{' '}
              "{entry.wikidata.label}" ({entry.wikidata.how}, a {Math.round(entry.wikidata.distance)} m):{' '}
              <b className={entry.wikidata.status === 'aceptado' ? 'text-ink' : 'text-almagre'}>{entry.wikidata.status}</b>
            </p>
          )}
        </section>

        <section className="space-y-4">
          <div className="rounded-card border border-line bg-white p-3">
            <h3 className="mb-1 text-sm font-bold uppercase tracking-wide text-muted">Descripción</h3>
            {description ? (
              <>
                <p className="leading-relaxed">{description.about}</p>
                {description.recognize && (
                  <p className="mt-2 leading-relaxed">
                    <b>Cómo reconocerlo:</b> {description.recognize}
                    {!recognizeText(place.id, place.card) && <i className="text-almagre"> (oculto en la app: visto en {description.seenIn === 'street-view' ? 'Street View' : 'otra foto'}, por confirmar)</i>}
                  </p>
                )}
                <ul className="mt-3 space-y-1.5 border-t border-line-soft pt-2 text-sm">
                  {description.facts.map((f) => (
                    <li key={f.claim}>
                      {f.claim}{' '}
                      <span className="text-muted">— {f.sources.map((s, i) => <span key={s.url}>{i ? ' · ' : ''}<a href={s.url} target="_blank" rel="noreferrer" className="underline">{s.label}</a></span>)}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : <p className="text-muted">Todavía sin descripción.</p>}
          </div>

          <div className="rounded-card border border-line bg-white p-3 text-sm">
            <h3 className="mb-1 font-bold uppercase tracking-wide text-muted">Dirección y cómo llegar</h3>
            {address ? <p>{doorsText(address) ?? address.street ?? '(calle por confirmar)'} · {address.between} · <i>{address.source}</i></p> : <p className="text-muted">Sin dirección (plaza, paseo o punto de referencia).</p>}
            {walk && <p className="mt-1">{walk}</p>}
            {streetView && <p className="mt-1"><a href={streetView} target="_blank" rel="noreferrer" className="underline">Abrir Street View</a></p>}
          </div>

          <div>
            <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">Candidatas ({candidates.length})</h3>
            {candidates.length ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {candidates.map((c) => {
                  const chosen = pick?.ref === c.key
                  return (
                    <a key={c.key} href={c.page} target="_blank" rel="noreferrer" className={`block overflow-hidden rounded-card border bg-white text-xs ${chosen ? 'border-almagre ring-2 ring-almagre' : 'border-line'}`}>
                      <img src={c.thumb} alt="" loading="lazy" className="aspect-[4/3] w-full bg-sand object-cover" />
                      <span className="block p-1.5 leading-snug">
                        <b>{c.tag}</b>{chosen ? ' · elegida' : ''} · {c.site} · {c.width}×{c.height}<br />
                        {c.author} · {c.license}
                      </span>
                    </a>
                  )
                })}
              </div>
            ) : <p className="text-sm text-muted">Ninguna candidata con licencia libre.</p>}
          </div>
        </section>
      </main>
    </div>
  )
}
