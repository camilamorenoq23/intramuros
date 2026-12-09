import type { EntryPoint, Segment } from '../data/types.ts'

// ¿La portada es ENTRADA, SALIDA, DOBLE o PEATONAL? (Fase 4, Ajustes, Paso 1)
// No se guarda a mano: sale del sentido de la PRIMERA cuadra de la calle interior, la que
// empieza en la Av. España.
// - entrada: esa cuadra se aleja de la Av. España (los autos entran al centro);
// - salida: esa cuadra va hacia la Av. España (los autos salen; a pie sí se entra);
// - doble: esa cuadra es de doble sentido;
// - peatonal: esa cuadra es peatonal.

export type PortalType = 'entrada' | 'salida' | 'doble' | 'peatonal'

export const PORTAL_TYPE_LABELS: Record<PortalType, string> = {
  entrada: 'Entrada',
  salida: 'Salida',
  doble: 'Doble sentido',
  peatonal: 'Peatonal',
}

/** La primera cuadra de la calle interior, desde la esquina con la Av. España. */
export function firstBlock(entry: Pick<EntryPoint, 'intersectionId' | 'continuationOf'>, segments: Segment[]): Segment | undefined {
  return segments.find((s) => s.streetId === entry.continuationOf && (s.from === entry.intersectionId || s.to === entry.intersectionId))
}

export function portalType(entry: Pick<EntryPoint, 'intersectionId' | 'continuationOf'>, segments: Segment[]): PortalType {
  const seg = firstBlock(entry, segments)
  if (!seg) return 'peatonal'
  if (seg.flow === 'pedestrian') return 'peatonal'
  if (seg.flow === 'twoway') return 'doble'
  return seg.from === entry.intersectionId ? 'entrada' : 'salida'
}

/** ¿Se puede entrar en auto al centro por esta portada? (Entradas y portadas de doble sentido.) */
export const canEnterByCar = (type: PortalType) => type === 'entrada' || type === 'doble'
