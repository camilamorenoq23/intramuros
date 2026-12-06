import type { Intersection, Landmark, LatLon, Segment } from '../data/types.ts'
import { averageLatLon } from './projection.ts'

// Manzanas: las "caras" del grafo, es decir, los polígonos cerrados que forman
// las cuadras. Sirven para ubicar cada lugar en coordenadas reales usando el
// centro de su manzana (promedio de sus esquinas).
// Se calculan con las coordenadas de la imagen (x, y), donde están los íconos.

interface Point {
  x: number
  y: number
}

export interface Block {
  /** Esquinas en orden alrededor de la manzana. */
  cornerIds: string[]
  /** Calles de las cuadras que forman su borde. */
  streetIds: string[]
  /** Área en píxeles² de la imagen. */
  area: number
}

/** Todas las manzanas (sin contar el "exterior" del óvalo). */
export function findBlocks(intersections: Intersection[], segments: Segment[]): Block[] {
  const node = new Map(intersections.map((n) => [n.id, n]))
  // Vecinos de cada esquina, ordenados por ángulo.
  const neighbors = new Map<string, string[]>()
  const streetOf = new Map<string, string>()
  for (const s of segments) {
    for (const [a, b] of [[s.from, s.to], [s.to, s.from]]) {
      const list = neighbors.get(a) ?? []
      if (!list.includes(b)) list.push(b)
      neighbors.set(a, list)
      streetOf.set(`${a}>${b}`, s.streetId)
    }
  }
  const angle = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x)
  for (const [id, list] of neighbors) {
    const p = node.get(id)!
    list.sort((a, b) => angle(p, node.get(a)!) - angle(p, node.get(b)!))
  }

  // Recorre cada cara: al llegar a una esquina, gira siempre hacia el mismo lado.
  const used = new Set<string>()
  const faces: Block[] = []
  for (const [start, list] of neighbors) {
    for (const first of list) {
      if (used.has(`${start}>${first}`)) continue
      const corners: string[] = []
      const streetIds = new Set<string>()
      let [a, b] = [start, first]
      while (!used.has(`${a}>${b}`)) {
        used.add(`${a}>${b}`)
        corners.push(a)
        streetIds.add(streetOf.get(`${a}>${b}`)!)
        const around = neighbors.get(b)!
        const back = around.indexOf(a)
        const next = around[(back - 1 + around.length) % around.length]
        ;[a, b] = [b, next]
      }
      faces.push({ cornerIds: corners, streetIds: [...streetIds].sort(), area: signedArea(corners.map((c) => node.get(c)!)) })
    }
  }
  // La cara exterior (el contorno del óvalo) es la de mayor área: se descarta.
  const outer = faces.reduce((m, f) => (Math.abs(f.area) > Math.abs(m.area) ? f : m))
  return faces.filter((f) => f !== outer).map((f) => ({ ...f, area: Math.abs(f.area) }))
}

/** Manzana que contiene un punto de la imagen (la más chica, si hubiera varias). */
export function blockAt(point: Point, blocks: Block[], intersections: Intersection[]): Block | null {
  const node = new Map(intersections.map((n) => [n.id, n]))
  const containing = blocks.filter((b) => pointInPolygon(point, b.cornerIds.map((c) => node.get(c)!)))
  if (containing.length === 0) return null
  return containing.reduce((m, b) => (b.area < m.area ? b : m))
}

/**
 * Posición real de un lugar: el centro de su manzana (promedio de sus esquinas).
 * Si el lugar tiene una forma propia (por ejemplo, la Plazuela El Recreo), se usa el centro de esa forma.
 */
export function landmarkLatLon(
  landmark: Landmark,
  blocks: Block[],
  intersections: Intersection[],
  ownShape?: LatLon[],
): LatLon | null {
  if (ownShape && ownShape.length > 0) {
    const open = isClosed(ownShape) ? ownShape.slice(0, -1) : ownShape
    return averageLatLon(open)
  }
  const block = blockAt(landmark, blocks, intersections)
  if (!block) return null
  const node = new Map(intersections.map((n) => [n.id, n]))
  return averageLatLon(block.cornerIds.map((id) => node.get(id)!))
}

function isClosed(points: LatLon[]): boolean {
  const [a, b] = [points[0], points.at(-1)!]
  return points.length > 1 && a.lat === b.lat && a.lon === b.lon
}

function signedArea(points: Point[]): number {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const [p, q] = [points[i], points[(i + 1) % points.length]]
    sum += p.x * q.y - q.x * p.y
  }
  return sum / 2
}

/** ¿El punto está dentro del polígono? (cuenta cuántas veces una línea horizontal cruza el borde). */
export function pointInPolygon(p: Point, polygon: Point[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [a, b] = [polygon[i], polygon[j]]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}
