// Direcciones CONFIRMADAS por Camila en el terreno (Fase 5, Paso B).
// La ficha muestra calle y número solo si vienen de OSM (addr:*) o de esta lista; si no, solo
// "Entre X e Y". Las que faltan están en referencia/direcciones-por-confirmar.md (se genera con
// `node scripts/address-list.ts`): cuando Camila confirme una, se agrega aquí.
// `street` es el id de la calle de la app (src/data/streets.ts).

export interface ConfirmedAddress {
  /** La puerta principal (la habitual). */
  street: string
  number?: string
  /**
   * Otras puertas (por ejemplo, una galería con salida a dos calles). `main: true` = también es
   * principal (San Francisco: se entra por las dos).
   */
  also?: { street: string; number?: string; main?: boolean }[]
}

export const confirmedAddresses: Record<string, ConfirmedAddress> = {
  'casa-de-la-emancipacion': { street: 'pizarro', number: '610' },
  'teatro-san-juan': { street: 'independencia', number: '681' },
  'galerias-minchola': { street: 'bolivar', number: '682', also: [{ street: 'junin', number: '648' }] },
  // Cierre de la Fase 5 (confirmado por Camila): iglesias con más de una puerta.
  'iglesia-santo-domingo': { street: 'pizarro', also: [{ street: 'bolognesi' }] },
  // Puerta principal a Bolívar, no a Orbegoso (OSM dice Orbegoso). "Bolívar 518" sale en una sola
  // guía turística (realjourneytravels.com): sin segunda fuente, va sin número.
  'iglesia-san-agustin': { street: 'bolivar' },
  // Dos puertas principales; se entra por las dos. "Colón 744" (Andina) no coincide: descartada.
  'iglesia-san-francisco': { street: 'gamarra', also: [{ street: 'independencia', main: true }] },
  // Cierre de la Fase 6 (confirmadas por Camila; eran las propuestas de referencia/puertas-por-confirmar.md).
  // Sin número: Camila confirmó la calle (los números de las guías no tienen dos fuentes que coincidan).
  // Catedral: su puerta da a Orbegoso, frente a la Plaza de Armas (Gamarra es su parte trasera).
  'catedral-de-trujillo': { street: 'orbegoso' },
  // La Merced: su puerta da a la plazuela de Pizarro.
  'iglesia-la-merced': { street: 'pizarro' },
  'casa-urquiaga': { street: 'pizarro' },
  'palacio-iturregui': { street: 'pizarro' },
  'teatro-municipal': { street: 'bolivar' },
  'casa-ganoza-chopitea': { street: 'independencia' },
  // Dos entradas principales, una por calle.
  'iglesia-el-carmen': { street: 'bolivar', also: [{ street: 'colon', main: true }] },
  'iglesia-santa-clara': { street: 'junin' },
  'iglesia-de-belen': { street: 'd-de-almagro' },
  'paraninfo-unt': { street: 'independencia' },
}
