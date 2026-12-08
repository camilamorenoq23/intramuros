import type { LandmarkCategory } from '../data/types.ts'

// Color y nombre en pantalla de cada categoría de lugar.
export const CATEGORY_COLORS: Record<LandmarkCategory, string> = {
  church: '#7c3aed',
  school: '#2563eb',
  university: '#1d4ed8',
  square: '#16a34a',
  walk: '#15803d',
  shop: '#db2777',
  bank: '#0e7490',
  service: '#0891b2',
  culture: '#ea580c',
  museum: '#c2410c',
  casona: '#92400e',
  government: '#4b5563',
  justice: '#374151',
  health: '#dc2626',
  sport: '#65a30d',
}

export const CATEGORY_LABELS: Record<LandmarkCategory, string> = {
  church: 'Iglesia',
  school: 'Colegio',
  university: 'Universidad',
  square: 'Plaza',
  walk: 'Paseo peatonal',
  shop: 'Comercio',
  bank: 'Banco',
  service: 'Servicio',
  culture: 'Cultura',
  museum: 'Museo',
  casona: 'Casona',
  government: 'Gobierno',
  justice: 'Justicia',
  health: 'Salud',
  sport: 'Deporte',
}
