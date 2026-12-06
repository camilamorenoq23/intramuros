import type { CityMapModel, Pt } from './cityMap.ts'
import { dist, distToSegment, landmarkVisible } from './cityMap.ts'
import type { MapTarget } from './explore.ts'
import { toScreen, type MapView } from './mapView.ts'

// ¿Qué hay bajo el dedo? Zonas táctiles invisibles, medidas en PÍXELES de la
// pantalla (no en metros), para que siempre se puedan tocar con el dedo:
// - íconos y calles: un círculo / una franja de 44 px (22 px a cada lado);
// - esquinas: hasta 44 px, pero si de lejos las calles están muy juntas, la zona
//   se achica para no tapar las calles (nunca menos de 20 px); al acercar, vuelve a 44 px.
// Prioridad: ícono > esquina > calle > entrada.

/** Medio tamaño mínimo de una zona táctil (44 px de ancho en total). */
export const TOUCH_RADIUS = 22

export interface HitOptions {
  /** ¿Se ven los íconos? (si la capa está apagada, no se pueden tocar) */
  icons: boolean
  /** Lugar elegido: se ve (y se toca) aunque el mapa esté alejado. */
  selectedLandmarkId?: string
}

export function pickTarget(model: CityMapModel, view: MapView, at: Pt, options: HitOptions): MapTarget | null {
  const S = (p: Pt) => toScreen(view, p)

  if (options.icons) {
    let best: { id: string; d: number } | null = null
    for (const l of model.landmarks) {
      // Un ícono escondido (mapa alejado) no se puede tocar.
      if (!landmarkVisible(l, view.scale, options.selectedLandmarkId)) continue
      const d = dist(S(l.at), at)
      if (d <= TOUCH_RADIUS && (!best || d < best.d)) best = { id: l.id, d }
    }
    if (best) return { kind: 'landmark', id: best.id }
  }

  // Largo en pantalla de la cuadra más corta que llega a cada esquina.
  const shortest = new Map<string, number>()
  for (const c of model.labelCandidates) {
    const len = dist(S(c.points[0]), S(c.points.at(-1)!))
    for (const id of [c.from, c.to]) shortest.set(id, Math.min(shortest.get(id) ?? Infinity, len))
  }
  let corner: { id: string; d: number } | null = null
  for (const c of model.corners) {
    const radius = Math.max(10, Math.min(TOUCH_RADIUS, (shortest.get(c.id) ?? 0) * 0.3))
    const d = dist(S(c.at), at)
    if (d <= radius && (!corner || d < corner.d)) corner = { id: c.id, d }
  }
  if (corner) return { kind: 'corner', id: corner.id }

  let street: { id: string; d: number } | null = null
  for (const c of model.labelCandidates) {
    const pts = c.points.map(S)
    for (let i = 0; i + 1 < pts.length; i++) {
      const d = distToSegment(at, pts[i], pts[i + 1])
      if (d <= TOUCH_RADIUS && (!street || d < street.d)) street = { id: c.streetId, d }
    }
  }
  if (street) return { kind: 'street', id: street.id }

  for (const e of model.entries) {
    if (distToSegment(at, S(e.from), S(e.to)) <= TOUCH_RADIUS) return { kind: 'entry', id: e.id }
  }
  return null
}
