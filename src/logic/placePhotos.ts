import { descriptions } from '../data/descriptions.ts'
import { photos } from '../data/photos.ts'
import type { PlaceCard, PlacePhoto } from '../data/types.ts'

// Foto y descripción de la ficha de un lugar (Fase 5).
// Las fotos elegidas están en src/data/photos.ts (copia local de 800 px en public/fotos/, con su
// crédito). Las descripciones, en src/data/descriptions.ts.

/** La foto del lugar (o undefined: la ficha muestra "Foto pendiente"). */
export const placePhoto = (id: string, card?: PlaceCard): PlacePhoto | undefined => card?.photo ?? photos[id]

/**
 * "Cómo reconocerlo" SOLO con respaldo (cierre de la Fase 5): sus rasgos se revisaron en la foto
 * elegida para ese lugar (seenIn 'foto') y la ficha muestra esa foto. Los que salen solo de Street
 * View quedan ocultos hasta que Camila los confirme (referencia/reconocer-por-confirmar.md, con
 * `node scripts/recognize-list.ts`); al confirmarlos con una foto propia, se cambia seenIn a 'foto'.
 */
export const recognizeText = (id: string, card?: PlaceCard): string | undefined => {
  const d = descriptions[id]
  return d?.recognize && d.seenIn === 'foto' && placePhoto(id, card) ? d.recognize : undefined
}

/** Descripción corta (qué es y cómo reconocerlo), de src/data/descriptions.ts; si no hay, la del lugar. */
export const placeDescription = (id: string, card?: PlaceCard): { about: string; recognize?: string } | undefined => {
  const d = descriptions[id]
  if (d) return { about: d.about, recognize: recognizeText(id, card) }
  return card?.description ? { about: card.description } : undefined
}

/**
 * Fotos con una duda pendiente: se ven en la ficha, pero no entran a "Reconócelo por la foto"
 * hasta confirmarlas. Hoy ninguna: Camila confirmó San Francisco (el letrero "Padres Carmelitas"
 * de su foto no importa) y el Paraninfo de la UNT.
 */
export const PHOTO_IN_DOUBT = new Set<string>()

/** Proporciones del marco de una foto: entre 4:3 (más alta) y 16:9 (más ancha). */
export const FRAME_TALLEST = 4 / 3
export const FRAME_WIDEST = 16 / 9

/**
 * Cómo se muestra una foto (Fase 5, cierre). El ARCHIVO nunca se recorta: el marco toma la forma
 * de la foto (si es de 4:3 a 16:9, se ve entera); si es más ancha o más alta, se recorta en
 * pantalla alrededor de su punto de enfoque (focusX, focusY). Con fit 'contain' se ve entera,
 * con bordes, en un marco de 4:3.
 */
export function photoFrame(photo: PlacePhoto): { aspect: number; fit: 'cover' | 'contain'; position: string } {
  const ratio = photo.width && photo.height ? photo.width / photo.height : FRAME_WIDEST
  const fit = photo.fit ?? 'cover'
  const aspect = fit === 'contain' ? FRAME_TALLEST : Math.min(FRAME_WIDEST, Math.max(FRAME_TALLEST, ratio))
  return { aspect, fit, position: `${photo.focusX ?? 50}% ${photo.focusY ?? 50}%` }
}

/** ¿Cuánto de la foto se ve en su marco? (1 = entera; 0,8 = el 80 %). Para las pruebas. */
export function visibleShare(photo: PlacePhoto): number {
  const { aspect, fit } = photoFrame(photo)
  if (fit === 'contain' || !photo.width || !photo.height) return 1
  const ratio = photo.width / photo.height
  return ratio > aspect ? aspect / ratio : ratio / aspect
}

/** Nombre del sitio de donde sale la foto, para el crédito. */
export const PROVIDER_NAMES: Record<PlacePhoto['provider'], string> = {
  commons: 'Wikimedia Commons',
  flickr: 'Flickr',
  propia: '',
}

/** Licencias libres aceptadas: CC0, dominio público, CC BY y CC BY-SA (nada NC ni ND). */
export const FREE_LICENSE = /^(CC0( 1\.0)?|Public domain|CC BY(-SA)? \d\.\d)$/i
