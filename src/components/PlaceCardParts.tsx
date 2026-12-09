import type { LandmarkCategory, PlacePhoto } from '../data/types.ts'
import { CATEGORY_LABELS } from './categories.ts'
import { glyphFor } from './glyphs.ts'
import { Band } from './identity/IdentityParts.tsx'
import { GlyphBadge } from './mapIcons.tsx'

// Piezas de la FICHA de un lugar (Fase 5): la foto de portada (o "Foto pendiente"), el crédito
// de la foto y la vista previa que aparece al pasar el cursor por un lugar (en la compu).

/** Foto de portada de la ficha (16:9). Sin foto: un recuadro con las almenas, su ícono y "Foto pendiente". */
export function PlaceCover({ id, name, category, photo, className = '', eager = false }: {
  id: string
  name: string
  category: LandmarkCategory
  photo?: PlacePhoto
  className?: string
  /** Cargar la foto enseguida (la vista previa dura poco: no puede esperar). */
  eager?: boolean
}) {
  if (photo) {
    return (
      <img
        src={photo.url} alt={`Foto: ${name}`} loading={eager ? 'eager' : 'lazy'}
        className={`block aspect-[16/9] w-full bg-sand object-cover ${className}`}
      />
    )
  }
  return (
    <div className={`flex aspect-[16/9] w-full flex-col overflow-hidden bg-sand ${className}`} role="img" aria-label={`${name}: foto pendiente`}>
      <Band />
      <div className="flex flex-1 flex-col items-center justify-center gap-1.5">
        <GlyphBadge glyph={glyphFor(id, category)} size={44} />
        <span className="text-sm font-semibold text-muted">Foto pendiente</span>
      </div>
    </div>
  )
}

/** Crédito obligatorio de la foto: autor, licencia y enlace a su página en Wikimedia Commons. */
export function PhotoCredit({ photo }: { photo: PlacePhoto }) {
  return (
    <p className="border-t border-line-soft pt-2 text-xs leading-snug text-muted">
      Foto: {photo.author} · {photo.license} ·{' '}
      <a href={photo.source} target="_blank" rel="noreferrer" className="underline">Wikimedia Commons</a>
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
  const H = 124 + 52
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
