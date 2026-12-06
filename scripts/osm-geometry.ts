// Agrega coordenadas reales (lat, lon) a nuestros datos, desde OpenStreetMap.
//
// Uso: npm run osm:geometry
// Necesita referencia/osm/overpass.json (y opcionalmente plazuela.json; ver
// scripts/osm-query*.overpassql).
//
// Reescribe:
//   - src/data/intersections.ts: agrega lat/lon a cada esquina (conserva x, y).
//   - src/data/entries.ts: agrega outerLat/outerLon (un punto real de la avenida).
//   - src/data/geometry.ts: forma real de la Av. España y de la Plazuela El Recreo.
// Si una esquina no se encuentra en OSM, NO se inventa: se reporta y el script falla.
// Datos de OSM: © OpenStreetMap contributors (ODbL).

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { entries, intersections } from '../src/data/index.ts'
import type { EntryPoint, Intersection } from '../src/data/index.ts'
import {
  OSM_DIR, clustersByStreet, dist, imageToGeo, insidePolygon, osmNodes, pos, ringNodeIds,
  streetNodeSets, toXY, waysByEntry, waysByStreet, type XY,
} from './osm-lib.ts'

const DATA_DIR = new URL('../src/data/', import.meta.url)
const round6 = (n: number) => Math.round(n * 1e6) / 1e6
const avgLatLon = (ids: number[]) => ({
  lat: round6(ids.reduce((s, id) => s + osmNodes.get(id)!.lat, 0) / ids.length),
  lon: round6(ids.reduce((s, id) => s + osmNodes.get(id)!.lon, 0) / ids.length),
})

// ── 1. Esquinas ──────────────────────────────────────────────────
const missing: string[] = []
const partial: string[] = []
const located: (Intersection & { lat: number; lon: number })[] = []
/** Grupos de nodos de OSM compartidos por todas las calles indicadas. */
const sharedBy = (streetIds: string[]) => {
  const [first, ...others] = streetIds
  return (clustersByStreet.get(first) ?? [])
    .map((c) => c.shared.filter((id) => others.every((s) => streetNodeSets.get(s)?.has(id))))
    .filter((ids) => ids.length > 0)
}
for (const n of intersections) {
  // Nodos de OSM que pertenecen a TODAS las calles de la esquina.
  let candidates = sharedBy(n.streets)
  // Esquina triple (dos calles + Av. España) que en OSM no es un solo punto:
  // se usa el cruce real de las dos calles y se reporta. No se inventa nada.
  if (candidates.length === 0 && n.streets.length > 2 && n.streets.includes('av-espana')) {
    candidates = sharedBy(n.streets.filter((s) => s !== 'av-espana'))
    if (candidates.length) partial.push(n.id)
  }
  if (candidates.length === 0) {
    missing.push(n.id)
    continue
  }
  // Si hay varias (por ejemplo, Pizarro arriba y abajo), la más cercana a su posición en la imagen.
  const target = imageToGeo(n)
  const center = (ids: number[]) => {
    const pts = ids.map((id) => pos.get(id)!)
    return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length }
  }
  const best = candidates.reduce((a, b) => (dist(center(a), target) <= dist(center(b), target) ? a : b))
  const offset = dist(center(best), target)
  if (offset > 80) console.warn(`⚠️  ${n.id}: el cruce de OSM está a ${offset.toFixed(0)} m de lo esperado`)
  located.push({ ...n, ...avgLatLon(best) })
}
if (missing.length) {
  console.error(`❌ Esquinas sin cruce en OSM (no se inventan): ${missing.join(', ')}`)
  process.exit(1)
}
for (const id of partial) {
  console.warn(`⚠️  ${id}: en OSM no es un solo punto con la Av. España; se usó el cruce real de sus otras calles (diferencia para reportar)`)
}

