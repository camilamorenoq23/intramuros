import type { LandmarkCategory } from '../data/types.ts'

// Color y nombre en pantalla de cada categoría de lugar.
export const CATEGORY_COLORS: Record<LandmarkCategory, string> = {
  church: '#7c3aed',
  school: '#2563eb',
  square: '#16a34a',
  shop: '#db2777',
  service: '#0891b2',
  culture: '#ea580c',
  government: '#4b5563',
  health: '#dc2626',
  sport: '#65a30d',
}

export const CATEGORY_LABELS: Record<LandmarkCategory, string> = {
  church: 'Iglesia',
  school: 'Colegio',
  square: 'Plaza',
  shop: 'Comercio',
  service: 'Servicio',
  culture: 'Cultura',
  government: 'Gobierno',
  health: 'Salud',
  sport: 'Deporte',
}
