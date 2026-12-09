// Direcciones CONFIRMADAS por Camila en el terreno (Fase 5, Paso B).
// La ficha muestra calle y número solo si vienen de OSM (addr:*) o de esta lista; si no, solo
// "Entre X e Y". Las que faltan están en referencia/direcciones-por-confirmar.md (se genera con
// `node scripts/address-list.ts`): cuando Camila confirme una, se agrega aquí.
// `street` es el id de la calle de la app (src/data/streets.ts).

export interface ConfirmedAddress {
  street: string
  number?: string
  /** Otras puertas (por ejemplo, una galería con salida a dos calles). */
  also?: { street: string; number?: string }[]
}

export const confirmedAddresses: Record<string, ConfirmedAddress> = {
  'casa-de-la-emancipacion': { street: 'pizarro', number: '610' },
  'teatro-san-juan': { street: 'independencia', number: '681' },
  'galerias-minchola': { street: 'bolivar', number: '682', also: [{ street: 'junin', number: '648' }] },
}
