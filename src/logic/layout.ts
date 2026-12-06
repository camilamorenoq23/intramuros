import type { EntryPoint, Intersection, Landmark, LatLon, Segment } from '../data/types.ts'
import { findBlocks, landmarkLatLon } from './blocks.ts'
import { averageLatLon, createLocalProjection } from './projection.ts'

// "Layout": dónde se dibuja cada cosa. Hay dos:
// - esquema: coordenadas de la imagen (orientación de la imagen, norte abajo-derecha)
// - real: coordenadas reales de OSM proyectadas a metros, con el norte arriba

export interface XY {
  x: number
  y: number
}

export interface MapLayout {
  mode: 'schema' | 'real'
  node: Map<string, XY>
  landmark: Map<string, XY>
  entryOuter: Map<string, XY>
  /** Forma real del anillo (solo en la vista real). */
  ringPath?: XY[]
  /** Áreas para pintar (por ejemplo, la Plazuela El Recreo). */
  areas: { id: string; points: XY[] }[]
  /** Hacia dónde apunta el norte, en grados horarios desde "arriba". */
  northAngleDeg: number
}

export interface MapInput {
  intersections: Intersection[]
  segments: Segment[]
  landmarks: Landmark[]
  entries: EntryPoint[]
}

export function buildSchemaLayout(data: MapInput, northAngleDeg: number): MapLayout {
  return {
    mode: 'schema',
    node: new Map(data.intersections.map((n) => [n.id, { x: n.x, y: n.y }])),
    landmark: new Map(data.landmarks.map((l) => [l.id, { x: l.x, y: l.y }])),
    entryOuter: new Map(data.entries.map((e) => [e.id, { x: e.outerX, y: e.outerY }])),
    areas: [],
    northAngleDeg,
  }
}

/** Lugares que tienen una forma propia en OSM (se ubican en el centro de esa forma). */
/** Separación vertical (en unidades del dibujo) entre lugares de una misma manzana. */
const LANDMARK_SPACING = 62

export type LandmarkShapes = Record<string, LatLon[]>

export function buildRealLayout(
  data: MapInput,
  ringShape: LatLon[],
  landmarkShapes: LandmarkShapes,
): MapLayout {
  const projection = createLocalProjection(averageLatLon(data.intersections))
  // Misma escala aproximada que el esquema, para que líneas y textos se vean parecidos.
  const schemaSize = diagonal(data.intersections.map((n) => ({ x: n.x, y: n.y })))
  const realSize = diagonal(data.intersections.map((n) => projection.toMeters(n)))
  const scale = schemaSize / realSize
  // En pantalla, y crece hacia abajo: se invierte el norte para que quede arriba.
  const toScreen = (p: LatLon): XY => {
    const m = projection.toMeters(p)
    return { x: m.x * scale, y: -m.y * scale }
  }

  const blocks = findBlocks(data.intersections, data.segments)
  const landmark = new Map<string, XY>()
  // Lugares que caen en el mismo punto (misma manzana) se agrupan para separarlos al dibujar.
  const groups = new Map<string, { id: string; at: XY; schemaY: number }[]>()
  for (const l of data.landmarks) {
    const real = landmarkLatLon(l, blocks, data.intersections, landmarkShapes[l.id])
    if (!real) continue
    const at = toScreen(real)
    const key = `${at.x.toFixed(1)},${at.y.toFixed(1)}`
    groups.set(key, [...(groups.get(key) ?? []), { id: l.id, at, schemaY: l.y }])
  }
  // Solo para el dibujo: si varios lugares comparten manzana, se ponen en columna
  // alrededor del centro (el dato sigue siendo el centro de la manzana).
  for (const group of groups.values()) {
    group.sort((a, b) => a.schemaY - b.schemaY)
    group.forEach((g, i) => {
      landmark.set(g.id, { x: g.at.x, y: g.at.y + (i - (group.length - 1) / 2) * LANDMARK_SPACING })
    })
  }

  return {
    mode: 'real',
    node: new Map(data.intersections.map((n) => [n.id, toScreen(n)])),
    landmark,
    entryOuter: new Map(data.entries.map((e) => [e.id, toScreen({ lat: e.outerLat, lon: e.outerLon })])),
    ringPath: ringShape.map(toScreen),
    areas: Object.entries(landmarkShapes).map(([id, pts]) => ({ id, points: pts.map(toScreen) })),
    northAngleDeg: 0,
  }
}

function diagonal(points: XY[]): number {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
}
