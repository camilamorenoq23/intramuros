// Funciones comunes para trabajar con los datos de OpenStreetMap (OSM) descargados
// en referencia/osm/overpass.json. Las usan osm-compare.ts y osm-geometry.ts.
// Datos de OSM: © OpenStreetMap contributors (ODbL).

import { readFileSync } from 'node:fs'
import { intersections, segments, streets } from '../src/data/index.ts'
import type { Intersection } from '../src/data/index.ts'
export const OSM_DIR = new URL('../referencia/osm/', import.meta.url)

// ── Lectura de OSM ───────────────────────────────────────────────
export interface OsmNode { id: number; lat: number; lon: number }
export interface OsmWay { id: number; nodes: number[]; tags: Record<string, string> }
export interface XY { x: number; y: number }

export const raw = JSON.parse(readFileSync(new URL('overpass.json', OSM_DIR), 'utf8'))
export const osmNodes = new Map<number, OsmNode>()
export const osmWays: OsmWay[] = []
for (const el of raw.elements) {
  if (el.type === 'node') osmNodes.set(el.id, el)
  else if (el.type === 'way') osmWays.push(el)
}

// Coordenadas locales en metros (x = este, y = norte), centradas en la Plaza de Armas.
export const LAT0 = -8.1115
export const LON0 = -79.029
export const toXY = (n: OsmNode): XY => ({
  x: (n.lon - LON0) * Math.cos((LAT0 * Math.PI) / 180) * 111320,
  y: (n.lat - LAT0) * 110540,
})
export const pos = new Map<number, XY>()
for (const n of osmNodes.values()) pos.set(n.id, toXY(n))
export const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)

// ── Emparejar nombres de OSM con nuestras calles ─────────────────
export const normalize = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

export const STREET_PATTERNS: Record<string, RegExp> = {
  'a-ugarte': /^(jiron|calle) alfonso ugarte$/,
  bolognesi: /^(jiron|calle) (coronel )?(francisco )?bolognesi$/,
  'd-de-almagro': /^(jiron|calle) diego de almagro$/,
  orbegoso: /^(jiron|calle) (mariscal (de )?)?orbegoso$/,
  gamarra: /^(jiron|calle) gamarra$/,
  junin: /^(jiron|calle) junin$/,
  colon: /^(jiron|calle) colon$/,
  estete: /^(jiron|calle) estete$/,
  grau: /^(jiron|calle) (miguel )?grau$/,
  ayacucho: /^(jiron|calle) ayacucho$/,
  bolivar: /^(jiron|calle) (simon )?bolivar$/,
  pizarro: /^(jiron|calle) (francisco )?pizarro$/,
  independencia: /^(jiron|calle) independencia$/,
  'san-martin': /^(jiron|calle) (jose de )?san martin$/,
  zepita: /^(jiron|calle) zepita$/,
  'av-espana': /^avenida espana$/,
}
export const ENTRY_PATTERNS: Record<string, RegExp> = {
  // Las portadas de src/data/entries.ts (y la Av. Moche, que pasó a ser un acceso).
  'av-larco': /larco/,
  'av-moche': /^avenida moche$/,
  'av-mansiche': /^avenida mansiche$/,
  'av-vera-enriquez': /vera enriquez$/,
  'av-miraflores': /^avenida miraflores$/,
  'av-el-ejercito': /^avenida (del|el) ejercito$/,
  'av-peru': /^avenida peru$/,
  'jr-union': /^jiron union$/,
  'jr-atahualpa': /^jiron atahualpa$/,
  'jr-francisco-de-zela': /^jiron francisco de zela$/,
  'av-pedro-muniz': /pedro muniz$/,
  'calle-tupac-yupanqui': /tupac yupanqui$/,
  'calle-huayna-capac': /huayna capac$/,
  'calle-salaverry': /^calle salaverry$/,
  'calle-agricultura': /^calle agricultura$/,
}
export const matchName = (name: string | undefined, patterns: Record<string, RegExp>) => {
  if (!name) return null
  const n = normalize(name)
  return Object.keys(patterns).find((id) => patterns[id].test(n)) ?? null
}

export const FOOT_ONLY = new Set(['footway', 'pedestrian', 'path', 'steps', 'cycleway', 'corridor'])
export const isVehicleWay = (w: OsmWay) => !FOOT_ONLY.has(w.tags.highway)

export const waysByStreet = new Map<string, OsmWay[]>()
export const waysByEntry = new Map<string, OsmWay[]>()
for (const w of osmWays) {
  const s = matchName(w.tags.name, STREET_PATTERNS)
  if (s) waysByStreet.set(s, [...(waysByStreet.get(s) ?? []), w])
  const e = matchName(w.tags.name, ENTRY_PATTERNS)
  if (e) waysByEntry.set(e, [...(waysByEntry.get(e) ?? []), w])
}