// ── 2. Forma de la Av. España (calzada interior, simplificada) ───
function components(nodeIds: number[]): number[][] {
  const adj = new Map<number, Set<number>>()
  for (const w of waysByStreet.get('av-espana') ?? []) {
    for (let i = 0; i + 1 < w.nodes.length; i++) {
      const [a, b] = [w.nodes[i], w.nodes[i + 1]]
      adj.set(a, (adj.get(a) ?? new Set()).add(b))
      adj.set(b, (adj.get(b) ?? new Set()).add(a))
    }
  }
  const seen = new Set<number>()
  const result: number[][] = []
  for (const start of nodeIds) {
    if (seen.has(start)) continue
    // Recorre el anillo en orden, de vecino en vecino.
    const loop = [start]
    seen.add(start)
    let prev = -1
    let cur = start
    for (;;) {
      const next = [...(adj.get(cur) ?? [])].find((x) => x !== prev && !seen.has(x))
      if (next === undefined) break
      loop.push(next)
      seen.add(next)
      prev = cur
      cur = next
    }
    result.push(loop)
  }
  return result
}
function simplify(points: XY[], tolerance: number): XY[] {
  // Douglas-Peucker: quita puntos que casi no cambian la forma.
  if (points.length < 3) return points
  const [a, b] = [points[0], points.at(-1)!]
  let maxD = 0
  let idx = 0
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpDistance(points[i], a, b)
    if (d > maxD) [maxD, idx] = [d, i]
  }
  if (maxD <= tolerance) return [a, b]
  return [...simplify(points.slice(0, idx + 1), tolerance).slice(0, -1), ...simplify(points.slice(idx), tolerance)]
}
function perpDistance(p: XY, a: XY, b: XY): number {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  return Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / len
}
const loops = components(ringNodeIds).sort((a, b) => b.length - a.length).slice(0, 2)
const ringCenter = (() => {
  const pts = ringNodeIds.map((id) => pos.get(id)!)
  return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length }
})()
const meanRadius = (loop: number[]) => loop.reduce((s, id) => s + dist(pos.get(id)!, ringCenter), 0) / loop.length
const inner = loops.reduce((a, b) => (meanRadius(a) <= meanRadius(b) ? a : b))
const innerIds = [...inner, inner[0]]
// Un anillo cerrado (primer punto = último) se simplifica en dos mitades.
const indexed = innerIds.map((id, i) => ({ ...pos.get(id)!, i }))
const mid = Math.floor(indexed.length / 2)
const keep = [
  ...simplify(indexed.slice(0, mid + 1), 4).slice(0, -1),
  ...simplify(indexed.slice(mid), 4),
] as (XY & { i: number })[]
const ringShape = keep.map((p) => avgLatLon([innerIds[p.i]]))

// ── 3. Plazuela El Recreo ────────────────────────────────────────
let plazuela: { lat: number; lon: number }[] | null = null
const plazuelaFile = new URL('plazuela.json', OSM_DIR)
if (existsSync(plazuelaFile)) {
  const pz = JSON.parse(readFileSync(plazuelaFile, 'utf8'))
  const way = pz.elements.find((e: { type: string; tags?: Record<string, string> }) =>
    e.type === 'way' && e.tags?.name === 'Plazuela El Recreo')
  if (way) plazuela = way.geometry.map((g: { lat: number; lon: number }) => ({ lat: round6(g.lat), lon: round6(g.lon) }))
}

// ── 4. Entradas: un punto real ~150 m afuera del anillo ──────────
const byId = new Map(located.map((n) => [n.id, n]))
const entriesOut: (EntryPoint & { outerLat: number; outerLon: number })[] = []
for (const e of entries) {
  const start = toXY({ id: 0, ...byId.get(e.intersectionId)! })
  const ids = [...new Set((waysByEntry.get(e.id) ?? []).flatMap((w) => w.nodes))]
    .filter((id) => !insidePolygon(pos.get(id)!))
  if (!ids.length) {
    console.error(`❌ ${e.name}: no se encontró en OSM`)
    process.exit(1)
  }
  const best = ids.reduce((a, b) =>
    Math.abs(dist(pos.get(a)!, start) - 150) <= Math.abs(dist(pos.get(b)!, start) - 150) ? a : b)
  const p = avgLatLon([best])
  entriesOut.push({ ...e, outerLat: p.lat, outerLon: p.lon })
}

