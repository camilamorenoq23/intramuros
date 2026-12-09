import { photos } from '../data/photos.ts'
import type { PlaceCard, PlacePhoto } from '../data/types.ts'

// Foto y descripción de la ficha de un lugar (Fase 5).
// Las fotos elegidas están en src/data/photos.ts (copia local de 800 px en public/fotos/, con su
// crédito). Las descripciones, en src/data/descriptions.ts.

/** La foto del lugar (o undefined: la ficha muestra "Foto pendiente"). */
export const placePhoto = (id: string, card?: PlaceCard): PlacePhoto | undefined => card?.photo ?? photos[id]

/** La descripción corta del lugar. */
export const placeDescription = (_id: string, card?: PlaceCard): string | undefined => card?.description

/** Nombre del sitio de donde sale la foto, para el crédito. */
export const PROVIDER_NAMES: Record<PlacePhoto['provider'], string> = {
  commons: 'Wikimedia Commons',
  flickr: 'Flickr',
  propia: '',
}

/** Licencias libres aceptadas: CC0, dominio público, CC BY y CC BY-SA (nada NC ni ND). */
export const FREE_LICENSE = /^(CC0( 1\.0)?|Public domain|CC BY(-SA)? \d\.\d)$/i