// ── Óvalo: polígono formado por los nodos de la Av. España en OSM ─
export const ringNodeIds = [...new Set((waysByStreet.get('av-espana') ?? []).flatMap((w) => w.nodes))]
export const ringPts = ringNodeIds.map((id) => pos.get(id)!)
export const ringCenter = {
  x: ringPts.reduce((s, p) => s + p.x, 0) / ringPts.length,
  y: ringPts.reduce((s, p) => s + p.y, 0) / ringPts.length,
}
// (El ángulo alrededor del centro solo se usa para ARMAR el polígono, no para comparar.)
export const polygon = [...ringPts].sort(
  (a, b) =>
    Math.atan2(a.y - ringCenter.y, a.x - ringCenter.x) -
    Math.atan2(b.y - ringCenter.y, b.x - ringCenter.x),
)
export function insidePolygon(p: XY): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}
export const nearRing = (p: XY, tolerance = 30) => ringPts.some((r) => dist(r, p) < tolerance)
export const insideOval = (p: XY) => insidePolygon(p) || nearRing(p)

// ── Cruces de cada calle en OSM ──────────────────────────────────
export const streetNodeSets = new Map<string, Set<number>>()
for (const [s, ws] of waysByStreet) {
  streetNodeSets.set(s, new Set(ws.flatMap((w) => w.nodes).filter((id) => insideOval(pos.get(id)!))))
}

/**
 * Cruce de una calle en OSM.
 * - others: nuestras calles que se cruzan ahí
 * - shared: nodos de OSM compartidos por las calles (el cruce propiamente dicho)
 * - nodes: shared + (en el anillo) los nodos de la otra calzada, para los recorridos
 * - at: posición media de los nodos compartidos, en metros
 */
export interface Cluster { others: Set<string>; shared: number[]; nodes: number[]; at: XY }
export const CLUSTER_RADIUS = 35 // metros: une los 2 cruces de una avenida con doble calzada

export function crossingsOf(streetId: string): Cluster[] {
  const own = streetNodeSets.get(streetId) ?? new Set<number>()
  const clusters: Cluster[] = []
  for (const nodeId of own) {
    const others = [...streetNodeSets.keys()].filter(
      (t) => t !== streetId && streetNodeSets.get(t)!.has(nodeId),
    )
    if (others.length === 0) continue
    const p = pos.get(nodeId)!
    const near = clusters.find((c) => dist(c.at, p) < CLUSTER_RADIUS)
    if (near) {
      others.forEach((o) => near.others.add(o))
      near.nodes.push(nodeId)
      near.shared.push(nodeId)
      const k = near.shared.length
      near.at = { x: (near.at.x * (k - 1) + p.x) / k, y: (near.at.y * (k - 1) + p.y) / k }
    } else {
      clusters.push({ others: new Set(others), shared: [nodeId], nodes: [nodeId], at: p })
    }
  }
  return clusters
}
export const clustersByStreet = new Map<string, Cluster[]>()
for (const s of streets) clustersByStreet.set(s.id, crossingsOf(s.id))

// La Av. España en OSM tiene DOS calzadas (una por sentido), y las calles de
// adentro solo tocan la calzada interior. Para que los recorridos vean ambas,
// cada cruce del anillo incluye los nodos de las dos calzadas que estén cerca.
export const RING_CARRIAGEWAY_GAP = 45 // metros
for (const c of clustersByStreet.get('av-espana') ?? []) {
  for (const id of ringNodeIds) {
    if (!c.nodes.includes(id) && dist(pos.get(id)!, c.at) < RING_CARRIAGEWAY_GAP) c.nodes.push(id)
  }
}

// ── Ayudas para nuestros datos ───────────────────────────────────
export const streetName = new Map(streets.map((s) => [s.id, s.name]))
export const ourNode = new Map(intersections.map((n) => [n.id, n]))
export const othersAt = (n: Intersection, streetId: string) => n.streets.filter((s) => s !== streetId)
export const label = (ids: Iterable<string>) =>
  [...ids].map((id) => streetName.get(id) ?? id).sort().join(' + ')
export const crossingText = (ids: Iterable<string>) => `su cruce con ${label(ids)}`

/** Esquinas de una calle en el orden de sus cuadras. */
export function ourSequence(streetId: string): Intersection[] {
  const own = segments.filter((s) => s.streetId === streetId)
  const ids: string[] = []
  for (const seg of own) {
    if (ids.at(-1) !== seg.from) ids.push(seg.from)
    ids.push(seg.to)
  }
  return ids.map((id) => ourNode.get(id)!)
}