// ── Escritura de archivos ────────────────────────────────────────
const q = (s: string) => `'${s}'`
const list = (xs: string[]) => `[${xs.map(q).join(', ')}]`

writeFileSync(new URL('intersections.ts', DATA_DIR), [
  "import type { Intersection } from './types.ts'",
  '',
  '// Esquinas (nodos del grafo).',
  '// - x, y: píxeles aproximados de la imagen original (esquema). Las esquinas',
  '//   agregadas por decisiones con fuente OSM se ubicaron con el ajuste imagen ↔ OSM.',
  '// - lat, lon: coordenadas reales del cruce en OpenStreetMap (© OpenStreetMap',
  '//   contributors, ODbL). Las completa scripts/osm-geometry.ts (npm run osm:geometry).',
  "// Las que incluyen 'av-espana' están sobre el anillo.",
  "// Ids: '<horizontal>-<vertical>' o 'espana-<calle>-<lado de la imagen>'.",
  'export const intersections: Intersection[] = [',
  ...located.map((n) =>
    `  { id: ${q(n.id)}, streets: ${list(n.streets)}, x: ${n.x}, y: ${n.y}, lat: ${n.lat}, lon: ${n.lon} },`),
  ']',
  '',
].join('\n'))

writeFileSync(new URL('entries.ts', DATA_DIR), [
  "import type { EntryPoint } from './types.ts'",
  '',
  '// Avenidas (y un jirón) que salen del óvalo. Solo se guardan como puntos de',
  '// entrada: dónde nacen en el anillo y hacia dónde se alejan.',
  '// - outerX, outerY: punto hacia afuera en la imagen (esquema).',
  '// - outerLat, outerLon: punto real de la avenida ~150 m afuera del anillo (OSM).',
  '// La Av. Túpac Amaru se quitó: según OSM no toca la Av. España (decisión O8).',
  'export const entries: EntryPoint[] = [',
  ...entriesOut.map((e) =>
    `  { id: ${q(e.id)}, name: ${q(e.name)}, kind: ${q(e.kind)}, intersectionId: ${q(e.intersectionId)}, side: ${q(e.side)},` +
    `${e.continuationOf ? ` continuationOf: ${q(e.continuationOf)},` : ''} outerX: ${e.outerX}, outerY: ${e.outerY},` +
    ` outerLat: ${e.outerLat}, outerLon: ${e.outerLon}, source: ${q(e.source)} },`),
  ']',
  '',
].join('\n'))

const fmt = (pts: { lat: number; lon: number }[]) =>
  pts.map((p) => `  { lat: ${p.lat}, lon: ${p.lon} },`).join('\n')
writeFileSync(new URL('geometry.ts', DATA_DIR), `import type { LatLon } from './types.ts'

// Formas reales tomadas de OpenStreetMap (© OpenStreetMap contributors, ODbL).
// Archivo generado por scripts/osm-geometry.ts (npm run osm:geometry): no editar a mano.

/** Av. España: calzada interior del anillo, simplificada (${ringShape.length} puntos, primer punto = último). */
export const ringShape: LatLon[] = [
${fmt(ringShape)}
]

/** Plazuela El Recreo (contorno del área en OSM). */
export const plazuelaElRecreoShape: LatLon[] = [
${plazuela ? fmt(plazuela) : ''}
]
`)

console.log(`✅ ${located.length} esquinas con lat/lon · anillo: ${ringShape.length} puntos (de ${innerIds.length}) · plazuela: ${plazuela?.length ?? 0} puntos · ${entriesOut.length} entradas`)
