import { descriptions } from '../data/descriptions.ts'
import { photos } from '../data/photos.ts'
import type { PlaceCard, PlacePhoto } from '../data/types.ts'

// Foto y descripción de la ficha de un lugar (Fase 5).
// Las fotos elegidas están en src/data/photos.ts (copia local de 800 px en public/fotos/, con su
// crédito). Las descripciones, en src/data/descriptions.ts.

/** La foto del lugar (o undefined: la ficha muestra "Foto pendiente"). */
export const placePhoto = (id: string, card?: PlaceCard): PlacePhoto | undefined => card?.photo ?? photos[id]

/** Descripción corta (qué es y cómo reconocerlo), de src/data/descriptions.ts; si no hay, la del lugar. */
export const placeDescription = (id: string, card?: PlaceCard): { about: string; recognize?: string } | undefined => {
  const d = descriptions[id]
  if (d) return { about: d.about, recognize: d.recognize }
  return card?.description ? { about: card.description } : undefined
}

/**
 * Fotos con una duda pendiente: se ven en la ficha, pero no entran a "Reconócelo por la foto"
 * hasta confirmarlas (San Francisco: sobre la puerta de la foto dice "Padres Carmelitas").
 */
export const PHOTO_IN_DOUBT = new Set(['iglesia-san-francisco'])

/** Nombre del sitio de donde sale la foto, para el crédito. */
export const PROVIDER_NAMES: Record<PlacePhoto['provider'], string> = {
  commons: 'Wikimedia Commons',
  flickr: 'Flickr',
  propia: '',
}

/** Licencias libres aceptadas: CC0, dominio público, CC BY y CC BY-SA (nada NC ni ND). */
export const FREE_LICENSE = /^(CC0( 1\.0)?|Public domain|CC BY(-SA)? \d\.\d)$/i