// ── Transformación imagen → metros (ajuste afín con esquinas únicas) ──
export const pairs: { img: XY; geo: XY }[] = []
for (const n of intersections) {
  if (n.streets.length !== 2 || n.streets.includes('av-espana')) continue
  const [s, t] = n.streets
  const found = (clustersByStreet.get(s) ?? []).filter((c) => c.others.has(t))
  if (found.length === 1) pairs.push({ img: n, geo: found[0].at })
}
export function solve3(m: number[][], v: number[]): number[] {
  // Regla de Cramer para un sistema 3x3.
  const det = (a: number[][]) =>
    a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) -
    a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) +
    a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0])
  const d = det(m)
  return [0, 1, 2].map((col) => det(m.map((row, i) => row.map((x, j) => (j === col ? v[i] : x)))) / d)
}
export function fitAffine(): (p: XY) => XY {
  const ata = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
  const atx = [0, 0, 0]
  const aty = [0, 0, 0]
  for (const { img, geo } of pairs) {
    const r = [img.x, img.y, 1]
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) ata[i][j] += r[i] * r[j]
      atx[i] += r[i] * geo.x
      aty[i] += r[i] * geo.y
    }
  }
  const cx = solve3(ata, atx)
  const cy = solve3(ata, aty)
  return (p) => ({ x: cx[0] * p.x + cx[1] * p.y + cx[2], y: cy[0] * p.x + cy[1] * p.y + cy[2] })
}
export const imageToGeo = fitAffine()
export const residuals = pairs.map(({ img, geo }) => dist(imageToGeo(img), geo))
export const meanResidual = residuals.reduce((a, b) => a + b, 0) / Math.max(1, residuals.length)

/** Cruce de OSM que corresponde a una de nuestras esquinas, sobre una calle. */
export function osmClusterFor(n: Intersection, streetId: string): Cluster | null {
  const wanted = othersAt(n, streetId)
  const candidates = (clustersByStreet.get(streetId) ?? []).filter((c) =>
    wanted.every((w) => c.others.has(w)),
  )
  if (candidates.length === 0) return null
  const g = imageToGeo(n)
  return candidates.reduce((best, c) => (dist(c.at, g) < dist(best.at, g) ? c : best))
}

// ── Recorridos dentro de una calle de OSM ────────────────────────
export function reachable(
  streetId: string,
  from: Cluster,
  to: Cluster,
  mode: 'vehicle' | 'foot',
): boolean {
  const corridor = streetId === 'av-espana' ? 70 : 45
  const inCorridor = (p: XY) => distToSegment(p, from.at, to.at) <= corridor
  const graph = new Map<number, number[]>()
  const add = (a: number, b: number) => graph.set(a, [...(graph.get(a) ?? []), b])
  for (const w of waysByStreet.get(streetId) ?? []) {
    if (mode === 'vehicle' && !isVehicleWay(w)) continue
    // oneway=yes: solo en el orden de los nodos; oneway=-1: solo al revés; si no: ambos.
    const ow = w.tags.oneway
    const onlyForward = ow === 'yes' || ow === '1' || ow === 'true' || w.tags.junction === 'roundabout'
    const onlyBackward = ow === '-1'
    const forward = mode === 'foot' || !onlyBackward
    const backward = mode === 'foot' || !onlyForward
    for (let i = 0; i + 1 < w.nodes.length; i++) {
      const a = w.nodes[i]
      const b = w.nodes[i + 1]
      if (!inCorridor(pos.get(a)!) || !inCorridor(pos.get(b)!)) continue
      if (forward) add(a, b)
      if (backward) add(b, a)
    }
  }
  const targets = new Set(to.nodes)
  const seen = new Set(from.nodes)
  const queue = [...from.nodes]
  while (queue.length) {
    const cur = queue.shift()!
    if (targets.has(cur)) return true
    for (const nx of graph.get(cur) ?? []) {
      if (!seen.has(nx)) {
        seen.add(nx)
        queue.push(nx)
      }
    }
  }
  return false
}
export function distToSegment(p: XY, a: XY, b: XY): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}
export const highwayTypesBetween = (streetId: string, a: Cluster, b: Cluster) => {
  const types = new Set<string>()
  for (const w of waysByStreet.get(streetId) ?? []) {
    if (w.nodes.some((id) => distToSegment(pos.get(id)!, a.at, b.at) < 20)) types.add(w.tags.highway)
  }
  return [...types].sort()
}
