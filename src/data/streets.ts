import type { Street } from './types.ts'

// Calles dentro del óvalo de la Av. España, más la propia Av. España.
// Sentidos tal como las flechas de la imagen (← → ↑ ↓ en la imagen).
// Las excepciones de doble sentido están en segments.ts, con su fuente.
export const streets: Street[] = [
  // Horizontales, de arriba hacia abajo
  { id: 'a-ugarte', name: 'A. Ugarte', kind: 'street', axis: 'horizontal', order: 1, direction: 'left', source: 'mapa' },
  { id: 'bolognesi', name: 'Bolognesi', kind: 'street', axis: 'horizontal', order: 2, direction: 'right', source: 'mapa' },
  { id: 'd-de-almagro', name: 'D. de Almagro', kind: 'street', axis: 'horizontal', order: 3, direction: 'left', source: 'mapa' },
  { id: 'orbegoso', name: 'Orbegoso', kind: 'street', axis: 'horizontal', order: 4, direction: 'right', source: 'mapa' },
  { id: 'gamarra', name: 'Gamarra', kind: 'street', axis: 'horizontal', order: 5, direction: 'left', source: 'mapa', note: 'Excepción: la cuadra Av. España → Zepita es de doble sentido (dos calzadas con un jardín al medio; confirmado por Camila).' },
  { id: 'junin', name: 'Junín', kind: 'street', axis: 'horizontal', order: 6, direction: 'right', source: 'mapa', note: 'Excepción: la cuadra Zepita → Av. España es de doble sentido (confirmado por Camila).' },
  { id: 'colon', name: 'Colón', kind: 'street', axis: 'horizontal', order: 7, direction: 'left', source: 'mapa' },
  { id: 'estete', name: 'Estete', kind: 'street', axis: 'horizontal', order: 8, direction: 'right', source: 'mapa' },

  // Verticales, de izquierda a derecha
  { id: 'grau', name: 'Grau', kind: 'street', axis: 'vertical', order: 1, direction: 'up', source: 'mapa' },
  { id: 'ayacucho', name: 'Ayacucho', kind: 'street', axis: 'vertical', order: 2, direction: 'down', source: 'mapa' },
  { id: 'bolivar', name: 'Bolívar', kind: 'street', axis: 'vertical', order: 3, direction: 'up', source: 'mapa' },
  {
    id: 'pizarro',
    name: 'Pizarro',
    kind: 'pedestrian',
    axis: 'vertical',
    order: 4,
    direction: 'mixed',
    source: 'confirmado-camila',
    note: 'Av. España → Orbegoso: vehicular ↓ (confirmado por Camila). Orbegoso → Estete: peatonal. Luego la Plazuela El Recreo.',
  },
  { id: 'independencia', name: 'Independencia', kind: 'street', axis: 'vertical', order: 5, direction: 'up', source: 'mapa' },
  { id: 'san-martin', name: 'San Martín', kind: 'street', axis: 'vertical', order: 6, direction: 'down', source: 'mapa' },
  { id: 'zepita', name: 'Zepita', kind: 'street', axis: 'vertical', order: 7, direction: 'up', source: 'mapa' },

  // Anillo
  { id: 'av-espana', name: 'Av. España', kind: 'avenue', axis: 'ring', order: 0, direction: 'twoway', source: 'confirmado-camila' },
]
