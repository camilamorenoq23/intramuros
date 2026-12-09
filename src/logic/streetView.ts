import { contextLines } from '../data/geometry.ts'
import type { LatLon } from '../data/types.ts'
import { blockSides, entranceSide } from './placeCard.ts'
import type { QuizContext } from './questions/types.ts'

// Botón "Ver en Street View (Google Maps)" de la ficha (Fase 5, Paso B).
// Se usa el enlace PÚBLICO de Google Maps (no necesita clave): abre Street View parado EN LA CALLE,
// frente a la entrada del lugar, y mirando hacia su fachada. Todo sale de la geometría de OSM:
// - lugar dentro del óvalo: el lado de su manzana por donde se entra (si se sabe) o el más cercano;
//   el punto va sobre esa calle, a la altura del lugar, y mira de frente (perpendicular a la calle)
//   hacia el centro de la manzana.
// - paseo peatonal: parado en el paseo, mirando a lo largo de él.
// - punto de referencia (o algo sin manzana): la calle o avenida más cercana a su contorno, mirando
//   hacia el lugar.

/**
 * Excepciones revisadas a mano con las capturas de `node scripts/streetview-check.ts` (diciembre de
 * 2026): lugares que se ven mejor desde una esquina. Se mira desde ahí hacia el lugar.
 */
const FROM_CORNER: Record<string, string> = {
  // Plaza de Armas: desde la esquina se ve en diagonal, con el monumento al centro.
  'plaza-de-armas': 'orbegoso-independencia',
  // Catedral: el lado más cercano a su posición es un costado (Independencia) y a mitad de Orbegoso
  // está la casona azul vecina; desde esta esquina se ven las dos torres y el atrio.
  'catedral-de-trujillo': 'orbegoso-independencia',
}

export interface StreetViewSpot extends LatLon {
  /** Hacia dónde mira, en grados desde el norte (0 = norte, 90 = este). */
  heading: number
  /** Cómo se eligió la calle (para revisar). */
  how: 'puerta' | 'lado-cercano' | 'paseo' | 'calle-cercana' | 'esquina'
}

// Plano local en metros (alcanza para unas cuadras): x hacia el este, y hacia el norte.
const M_LAT = 110_574
const mLon = (lat: number) => 111_320 * Math.cos((lat * Math.PI) / 180)
const toXY = (p: LatLon, ref: LatLon) => ({ x: (p.lon - ref.lon) * mLon(ref.lat), y: (p.lat - ref.lat) * M_LAT })
const fromXY = (q: { x: number; y: number }, ref: LatLon): LatLon => ({ lat: ref.lat + q.y / M_LAT, lon: ref.lon + q.x / mLon(ref.lat) })
/** Rumbo de a hacia b, en grados (0 = norte, 90 = este). */
export const bearing = (a: LatLon, b: LatLon) => {
  const v = toXY(b, a)
  return (Math.atan2(v.x, v.y) * 180 / Math.PI + 360) % 360
}

/** El punto del tramo a-b más cercano a p, sin acercarse a menos de `margin` (0–0,5) de las puntas. */
function project(p: LatLon, a: LatLon, b: LatLon, margin = 0): { at: LatLon; dist: number } {
  const [P, B] = [toXY(p, a), toXY(b, a)]
  const len2 = B.x * B.x + B.y * B.y || 1
  const t = Math.max(margin, Math.min(1 - margin, (P.x * B.x + P.y * B.y) / len2))
  const q = { x: t * B.x, y: t * B.y }
  return { at: fromXY(q, a), dist: Math.hypot(P.x - q.x, P.y - q.y) }
}

const corner = (ctx: QuizContext, id: string): LatLon => {
  const c = ctx.data.intersections.find((i) => i.id === id)!
  return { lat: c.lat, lon: c.lon }
}

/** Todas las calles con coordenadas reales: las cuadras del óvalo y las calles de afuera (OSM). */
function streetLines(ctx: QuizContext): [LatLon, LatLon][] {
  const lines: [LatLon, LatLon][] = ctx.data.segments.map((s) => [corner(ctx, s.from), corner(ctx, s.to)])
  for (const l of contextLines) for (let i = 1; i < l.points.length; i++) lines.push([l.points[i - 1], l.points[i]])
  return lines
}

/** Dónde pararse y hacia dónde mirar para ver la fachada de un lugar o punto de referencia. */
export function streetViewSpot(ctx: QuizContext, placeId: string): StreetViewSpot | null {
  const landmark = ctx.data.landmarks.find((l) => l.id === placeId)
  const reference = (ctx.data.referencePoints ?? []).find((r) => r.id === placeId)
  const place = landmark ?? reference
  if (!place) return null
  const at: LatLon = { lat: place.lat, lon: place.lon }

  if (FROM_CORNER[placeId]) {
    const from = corner(ctx, FROM_CORNER[placeId])
    return { ...from, heading: bearing(from, at), how: 'esquina' }
  }

  if (landmark?.category === 'walk') {
    // Parado en el paseo, mirando a lo largo de su calle (la cuadra más cercana).
    const own = ctx.data.segments.filter((s) => s.streetId === landmark.streets[0])
    const best = own
      .map((s) => ({ s, p: project(at, corner(ctx, s.from), corner(ctx, s.to)) }))
      .sort((x, y) => x.p.dist - y.p.dist)[0]
    if (best) return { ...best.p.at, heading: bearing(corner(ctx, best.s.from), corner(ctx, best.s.to)), how: 'paseo' }
  }

  if (landmark) {
    const door = entranceSide(ctx, placeId)?.side
    const sides = blockSides(ctx, placeId)
    const side = door ?? sides[0]
    if (side) {
      const [a, b] = side.corners.map((c) => corner(ctx, c))
      const spot = project(at, a, b, 0.2).at
      // Mira de frente a la fachada: perpendicular a la calle, hacia el lado de la manzana.
      const block = ctx.model.landmarks.find((l) => l.id === placeId)!.cornerIds.map((c) => corner(ctx, c))
      const center = { lat: block.reduce((s, p) => s + p.lat, 0) / block.length, lon: block.reduce((s, p) => s + p.lon, 0) / block.length }
      const along = bearing(a, b)
      const toCenter = bearing(spot, center)
      const left = (along + 270) % 360
      const right = (along + 90) % 360
      const diff = (h: number) => Math.min(Math.abs(h - toCenter), 360 - Math.abs(h - toCenter))
      return { ...spot, heading: diff(left) < diff(right) ? left : right, how: door ? 'puerta' : 'lado-cercano' }
    }
  }

  // Sin manzana: la calle más cercana a su contorno (o a su punto), mirando hacia el lugar.
  const outline = reference?.points?.length ? reference.points : [at]
  let best: { at: LatLon; dist: number } | null = null
  for (const [a, b] of streetLines(ctx)) {
    for (const p of outline) {
      const q = project(p, a, b)
      if (!best || q.dist < best.dist) best = q
    }
  }
  if (!best) return null
  return { ...best.at, heading: bearing(best.at, at), how: 'calle-cercana' }
}

/** Enlace público de Google Maps que abre Street View (sin clave). */
export const streetViewUrl = (s: StreetViewSpot) =>
  `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${s.lat.toFixed(6)},${s.lon.toFixed(6)}&heading=${Math.round(s.heading) % 360}`

/** El enlace de Street View de un lugar (o null si no se puede calcular). */
export function streetViewLink(ctx: QuizContext, placeId: string): string | null {
  const spot = streetViewSpot(ctx, placeId)
  return spot ? streetViewUrl(spot) : null
}
