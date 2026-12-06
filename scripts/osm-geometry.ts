// Agrega coordenadas reales (lat, lon) a nuestros datos, desde OpenStreetMap.
//
// Uso: npm run osm:geometry
// Necesita referencia/osm/overpass.json (y opcionalmente plazuela.json; ver
// scripts/osm-query*.overpassql).
//
// Reescribe:
//   - src/data/intersections.ts: agrega lat/lon a cada esquina (conserva x, y).
//   - src/data/entries.ts: agrega outerLat/outerLon (un punto real de la avenida).
//   - src/data/geometry.ts: forma real de la Av. España y de la Plazuela El Recreo;
//     y (Fase 2) plazas, pasto, monumentos, caminos y calzadas dobles (necesita areas.json).
// Si una esquina no se encuentra en OSM, NO se inventa: se reporta y el script falla.
// Datos de OSM: © OpenStreetMap contributors (ODbL).

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { entries, intersections, landmarks, segments } from '../src/data/index.ts'
import { blockAt, findBlocks } from '../src/logic/blocks.ts'
import type { EntryPoint, Intersection } from '../src/data/index.ts'
import {
  OSM_DIR, clustersByStreet, dist, imageToGeo, insidePolygon, osmNodes, osmWays, pos, ringNodeIds,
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

// ── 3b. Fase 2: áreas, caminos y calzadas dobles ─────────────────
// Necesita referencia/osm/areas.json (scripts/osm-query-areas.overpassql).
type LL = { lat: number; lon: number }
type AreaOut = { id: string; name?: string; kind: string; osmId: string; points: LL[] }
type LineOut = { id: string; kind: string; streetId?: string; osmId: string; points: LL[] }
const areasOut: AreaOut[] = []
const footwaysOut: LineOut[] = []
const carriagewaysOut: LineOut[] = []

const pointInPoly = (p: XY, poly: XY[]) => {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i], poly[j]]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}
const llToXY = (p: LL) => toXY({ id: 0, ...p })
const share = (pts: XY[], poly: XY[]) => pts.filter((p) => pointInPoly(p, poly)).length / pts.length
const centroid = (pts: XY[]) => ({
  x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
  y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
})
const roundLL = (p: LL) => ({ lat: round6(p.lat), lon: round6(p.lon) })
const slug = (s: string) => normalizeName(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
function normalizeName(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

// Calzadas de la Av. España: las dos vueltas, ordenadas en el sentido del tránsito.
const outer = loops.find((l) => l !== inner)!
const ringWays = waysByStreet.get('av-espana') ?? []
/** ¿El tránsito va de a hacia b? (busca el par en el orden de alguna vía de un solo sentido). */
const flowsForward = (a: number, b: number) =>
  ringWays.some((w) => w.nodes.some((id, i) => id === a && w.nodes[i + 1] === b))
function trafficLoop(loop: number[]): number[] {
  const votes = loop.slice(0, -1).reduce((s, id, i) => s + (flowsForward(id, loop[i + 1]) ? 1 : -1), 0)
  return votes >= 0 ? loop : [...loop].reverse()
}
function simplifiedLoop(loop: number[], tolerance: number): LL[] {
  const ids = [...loop, loop[0]]
  const pts = ids.map((id, i) => ({ ...pos.get(id)!, i }))
  const half = Math.floor(pts.length / 2)
  const kept = [
    ...simplify(pts.slice(0, half + 1), tolerance).slice(0, -1),
    ...simplify(pts.slice(half), tolerance),
  ] as (XY & { i: number })[]
  return kept.map((p) => avgLatLon([ids[p.i]]))
}
const innerPoly = inner.map((id) => pos.get(id)!)
const outerPoly = outer.map((id) => pos.get(id)!)
for (const [name, loop] of [['interior', inner], ['exterior', outer]] as const) {
  carriagewaysOut.push({
    id: `av-espana-${name}`, kind: 'carriageway', streetId: 'av-espana',
    osmId: `ways/av-espana-${name}`, points: simplifiedLoop(trafficLoop(loop), 1.5),
  })
}
// Separación entre las dos calzadas (para el reporte).
const gaps = innerPoly.map((p) => Math.min(...outerPoly.map((q) => dist(p, q))))
console.log(`ℹ️  Av. España: separación entre calzadas ${Math.min(...gaps).toFixed(0)}–${Math.max(...gaps).toFixed(0)} m (mediana ${[...gaps].sort((a, b) => a - b)[gaps.length >> 1].toFixed(0)} m)`)

// Calzadas de Gamarra entre la Av. España y Zepita (O4): vías de Gamarra casi enteras en esa cuadra.
{
  const ends = ['espana-gamarra-derecha', 'gamarra-zepita'].map((id) => {
    const n = located.find((x) => x.id === id)!
    return toXY({ id: 0, lat: n.lat, lon: n.lon })
  })
  const corridor = (p: XY) => distToSeg(p, ends[0], ends[1]) < 25
  // Tramos en orden de tránsito (las de un solo sentido ya lo están; oneway=-1 se invierte).
  let pieces = (waysByStreet.get('gamarra') ?? [])
    .filter((w) => w.nodes.map((id) => pos.get(id)!).filter(corridor).length / w.nodes.length >= 0.8)
    .map((w) => ({ osm: [w.id], ids: w.tags.oneway === '-1' ? [...w.nodes].reverse() : [...w.nodes] }))
  // Une los tramos seguidos (uno termina donde empieza el otro): cada calzada queda en una sola línea.
  for (let merged = true; merged; ) {
    merged = false
    for (const a of pieces) {
      const b = pieces.find((p) => p !== a && p.ids[0] === a.ids.at(-1))
      if (!b) continue
      a.ids.push(...b.ids.slice(1))
      a.osm.push(...b.osm)
      pieces = pieces.filter((p) => p !== b)
      merged = true
      break
    }
  }
  pieces.forEach((p, i) => carriagewaysOut.push({
    id: `gamarra-${i + 1}`, kind: 'carriageway', streetId: 'gamarra',
    osmId: p.osm.map((id) => `way/${id}`).join(' + '),
    points: p.ids.map((id) => avgLatLon([id])),
  }))
}
function distToSeg(p: XY, a: XY, b: XY) {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

const areasFile = new URL('areas.json', OSM_DIR)
if (existsSync(areasFile)) {
  type El = { type: string; id: number; tags?: Record<string, string>; geometry?: LL[] }
  const els: El[] = JSON.parse(readFileSync(areasFile, 'utf8')).elements
  const ways = els.filter((e) => e.type === 'way' && e.geometry && e.geometry.length > 2)
  const xyOf = (e: El) => e.geometry!.map(llToXY)
  const closed = (pts: LL[]) => (pts[0].lat === pts.at(-1)!.lat && pts[0].lon === pts.at(-1)!.lon ? pts : [...pts, pts[0]])

  // 1) Plazas y parques públicos con nombre, dentro del óvalo.
  const containers: { area: AreaOut; poly: XY[] }[] = []
  for (const e of ways) {
    const t = e.tags ?? {}
    const kind = t.place === 'square' ? 'square' : t.leisure === 'park' ? 'park' : null
    if (!kind || !t.name || share(xyOf(e), innerPoly) < 0.8) continue
    const area = { id: slug(t.name), name: t.name, kind, osmId: `way/${e.id}`, points: closed(e.geometry!).map(roundLL) }
    areasOut.push(area)
    containers.push({ area, poly: xyOf(e) })
  }
  // 2) Pasto, piletas y monumentos dentro de esas plazas.
  for (const e of ways) {
    const t = e.tags ?? {}
    const kind = t.landuse === 'grass' ? 'grass' : t.amenity === 'fountain' ? 'fountain' : t.historic === 'monument' ? 'monument' : null
    if (!kind) continue
    const host = containers.find((c) => pointInPoly(centroid(xyOf(e)), c.poly))
    if (!host) continue
    const n = areasOut.filter((a) => a.id.startsWith(`${host.area.id}-${kind}`)).length + 1
    areasOut.push({ id: `${host.area.id}-${kind}-${n}`, name: t.name, kind, osmId: `way/${e.id}`, points: closed(e.geometry!).map(roundLL) })
  }
  // 3) Jardines de la berma central de la Av. España: entre la calzada interior y la exterior.
  for (const e of ways) {
    const t = e.tags ?? {}
    if (!(t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'grass') || t.name) continue
    const c = centroid(xyOf(e))
    if (pointInPoly(c, innerPoly) || !pointInPoly(c, outerPoly)) continue
    const n = areasOut.filter((a) => a.kind === 'median').length + 1
    areasOut.push({ id: `berma-av-espana-${n}`, kind: 'median', osmId: `way/${e.id}`, points: closed(e.geometry!).map(roundLL) })
  }
  // 4) Caminos peatonales dentro de las plazas (sin cruces peatonales ni veredas).
  for (const w of osmWays) {
    if (w.tags.highway !== 'footway' || w.tags.footway) continue
    const pts = w.nodes.map((id) => pos.get(id)!)
    const host = containers.find((c) => share(pts, c.poly) >= 0.8)
    if (!host) continue
    const n = footwaysOut.filter((f) => f.id.startsWith(host.area.id)).length + 1
    footwaysOut.push({ id: `${host.area.id}-camino-${n}`, kind: 'footway', osmId: `way/${w.id}`, points: w.nodes.map((id) => avgLatLon([id])) })
  }
}

// ── 3c. Fase 2 (Paso B): edificios de los lugares y contexto exterior ──
// Necesita referencia/osm/buildings.json (scripts/osm-query-buildings.overpassql).
type BuildingOut = { landmarkId: string; osmId: string; osmName: string; points: LL[] }
const buildingsOut: BuildingOut[] = []
const contextLinesOut: (LineOut & { rank: 'major' | 'minor' })[] = []
const contextAreasOut: (AreaOut & { note?: string })[] = []
const buildingsFile = new URL('buildings.json', OSM_DIR)

/** Nombre del lugar tal como aparece en OSM (sin tildes, en minúsculas). */
const LANDMARK_OSM_NAMES: Record<string, RegExp> = {
  'colegio-interamericano': /interamericano/, 'iglesia-santo-domingo': /^iglesia santo domingo/, serpost: /serpost/,
  'club-libertad': /club libertad/, 'hospital-belen': /^hospital belen/, bomberos: /bomberos/,
  boulevard: /^boulevard$|centro comercial boulevard/, 'fito-pan': /fito pan/, municipalidad: /^municipalidad/,
  'hotel-costa-del-sol': /costa del sol/, 'banco-de-la-nacion': /banco de la nacion/,
  'colegio-santa-rosa': /educativa santa rosa/, 'iglesia-san-agustin': /^iglesia san agustin/,
  'mercado-central': /mercado central/, 'catedral-de-trujillo': /^catedral de trujillo/, sunat: /^sunat$/,
  cineplanet: /cineplanet/, 'plaza-vea': /plaza ?vea/, 'el-virrey': /^el virrey$/, 'inversiones-lima': /inversiones lima/,
  zarzar: /zarzar/, 'portal-f': /portal f/, 'iglesia-san-francisco': /^iglesia san francisco/,
  'teatro-san-juan': /^teatro san juan/, 'colegio-seminario': /colegio seminario/, 'colegio-raimondi': /raimondi/,
  'iglesia-san-lorenzo': /iglesia de san lorenzo/, 'copy-ventas': /copy ventas/, 'metro-pizarro': /^metro$/,
  'teatro-municipal': /^teatro municipal/, walon: /^walon$/, 'museo-del-juguete': /museo del? juguete/,
  'chifa-chung-heng': /chung/, hidrandina: /hidrandina/, 'colegio-marcial-acharan': /acharan/,
  'coliseo-inca': /coliseo inca/, 'tiendas-boris': /tiendas boris/,
}

if (existsSync(buildingsFile)) {
  type Member = { role: string; geometry?: LL[] }
  type El = { type: string; id: number; lat?: number; lon?: number; tags?: Record<string, string>; geometry?: LL[]; members?: Member[] }
  const els: El[] = JSON.parse(readFileSync(buildingsFile, 'utf8')).elements
  const areaOf = (pts: XY[]) => {
    let s = 0
    for (let i = 0; i < pts.length; i++) { const [a, b] = [pts[i], pts[(i + 1) % pts.length]]; s += a.x * b.y - b.x * a.y }
    return Math.abs(s / 2)
  }
  /** Contorno exterior de un elemento (vía cerrada, o relación armando sus partes "outer"). */
  function outline(e: El): LL[] | null {
    if (e.type === 'way' && e.geometry && e.geometry.length > 3) return e.geometry
    if (e.type !== 'relation') return null
    const parts = (e.members ?? []).filter((m) => m.role === 'outer' && m.geometry?.length).map((m) => [...m.geometry!])
    if (!parts.length) return null
    const ring = parts.shift()!
    const same = (a: LL, b: LL) => a.lat === b.lat && a.lon === b.lon
    while (parts.length && !same(ring[0], ring.at(-1)!)) {
      const i = parts.findIndex((p) => same(p[0], ring.at(-1)!) || same(p.at(-1)!, ring.at(-1)!))
      if (i < 0) break
      const p = parts.splice(i, 1)[0]
      ring.push(...(same(p[0], ring.at(-1)!) ? p : p.reverse()).slice(1))
    }
    return ring.length > 3 ? ring : null
  }
  const closedLL = (pts: LL[]) => (pts[0].lat === pts.at(-1)!.lat && pts[0].lon === pts.at(-1)!.lon ? pts : [...pts, pts[0]])
  const polys = els.flatMap((e) => {
    const o = outline(e)
    return o ? [{ e, ll: o, xy: o.map(llToXY) }] : []
  })
  const buildingPolys = polys.filter((p) => p.e.tags?.building)

  // Manzana de cada lugar, en metros (con las esquinas reales).
  const faces = findBlocks(intersections, segments)
  const realCorner = new Map(located.map((n) => [n.id, toXY({ id: 0, lat: n.lat, lon: n.lon })]))
  const distToPoly = (p: XY, poly: XY[]) =>
    pointInPoly(p, poly) ? 0 : Math.min(...poly.map((a, i) => distToSeg(p, a, poly[(i + 1) % poly.length])))

  for (const l of landmarks) {
    const pattern = LANDMARK_OSM_NAMES[l.id]
    const face = pattern && blockAt(l, faces, intersections)
    if (!pattern || !face) continue
    const block = face.cornerIds.map((id) => realCorner.get(id)!)
    const inBlock = (pts: XY[]) => distToPoly(centroid(pts), block) <= 25
    const named = (e: El) => pattern.test(normalizeName(e.tags?.name ?? ''))
    // 1) Polígono con el nombre del lugar. 2) Si OSM solo tiene un punto con el nombre: el edificio que lo contiene.
    let found = polys
      .filter((p) => named(p.e) && inBlock(p.xy) && areaOf(p.xy) < 15000)
      .sort((a, b) => areaOf(b.xy) - areaOf(a.xy))[0]
    if (!found) {
      for (const node of els.filter((e) => e.type === 'node' && named(e))) {
        const at = llToXY({ lat: node.lat!, lon: node.lon! })
        if (distToPoly(at, block) > 25) continue
        const host = buildingPolys
          .filter((b) => pointInPoly(at, b.xy) && areaOf(b.xy) < 6000)
          .sort((a, b) => areaOf(a.xy) - areaOf(b.xy))[0]
        if (host) {
          found = { ...host, e: { ...host.e, tags: { ...host.e.tags, name: `${node.tags!.name} (punto dentro de este edificio)` } } }
          break
        }
      }
    }
    if (found) {
      buildingsOut.push({
        landmarkId: l.id, osmId: `${found.e.type}/${found.e.id}`, osmName: found.e.tags?.name ?? '',
        points: closedLL(found.ll).map(roundLL),
      })
    }
  }

  // Referencias grandes de afuera.
  const reference = (id: string, name: string, osmType: string, osmId: number, note?: string) => {
    const p = polys.find((x) => x.e.type === osmType && x.e.id === osmId)
    if (p) contextAreasOut.push({ id, name, kind: 'reference', osmId: `${osmType}/${osmId}`, points: closedLL(p.ll).map(roundLL), note })
    else console.warn(`⚠️  No se encontró ${name} (${osmType}/${osmId}) en OSM`)
  }
  reference('estadio-mansiche', 'Estadio Mansiche', 'way', 111220704, 'Forma del "Complejo Mansiche" en OSM (contiene el estadio).')
  reference('coliseo-gran-chimu', 'Coliseo Gran Chimú', 'way', 111220695)
  reference('universidad-nacional-de-trujillo', 'Universidad Nacional de Trujillo', 'way', 111289083,
    'En OSM el campus no tiene nombre; el nombre sale de la imagen de referencia.')
}

// Calles de afuera del óvalo (tenues): principales y secundarias.
{
  const MAJOR = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'])
  const MINOR = new Set(['residential', 'unclassified', 'living_street'])
  for (const w of osmWays) {
    const rank = MAJOR.has(w.tags.highway) ? 'major' : MINOR.has(w.tags.highway) ? 'minor' : null
    if (!rank || /espa[ñn]a/i.test(w.tags.name ?? '')) continue
    const pts = w.nodes.map((id) => pos.get(id)!)
    if (share(pts, outerPoly) > 0.5) continue // es de adentro
    const ids = simplify(w.nodes.map((id, i) => ({ ...pos.get(id)!, i })), 2) as (XY & { i: number })[]
    contextLinesOut.push({
      id: `afuera-${w.id}`, kind: 'context', rank, osmId: `way/${w.id}`,
      points: ids.map((p) => avgLatLon([w.nodes[p.i]])),
    })
  }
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
const flat = (pts: { lat: number; lon: number }[]) => pts.map((p) => `${p.lat}, ${p.lon}`).join(', ')
writeFileSync(new URL('geometry.ts', DATA_DIR), `import type { LandmarkBuilding, LatLon, MapArea, MapLine } from './types.ts'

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

// ── Fase 2: formas para dibujar el mapa ──────────────────────────
// Puntos en una sola línea para que el archivo sea corto: [lat, lon, lat, lon, ...].
const pts = (flat: number[]): LatLon[] =>
  flat.flatMap((v, i) => (i % 2 === 0 ? [{ lat: v, lon: flat[i + 1] }] : []))

/** Plazas, parques, pasto, piletas, monumentos y jardines de la berma (fuente OSM). */
export const mapAreas: MapArea[] = [
${areasOut.map((a) => `  { id: ${q(a.id)},${a.name ? ` name: ${q(a.name.replace(/'/g, "\\'"))},` : ''} kind: ${q(a.kind)}, osmId: ${q(a.osmId)}, source: 'osm', points: pts([${flat(a.points)}]) },`).join('\n')}
]

/** Caminos peatonales dentro de las plazas (fuente OSM). */
export const footways: MapLine[] = [
${footwaysOut.map((f) => `  { id: ${q(f.id)}, kind: 'footway', osmId: ${q(f.osmId)}, source: 'osm', points: pts([${flat(f.points)}]) },`).join('\n')}
]

/**
 * Calles con dos calzadas separadas (fuente OSM): la Av. España (interior y
 * exterior, simplificadas) y Gamarra entre la Av. España y Zepita.
 * Los puntos van en el sentido del tránsito.
 */
export const carriageways: MapLine[] = [
${carriagewaysOut.map((c) => `  { id: ${q(c.id)}, kind: 'carriageway', streetId: ${q(c.streetId!)}, osmId: ${q(c.osmId)}, source: 'osm', points: pts([${flat(c.points)}]) },`).join('\n')}
]

/** Edificio (o terreno) de cada lugar que OSM tiene dibujado (fuente OSM). */
export const landmarkBuildings: LandmarkBuilding[] = [
${buildingsOut.map((b) => `  { landmarkId: ${q(b.landmarkId)}, osmId: ${q(b.osmId)}, osmName: ${q(b.osmName.replace(/'/g, "\\'"))}, source: 'osm', points: pts([${flat(b.points)}]) },`).join('\n')}
]

/** Calles de afuera del óvalo, solo para orientarse (fuente OSM). */
export const contextLines: MapLine[] = [
${contextLinesOut.map((c) => `  { id: ${q(c.id)}, kind: 'context', rank: ${q(c.rank)}, osmId: ${q(c.osmId)}, source: 'osm', points: pts([${flat(c.points)}]) },`).join('\n')}
]

/** Referencias grandes de afuera del óvalo (forma de OSM). */
export const contextAreas: MapArea[] = [
${contextAreasOut.map((a) => `  { id: ${q(a.id)}, name: ${q(a.name!)}, kind: 'reference', osmId: ${q(a.osmId)}, source: 'osm',${a.note ? ` note: ${q(a.note)},` : ''} points: pts([${flat(a.points)}]) },`).join('\n')}
]
`)

console.log(`✅ ${located.length} esquinas con lat/lon · anillo: ${ringShape.length} puntos (de ${innerIds.length}) · plazuela: ${plazuela?.length ?? 0} puntos · ${entriesOut.length} entradas`)
console.log(`✅ Fase 2: ${areasOut.length} áreas (${[...new Set(areasOut.map((a) => a.kind))].map((k) => `${areasOut.filter((a) => a.kind === k).length} ${k}`).join(', ')}) · ${footwaysOut.length} caminos · ${carriagewaysOut.length} calzadas`)
for (const a of areasOut.filter((x) => x.kind === 'square' || x.kind === 'park')) console.log(`   · ${a.name} (${a.kind}, ${a.osmId})`)
console.log(`✅ Paso B: ${buildingsOut.length} edificios de lugares · ${contextLinesOut.length} calles de afuera · ${contextAreasOut.length} referencias`)
for (const b of buildingsOut) console.log(`   · ${b.landmarkId} ← "${b.osmName}" (${b.osmId})`)
const sinEdificio = landmarks.filter((l) => !buildingsOut.some((b) => b.landmarkId === l.id)).map((l) => l.id)
console.log(`   Sin edificio en OSM: ${sinEdificio.join(', ')}`)
