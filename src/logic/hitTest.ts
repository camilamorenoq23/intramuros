import type { CityMapModel, Pt } from './cityMap.ts'
import { dist, distToSegment, landmarkVisible } from './cityMap.ts'
import type { MapTarget } from './explore.ts'
import { fromScreen, toScreen, type MapView } from './mapView.ts'
import { pointInPolygon } from './blocks.ts'

// ¿Qué hay bajo el dedo? Zonas táctiles invisibles, medidas en PÍXELES de la
// pantalla (no en metros), para que siempre se puedan tocar con el dedo:
// - íconos y calles: un círculo / una franja de 44 px (22 px a cada lado);
// - esquinas: hasta 44 px, pero si de lejos las calles están muy juntas, la zona
//   se achica para no tapar las calles (nunca menos de 20 px); al acercar, vuelve a 44 px.
// Prioridad: ícono > acceso a la Av. España (su marca) > esquina > calle > entrada.

/** Medio tamaño mínimo de una zona táctil (44 px de ancho en total). */
export const TOUCH_RADIUS = 22

export interface HitOptions {
  /** ¿Se ven los íconos? (si la capa está apagada, no se pueden tocar) */
  icons: boolean
  /** Lugar elegido: se ve (y se toca) aunque el mapa esté alejado. */
  selectedLandmarkId?: string
  /** ¿Se ven los puntos de referencia? (capa "Puntos de referencia") */
  references?: boolean
}

export function pickTarget(model: CityMapModel, view: MapView, at: Pt, options: HitOptions): MapTarget | null {
  const S = (p: Pt) => toScreen(view, p)

  if (options.icons) {
    let best: { id: string; d: number } | null = null
    for (const l of model.landmarks) {
      // Un ícono escondido (mapa alejado) no se puede tocar. Un paseo no tiene ícono (se toca su calle).
      if (l.path || !landmarkVisible(l, view.scale, options.selectedLandmarkId)) continue
      const d = dist(S(l.at), at)
      if (d <= TOUCH_RADIUS && (!best || d < best.d)) best = { id: l.id, d }
    }
    if (best) return { kind: 'landmark', id: best.id }
  }

  // La marca de un resto de la muralla (baluarte) también gana a la esquina de al lado.
  if (options.references) {
    for (const r of model.references) {
      if (r.kind !== 'building' && dist(S(r.at), at) <= 14) return { kind: 'reference', id: r.id }
    }
  }

  // La marca de un acceso (pequeña, sobre la Av. España) gana a la esquina que tenga al lado.
  for (const a of model.accesses) {
    if (dist(S(a.from), at) <= 12) return { kind: 'access', id: a.id }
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

  // El tramo de afuera de un acceso (la avenida que se aleja).
  for (const a of model.accesses) {
    if (distToSegment(at, S(a.from), S(a.to)) <= TOUCH_RADIUS * 0.7) return { kind: 'access', id: a.id }
  }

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
  // Al final, dentro de la forma de un punto de referencia (estadio, centro comercial...).
  if (options.references) {
    const p = fromScreen(view, at)
    for (const r of model.references) {
      if (r.points && pointInPolygon(p, r.points)) return { kind: 'reference', id: r.id }
    }
  }
  return null
}

// ── Toques en las preguntas ───────────────────────────────────────
// En una pregunta solo cuenta UNA clase de cosa (una esquina, una calle o una manzana):
// así, tocar cerca de una esquina cuando se pide una calle no "roba" el toque.

/** La esquina más cercana al dedo (hasta 30 px). */
export function pickCorner(model: CityMapModel, view: MapView, at: Pt): MapTarget | null {
  let best: { id: string; d: number } | null = null
  for (const c of model.corners) {
    const d = dist(toScreen(view, c.at), at)
    if (d <= 30 && (!best || d < best.d)) best = { id: c.id, d }
  }
  return best && { kind: 'corner', id: best.id }
}

/** La calle más cercana al dedo (hasta 22 px de su línea). */
export function pickStreet(model: CityMapModel, view: MapView, at: Pt): MapTarget | null {
  let best: { id: string; d: number } | null = null
  for (const c of model.labelCandidates) {
    const pts = c.points.map((p) => toScreen(view, p))
    for (let i = 0; i + 1 < pts.length; i++) {
      const d = distToSegment(at, pts[i], pts[i + 1])
      if (d <= TOUCH_RADIUS && (!best || d < best.d)) best = { id: c.streetId, d }
    }
  }
  return best && { kind: 'street', id: best.id }
}

/**
 * La manzana bajo el dedo: la que encierra ese punto entre las esquinas que la rodean
 * (incluye media calle alrededor, para que no haga falta tocar justo el centro).
 */
export function pickBlock(model: CityMapModel, view: MapView, at: Pt): MapTarget | null {
  const p = fromScreen(view, at)
  const cornerAt = new Map(model.corners.map((c) => [c.id, c.at]))
  for (const b of model.blocks) {
    const poly = b.cornerIds.map((id) => cornerAt.get(id)!).filter(Boolean)
    if (poly.length >= 3 && pointInPolygon(p, poly)) return { kind: 'block', id: b.id }
  }
  return null
}
