import type { LandmarkCategory, PlacePhoto } from '../data/types.ts'
import { photoFrame, PROVIDER_NAMES } from '../logic/placePhotos.ts'
import { CATEGORY_LABELS } from './categories.ts'
import { glyphFor } from './glyphs.ts'
import { Band } from './identity/IdentityParts.tsx'
import { GlyphBadge } from './mapIcons.tsx'

// Piezas de la FICHA de un lugar (Fase 5): la foto de portada (o "Foto pendiente"), el crédito
// de la foto y la vista previa que aparece al pasar el cursor por un lugar (en la compu).

/**
 * Una foto en su marco (Fase 5, cierre): el marco toma la forma de la foto (de 4:3 a 16:9) y, si
 * hay que recortar en pantalla, se ve la parte de su punto de enfoque. El archivo no cambia.
 * `maxHeight` (opcional, CSS): achica el marco sin deformarlo (en "Reconócelo").
 */
export function PhotoImage({ photo, alt, className = '', eager = false, maxHeight }: {
  photo: PlacePhoto
  alt: string
  className?: string
  eager?: boolean
  maxHeight?: string
}) {
  const frame = photoFrame(photo)
  return (
    <div
      className={`relative mx-auto w-full overflow-hidden bg-sand ${className}`}
      style={{ aspectRatio: String(frame.aspect), ...(maxHeight ? { maxHeight, maxWidth: `calc(${maxHeight} * ${frame.aspect.toFixed(4)})` } : {}) }}
    >
      <img
        src={photo.url} alt={alt} loading={eager ? 'eager' : 'lazy'}
        width={photo.width} height={photo.height}
        className="absolute inset-0 block h-full w-full"
        style={{ objectFit: frame.fit, objectPosition: frame.position }}
      />
    </div>
  )
}

/** Foto de portada de la ficha. Sin foto: un recuadro de 16:9 con las almenas, su ícono y "Foto pendiente". */
export function PlaceCover({ id, name, category, photo, className = '', eager = false, streetView }: {
  id: string
  name: string
  category: LandmarkCategory
  photo?: PlacePhoto
  className?: string
  /** Cargar la foto enseguida (la vista previa dura poco: no puede esperar). */
  eager?: boolean
  /** Sin foto: enlace a Street View para verlo mientras tanto (no en la vista previa, que no se toca). */
  streetView?: string | null
}) {
  if (photo) {
    return <PhotoImage photo={photo} alt={`Foto: ${name}`} eager={eager} className={className} />
  }
  return (
    <div className={`flex aspect-[16/9] w-full flex-col overflow-hidden bg-sand ${className}`} role="img" aria-label={`${name}: foto pendiente`}>
      <Band />
      <div className="flex flex-1 flex-col items-center justify-center gap-1.5">
        <GlyphBadge glyph={glyphFor(id, category)} size={44} />
        <span className="text-sm font-semibold text-muted">Foto pendiente</span>
        {streetView && (
          <a href={streetView} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-almagre underline underline-offset-2">
            Mientras tanto, míralo en Street View
            <span className="sr-only"> (se abre en una pestaña nueva)</span>
          </a>
        )}
      </div>
    </div>
  )
}

/** Botón "Ver en Street View (Google Maps)": abre en una pestaña nueva, parado frente a la entrada. */
export function StreetViewButton({ href }: { href: string }) {
  return (
    <a
      href={href} target="_blank" rel="noopener noreferrer"
      className="inline-flex min-h-[44px] items-center gap-2 rounded-btn border border-line-strong bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-sand"
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="shrink-0 text-almagre">
        <circle cx="12" cy="5" r="2.6" fill="currentColor" />
        <path d="M8.5 9.5h7l-1 6h-1.6l-.6 6h-1.6l-.6-6H9.5z" fill="currentColor" />
      </svg>
      Ver en Street View (Google Maps)
      <span aria-hidden="true">↗</span>
      <span className="sr-only">(se abre en una pestaña nueva)</span>
    </a>
  )
}

/** Descripción de la ficha: qué es y, si se sabe, cómo reconocerlo (rasgos que se ven). */
export function PlaceAbout({ about, recognize }: { about: string; recognize?: string }) {
  return (
    <section className="space-y-1.5 text-[15px] leading-relaxed text-ink">
      <p>{about}</p>
      {recognize && (
        <p>
          <span className="font-bold">Cómo reconocerlo: </span>
          {recognize}
        </p>
      )}
    </section>
  )
}

/** Crédito obligatorio de la foto: autor, licencia (con su enlace) y su página (Commons o Flickr). */
export function PhotoCredit({ photo }: { photo: PlacePhoto }) {
  if (photo.provider === 'propia') return <p className="border-t border-line-soft pt-2 text-xs leading-snug text-muted">Foto: {photo.author}</p>
  return (
    <p className="border-t border-line-soft pt-2 text-xs leading-snug text-muted">
      Foto: {photo.author} ·{' '}
      {photo.licenseUrl ? <a href={photo.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline">{photo.license}</a> : photo.license}
      {photo.source && (
        <>
          {' · '}
          <a href={photo.source} target="_blank" rel="noopener noreferrer" className="underline">{PROVIDER_NAMES[photo.provider]}</a>
        </>
      )}
    </p>
  )
}

/**
 * Vista previa al pasar el cursor por un lugar (compu): foto y nombre, junto a su ícono.
 * No se puede tocar (deja pasar el mouse al mapa). Va arriba del ícono; si no cabe, abajo.
 */
export function PlacePreview({ id, name, category, photo, at, bounds }: {
  id: string
  name: string
  category: LandmarkCategory
  photo?: PlacePhoto
  /** Centro del ícono en la pantalla. */
  at: { x: number; y: number }
  /** Rectángulo donde puede ir (el espacio libre del mapa). */
  bounds: { x: number; y: number; width: number; height: number }
}) {
  const W = 220
  const H = Math.round(W / (photo ? photoFrame(photo).aspect : 16 / 9)) + 52
  const left = Math.min(Math.max(at.x - W / 2, bounds.x + 8), bounds.x + bounds.width - W - 8)
  const above = at.y - 22 - H >= bounds.y + 8
  const top = above ? at.y - 22 - H : at.y + 22
  return (
    <div
      className="pointer-events-none absolute z-30 overflow-hidden rounded-card border border-line bg-white shadow-lg"
      style={{ left, top, width: W }}
      aria-hidden="true"
    >
      <PlaceCover id={id} name={name} category={category} photo={photo} eager />
      <div className="px-3 py-2">
        <p className="truncate text-sm font-bold text-ink">{name}</p>
        <p className="truncate text-xs text-muted">{CATEGORY_LABELS[category]} · Haz clic para ver su ficha</p>
      </div>
    </div>
  )
}
