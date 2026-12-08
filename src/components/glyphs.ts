import type { LandmarkCategory } from '../data/types.ts'

// Qué símbolo lleva cada lugar del mapa (los dibujos están en mapIcons.tsx).
// El símbolo es una PISTA DE MEMORIA: Serpost = sobre, Hotel = cama...

export type GlyphId =
  | 'church' | 'cathedral' | 'school' | 'tree' | 'monument' | 'bag' | 'cart' | 'bed'
  | 'bank' | 'envelope' | 'bolt' | 'clapper' | 'masks' | 'teddy' | 'stall'
  | 'arena' | 'trophy' | 'health' | 'townhall' | 'receipt' | 'briefcase'
  | 'casona' | 'museum' | 'scales'

/** Símbolo de cada lugar (la pista de memoria). */
const LANDMARK_GLYPH: Record<string, GlyphId> = {
  'colegio-interamericano': 'school',
  'iglesia-santo-domingo': 'church',
  serpost: 'envelope',
  'club-libertad': 'trophy',
  'hospital-belen': 'health',
  municipalidad: 'townhall',
  'plaza-de-armas': 'monument',
  'hotel-costa-del-sol': 'bed',
  'banco-de-la-nacion': 'bank',
  'colegio-santa-rosa': 'school',
  'iglesia-san-agustin': 'church',
  'mercado-central': 'stall',
  'catedral-de-trujillo': 'cathedral',
  sunat: 'receipt',
  cineplanet: 'clapper',
  zarzar: 'bag',
  'portal-f': 'bag',
  'iglesia-san-francisco': 'church',
  'teatro-san-juan': 'masks',
  'colegio-seminario': 'school',
  'colegio-raimondi': 'school',
  'iglesia-san-lorenzo': 'church',
  'metro-pizarro': 'cart',
  'teatro-municipal': 'masks',
  'museo-del-juguete': 'teddy',
  hidrandina: 'bolt',
  'colegio-marcial-acharan': 'school',
  'coliseo-inca': 'arena',
  'plazuela-el-recreo': 'tree',
  'plazuela-pinillos': 'tree',
}

/** Símbolo por categoría, para un lugar nuevo que aún no tenga el suyo. */
const CATEGORY_GLYPH: Record<LandmarkCategory, GlyphId> = {
  church: 'church', school: 'school', university: 'school', square: 'tree', walk: 'tree', shop: 'bag', bank: 'bank',
  service: 'briefcase', culture: 'masks', museum: 'museum', casona: 'casona', government: 'townhall', justice: 'scales',
  health: 'health', sport: 'trophy',
}

export function glyphFor(landmarkId: string, category: LandmarkCategory): GlyphId {
  return LANDMARK_GLYPH[landmarkId] ?? CATEGORY_GLYPH[category]
}

/** Qué significa cada símbolo, en palabras (para la leyenda). */
export const GLYPH_LABELS: Record<GlyphId, string> = {
  monument: 'Plaza',
  tree: 'Plazuela',
  church: 'Iglesia',
  cathedral: 'Catedral',
  school: 'Colegio o universidad',
  townhall: 'Gobierno',
  receipt: 'Sunat',
  envelope: 'Correo',
  bed: 'Hotel',
  bank: 'Banco',
  bolt: 'Hidrandina',
  briefcase: 'Servicio',
  health: 'Hospital',
  clapper: 'Cine',
  masks: 'Teatro',
  teddy: 'Museo',
  trophy: 'Club',
  arena: 'Coliseo',
  bag: 'Tienda',
  cart: 'Supermercado',
  stall: 'Mercado',
  casona: 'Casona',
  museum: 'Museo',
  scales: 'Justicia',
}
