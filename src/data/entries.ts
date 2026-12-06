import type { EntryPoint } from './types.ts'

// Avenidas (y un jirón) que salen del óvalo. Solo se guardan como puntos de
// entrada: dónde nacen en el anillo y hacia dónde se alejan en la imagen.
// Las calles de fuera del óvalo quedan para después.
export const entries: EntryPoint[] = [
  { id: 'av-larco', name: 'Av. Larco', kind: 'avenue', intersectionId: 'espana-pizarro-arriba', side: 'top', continuationOf: 'pizarro', outerX: 965, outerY: 56, source: 'mapa' },
  { id: 'av-moche', name: 'Av. Moche', kind: 'avenue', intersectionId: 'espana-d-de-almagro-izquierda', side: 'left', continuationOf: 'd-de-almagro', outerX: 56, outerY: 893, source: 'mapa' },
  { id: 'av-mansiche', name: 'Av. Mansiche', kind: 'avenue', intersectionId: 'espana-orbegoso-derecha', side: 'right', continuationOf: 'orbegoso', outerX: 2232, outerY: 1423, source: 'mapa' },
  { id: 'av-vera-enriquez', name: 'Av. Vera Enríquez', kind: 'avenue', intersectionId: 'espana-junin-derecha', side: 'right', continuationOf: 'junin', outerX: 2372, outerY: 1904, source: 'mapa' },
  { id: 'av-miraflores', name: 'Av. Miraflores', kind: 'avenue', intersectionId: 'espana-san-martin-abajo', side: 'bottom', continuationOf: 'san-martin', outerX: 1451, outerY: 2776, source: 'mapa' },
  { id: 'av-el-ejercito', name: 'Av. El Ejército', kind: 'avenue', intersectionId: 'espana-independencia-abajo', side: 'bottom', continuationOf: 'independencia', outerX: 1249, outerY: 2776, source: 'mapa' },
  { id: 'av-tupac-amaru', name: 'Av. Tupac Amaru', kind: 'avenue', intersectionId: 'espana-bolivar-abajo', side: 'bottom', outerX: 1144, outerY: 2804, source: 'mapa' },
  { id: 'av-peru', name: 'Av. Perú', kind: 'avenue', intersectionId: 'espana-bolivar-abajo', side: 'bottom', continuationOf: 'bolivar', outerX: 788, outerY: 2790, source: 'mapa' },
  { id: 'jr-union', name: 'Jr. Unión', kind: 'jiron', intersectionId: 'espana-ayacucho-abajo', side: 'bottom', continuationOf: 'ayacucho', outerX: 572, outerY: 2776, source: 'mapa' },
]
