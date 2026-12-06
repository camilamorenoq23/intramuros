import type { LandmarkCategory } from '../data/types.ts'

// Qué símbolo lleva cada lugar del mapa (los dibujos están en mapIcons.tsx).
// El símbolo es una PISTA DE MEMORIA: Bomberos = llama, Hotel = cama...

export type GlyphId =
  | 'church' | 'cathedral' | 'school' | 'tree' | 'monument' | 'bag' | 'cart' | 'flame' | 'bed'
  | 'bank' | 'envelope' | 'bolt' | 'clapper' | 'masks' | 'teddy' | 'stall' | 'shirt' | 'page'
  | 'sofa' | 'bread' | 'arena' | 'trophy' | 'health' | 'townhall' | 'receipt' | 'bowl' | 'briefcase'

/** Símbolo de cada lugar (la pista de memoria). */
const LANDMARK_GLYPH: Record<string, GlyphId> = {
  'colegio-interamericano': 'school',
  'iglesia-santo-domingo': 'church',
  serpost: 'envelope',
  'club-libertad': 'trophy',
  'hospital-belen': 'health',
  bomberos: 'flame',
  boulevard: 'bag',
  'fito-pan': 'bread',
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
  'plaza-vea': 'cart',
  'el-virrey': 'bag',
  'inversiones-lima': 'bag',
  zarzar: 'bag',
  'portal-f': 'bag',
  'iglesia-san-francisco': 'church',
  'teatro-san-juan': 'masks',
  'colegio-seminario': 'school',
  'colegio-raimondi': 'school',
  'iglesia-san-lorenzo': 'church',
  'copy-ventas': 'page',
  'metro-pizarro': 'cart',
  'teatro-municipal': 'masks',
  walon: 'shirt',
  'museo-del-juguete': 'teddy',
  'chifa-chung-heng': 'bowl',
  hidrandina: 'bolt',
  'colegio-marcial-acharan': 'school',
  'coliseo-inca': 'arena',
  'tiendas-boris': 'sofa',
  'plazuela-el-recreo': 'tree',
}

/** Símbolo por categoría, para un lugar nuevo que aún no tenga el suyo. */
const CATEGORY_GLYPH: Record<LandmarkCategory, GlyphId> = {
  church: 'church', school: 'school', square: 'tree', shop: 'bag', service: 'briefcase',
  culture: 'masks', government: 'townhall', health: 'health', sport: 'trophy',
}

export function glyphFor(landmarkId: string, category: LandmarkCategory): GlyphId {
  return LANDMARK_GLYPH[landmarkId] ?? CATEGORY_GLYPH[category]
}

export const ICON_NAVY = '#1f2d4d'

/** Qué significa cada símbolo, en palabras (para la leyenda). */
export const GLYPH_LABELS: Record<GlyphId, string> = {
  monument: 'Plaza',
  tree: 'Plazuela',
  church: 'Iglesia',
  cathedral: 'Catedral',
  school: 'Colegio',
  townhall: 'Municipalidad',
  receipt: 'Sunat',
  envelope: 'Correo',
  flame: 'Bomberos',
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
  shirt: 'Ropa',
  page: 'Copias',
  sofa: 'Muebles',
  bread: 'Panadería',
  bowl: 'Chifa',
}
