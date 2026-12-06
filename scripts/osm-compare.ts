// Compara nuestros datos del mapa con OpenStreetMap (OSM).
//
// Uso:
//   1. Descargar las vías (Overpass API) a referencia/osm/overpass.json:
//        curl --data-urlencode "data@scripts/osm-query.overpassql" \
//             -o referencia/osm/overpass.json https://overpass-api.de/api/interpreter
//   2. npm run osm:compare
//
// Escribe referencia/osm/REPORTE.md y referencia/osm/diferencias.json (privados).
// NO modifica nuestros datos: solo informa.
// Datos de OSM: © OpenStreetMap contributors (ODbL).

import { readFileSync, writeFileSync } from 'node:fs'
import { entries, intersections, segments, streets } from '../src/data/index.ts'
import type { Intersection, Segment } from '../src/data/index.ts'

const OSM_DIR = new URL('../referencia/osm/', import.meta.url)

// ── Lectura de OSM ───────────────────────────────────────────────
interface OsmNode { id: number; lat: number; lon: number }
interface OsmWay { id: number; nodes: number[]; tags: Record<string, string> }
interface XY { x: number; y: number }

const raw = JSON.parse(readFileSync(new URL('overpass.json', OSM_DIR), 'utf8'))
const osmNodes = new Map<number, OsmNode>()
const osmWays: OsmWay[] = []
for (const el of raw.elements) {
  if (el.type === 'node') osmNodes.set(el.id, el)
  else if (el.type === 'way') osmWays.push(el)
}

// Coordenadas locales en metros (x = este, y = norte), centradas en la Plaza de Armas.
const LAT0 = -8.1115
const LON0 = -79.029
const toXY = (n: OsmNode): XY => ({
  x: (n.lon - LON0) * Math.cos((LAT0 * Math.PI) / 180) * 111320,
  y: (n.lat - LAT0) * 110540,
})
const pos = new Map<number, XY>()
for (const n of osmNodes.values()) pos.set(n.id, toXY(n))
const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)

// ── Emparejar nombres de OSM con nuestras calles ─────────────────
const normalize = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

const STREET_PATTERNS: Record<string, RegExp> = {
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
const ENTRY_PATTERNS: Record<string, RegExp> = {
  'av-larco': /larco/,
  'av-moche': /^avenida moche$/,
  'av-mansiche': /^avenida mansiche$/,
  'av-vera-enriquez': /vera enriquez$/,
  'av-miraflores': /^avenida miraflores$/,
  'av-el-ejercito': /^avenida (del|el) ejercito$/,
  'av-peru': /^avenida peru$/,
  'av-tupac-amaru': /^avenida tupac amaru$/,
  'jr-union': /^jiron union$/,
}
const matchName = (name: string | undefined, patterns: Record<string, RegExp>) => {
  if (!name) return null
  const n = normalize(name)
  return Object.keys(patterns).find((id) => patterns[id].test(n)) ?? null
}

const FOOT_ONLY = new Set(['footway', 'pedestrian', 'path', 'steps', 'cycleway', 'corridor'])
const isVehicleWay = (w: OsmWay) => !FOOT_ONLY.has(w.tags.highway)

const waysByStreet = new Map<string, OsmWay[]>()
const waysByEntry = new Map<string, OsmWay[]>()
for (const w of osmWays) {
  const s = matchName(w.tags.name, STREET_PATTERNS)
  if (s) waysByStreet.set(s, [...(waysByStreet.get(s) ?? []), w])
  const e = matchName(w.tags.name, ENTRY_PATTERNS)
  if (e) waysByEntry.set(e, [...(waysByEntry.get(e) ?? []), w])
}

// ── Óvalo: polígono formado por los nodos de la Av. España en OSM ─
const ringNodeIds = [...new Set((waysByStreet.get('av-espana') ?? []).flatMap((w) => w.nodes))]
const ringPts = ringNodeIds.map((id) => pos.get(id)!)
const ringCenter = {
  x: ringPts.reduce((s, p) => s + p.x, 0) / ringPts.length,
  y: ringPts.reduce((s, p) => s + p.y, 0) / ringPts.length,
}
// (El ángulo alrededor del centro solo se usa para ARMAR el polígono, no para comparar.)
const polygon = [...ringPts].sort(
  (a, b) =>
    Math.atan2(a.y - ringCenter.y, a.x - ringCenter.x) -
    Math.atan2(b.y - ringCenter.y, b.x - ringCenter.x),
)
function insidePolygon(p: XY): boolean {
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
const nearRing = (p: XY, tolerance = 30) => ringPts.some((r) => dist(r, p) < tolerance)
const insideOval = (p: XY) => insidePolygon(p) || nearRing(p)

// ── Cruces de cada calle en OSM ──────────────────────────────────
const streetNodeSets = new Map<string, Set<number>>()
for (const [s, ws] of waysByStreet) {
  streetNodeSets.set(s, new Set(ws.flatMap((w) => w.nodes).filter((id) => insideOval(pos.get(id)!))))
}

interface Cluster { others: Set<string>; nodes: number[]; at: XY }
const CLUSTER_RADIUS = 35 // metros: une los 2 cruces de una avenida con doble calzada

function crossingsOf(streetId: string): Cluster[] {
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
      const k = near.nodes.length
      near.at = { x: (near.at.x * (k - 1) + p.x) / k, y: (near.at.y * (k - 1) + p.y) / k }
    } else {
      clusters.push({ others: new Set(others), nodes: [nodeId], at: p })
    }
  }
  return clusters
}
const clustersByStreet = new Map<string, Cluster[]>()
for (const s of streets) clustersByStreet.set(s.id, crossingsOf(s.id))

// La Av. España en OSM tiene DOS calzadas (una por sentido), y las calles de
// adentro solo tocan la calzada interior. Para que los recorridos vean ambas,
// cada cruce del anillo incluye los nodos de las dos calzadas que estén cerca.
const RING_CARRIAGEWAY_GAP = 45 // metros
for (const c of clustersByStreet.get('av-espana') ?? []) {
  for (const id of ringNodeIds) {
    if (!c.nodes.includes(id) && dist(pos.get(id)!, c.at) < RING_CARRIAGEWAY_GAP) c.nodes.push(id)
  }
}

// ── Ayudas para nuestros datos ───────────────────────────────────
const streetName = new Map(streets.map((s) => [s.id, s.name]))
const ourNode = new Map(intersections.map((n) => [n.id, n]))
const othersAt = (n: Intersection, streetId: string) => n.streets.filter((s) => s !== streetId)
const label = (ids: Iterable<string>) =>
  [...ids].map((id) => streetName.get(id) ?? id).sort().join(' + ')
const crossingText = (ids: Iterable<string>) => `su cruce con ${label(ids)}`

/** Esquinas de una calle en el orden de sus cuadras. */
function ourSequence(streetId: string): Intersection[] {
  const own = segments.filter((s) => s.streetId === streetId)
  const ids: string[] = []
  for (const seg of own) {
    if (ids.at(-1) !== seg.from) ids.push(seg.from)
    ids.push(seg.to)
  }
  return ids.map((id) => ourNode.get(id)!)
}

// ── Transformación imagen → metros (ajuste afín con esquinas únicas) ──
const pairs: { img: XY; geo: XY }[] = []
for (const n of intersections) {
  if (n.streets.length !== 2 || n.streets.includes('av-espana')) continue
  const [s, t] = n.streets
  const found = (clustersByStreet.get(s) ?? []).filter((c) => c.others.has(t))
  if (found.length === 1) pairs.push({ img: n, geo: found[0].at })
}
function solve3(m: number[][], v: number[]): number[] {
  // Regla de Cramer para un sistema 3x3.
  const det = (a: number[][]) =>
    a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) -
    a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) +
    a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0])
  const d = det(m)
  return [0, 1, 2].map((col) => det(m.map((row, i) => row.map((x, j) => (j === col ? v[i] : x)))) / d)
}
function fitAffine(): (p: XY) => XY {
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
const imageToGeo = fitAffine()
const residuals = pairs.map(({ img, geo }) => dist(imageToGeo(img), geo))
const meanResidual = residuals.reduce((a, b) => a + b, 0) / Math.max(1, residuals.length)

/** Cruce de OSM que corresponde a una de nuestras esquinas, sobre una calle. */
function osmClusterFor(n: Intersection, streetId: string): Cluster | null {
  const wanted = othersAt(n, streetId)
  const candidates = (clustersByStreet.get(streetId) ?? []).filter((c) =>
    wanted.every((w) => c.others.has(w)),
  )
  if (candidates.length === 0) return null
  const g = imageToGeo(n)
  return candidates.reduce((best, c) => (dist(c.at, g) < dist(best.at, g) ? c : best))
}

// ── Recorridos dentro de una calle de OSM ────────────────────────
function reachable(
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
function distToSegment(p: XY, a: XY, b: XY): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}
const highwayTypesBetween = (streetId: string, a: Cluster, b: Cluster) => {
  const types = new Set<string>()
  for (const w of waysByStreet.get(streetId) ?? []) {
    if (w.nodes.some((id) => distToSegment(pos.get(id)!, a.at, b.at) < 20)) types.add(w.tags.highway)
  }
  return [...types].sort()
}

// ── Comparación ──────────────────────────────────────────────────
interface Difference {
  title: string
  detail: string
  streetIds?: string[]
  segmentIds?: string[]
  intersectionIds?: string[]
}
const differences: Difference[] = []
const report: string[] = []
const coincidences: string[] = []

report.push('# Verificación con OpenStreetMap', '')
report.push('Datos: © OpenStreetMap contributors (ODbL). Descarga: Overpass API.', '')
report.push(`- Fecha de los datos OSM: ${raw.osm3s?.timestamp_osm_base ?? '¿?'}`)
report.push(`- Vías descargadas: ${osmWays.length}; nodos de la Av. España en OSM: ${ringNodeIds.length}`)
report.push(
  `- Ajuste imagen → OSM: ${pairs.length} esquinas de referencia, error medio ${meanResidual.toFixed(0)} m ` +
    '(solo se usa para distinguir esquinas con el mismo nombre, como Pizarro arriba y abajo).',
)
report.push('')

// 1) Nombres
report.push('## 1. Nombres', '')
const missingNames = streets.filter((s) => !(waysByStreet.get(s.id)?.length))
for (const s of streets) {
  const names = [...new Set((waysByStreet.get(s.id) ?? []).map((w) => w.tags.name))]
  report.push(`- **${s.name}** → ${names.length ? names.join(' / ') : '❌ no encontrada en OSM'}`)
}
for (const s of missingNames) {
  differences.push({
    title: `${s.name}: no aparece en OSM`,
    detail: `No se encontró en OSM una vía con el nombre de ${s.name}.`,
    streetIds: [s.id],
  })
}
const extraNames = new Map<string, Set<string>>()
for (const w of osmWays) {
  const name = w.tags.name
  if (!name || matchName(name, STREET_PATTERNS) || matchName(name, ENTRY_PATTERNS)) continue
  const pts = w.nodes.map((id) => pos.get(id)!)
  const inner = pts.filter((p) => insidePolygon(p) && !nearRing(p, 15)).length
  if (inner >= Math.max(1, pts.length / 2)) {
    extraNames.set(name, (extraNames.get(name) ?? new Set()).add(w.tags.highway))
  }
}
report.push('', '**Vías con nombre dentro del óvalo en OSM que no están en nuestros datos:**', '')
if (extraNames.size === 0) report.push('- (ninguna)')
const extraList = [...extraNames].sort().map(([name, types]) => `${name} (${[...types].join(', ')})`)
extraList.forEach((x) => report.push(`- ${x}`))
if (extraList.length) {
  differences.push({
    title: 'Vías dentro del óvalo que solo están en OSM',
    detail: `OSM tiene estas vías con nombre dentro del óvalo, que no están en la imagen ni en nuestros datos: ${extraList.join('; ')}.`,
  })
}
report.push('')

// 2) Orden de los cruces
report.push('## 2. Orden de los cruces', '')
report.push('Para cada calle: la lista de sus cruces en orden, en nuestros datos y en OSM.', '')
for (const s of streets.filter((x) => x.axis !== 'ring')) {
  const ours = ourSequence(s.id).map((n) => label(othersAt(n, s.id)))
  const clusters = clustersByStreet.get(s.id) ?? []
  // Orden a lo largo de la calle: proyección sobre su dirección principal.
  const pts = [...(streetNodeSets.get(s.id) ?? [])].map((id) => pos.get(id)!)
  const axis = principalAxis(pts)
  const osm = [...clusters]
    .sort((a, b) => project(a.at, axis) - project(b.at, axis))
    .map((c) => label(c.others))
  const same = equalSeq(ours, osm) || equalSeq(ours, [...osm].reverse())
  report.push(`### ${s.name} ${same ? '✅' : '⚠️'}`)
  report.push(`- Nuestros datos: ${ours.join(' → ')}`)
  report.push(`- OSM: ${(equalSeq(ours, [...osm].reverse()) ? [...osm].reverse() : osm).join(' → ') || '(sin cruces)'}`)
  report.push('')
  if (same) {
    coincidences.push(`Orden de cruces de ${s.name}: igual`)
  } else {
    // Cuántas veces cruza cada calle, en nuestros datos y en OSM.
    const count = (seq: Intersection[] | Cluster[], getOthers: (x: never) => Iterable<string>) => {
      const m = new Map<string, number>()
      for (const x of seq) for (const o of getOthers(x as never)) m.set(o, (m.get(o) ?? 0) + 1)
      return m
    }
    const oursCount = count(ourSequence(s.id), (n: Intersection) => othersAt(n, s.id))
    const osmCount = count(clusters, (c: Cluster) => c.others)
    const parts: string[] = []
    for (const id of new Set([...oursCount.keys(), ...osmCount.keys()])) {
      const a = oursCount.get(id) ?? 0
      const b = osmCount.get(id) ?? 0
      if (b > a) parts.push(`en OSM ${s.name} llega ${b - a} vez/veces más a ${streetName.get(id)}`)
      if (a > b) parts.push(`en OSM ${s.name} no llega a ${streetName.get(id)} ${a - b === 1 && a > 1 ? 'en uno de sus extremos' : ''}`.trim())
    }
    if (!parts.length) parts.push('se cruzan las mismas calles, pero agrupadas u ordenadas distinto')
    differences.push({
      title: `${s.name}: orden de cruces distinto`,
      detail: `Nuestros datos: ${ours.join(' → ')}. OSM: ${osm.join(' → ')}. Diferencia: ${parts.join('; ')}.`,
      streetIds: [s.id],
    })
  }
}
// Av. España: ¿con qué calles se cruza?
{
  const oursRing = new Set(
    intersections.filter((n) => n.streets.includes('av-espana')).flatMap((n) => othersAt(n, 'av-espana')),
  )
  const osmRing = new Set((clustersByStreet.get('av-espana') ?? []).flatMap((c) => [...c.others]))
  const missing = [...oursRing].filter((x) => !osmRing.has(x))
  const extra = [...osmRing].filter((x) => !oursRing.has(x))
  report.push(`### Av. España ${missing.length || extra.length ? '⚠️' : '✅'}`)
  report.push(`- Calles que llegan a la Av. España (nuestros datos): ${label(oursRing)}`)
  report.push(`- Calles que llegan a la Av. España (OSM): ${label(osmRing)}`)
  report.push('')
  if (!missing.length && !extra.length) coincidences.push('Calles que llegan a la Av. España: iguales')
  if (missing.length) {
    differences.push({
      title: 'Av. España: calles que no llegan al anillo en OSM',
      detail: `En nuestros datos llegan a la Av. España, pero en OSM no: ${label(missing)}.`,
      streetIds: ['av-espana', ...missing],
    })
  }
  if (extra.length) {
    differences.push({
      title: 'Av. España: calles que llegan al anillo solo en OSM',
      detail: `En OSM llegan a la Av. España, pero en nuestros datos no: ${label(extra)}.`,
      streetIds: ['av-espana', ...extra],
    })
  }
}

// 3) Sentidos y tramos peatonales, cuadra por cuadra
report.push('## 3. Sentidos y tramos peatonales (cuadra por cuadra)', '')
const missingCorners = new Set<string>()
const mismatchesByStreet = new Map<string, { seg: Segment; text: string }[]>()
for (const s of streets) {
  report.push(`### ${s.name}`)
  for (const seg of segments.filter((x) => x.streetId === s.id)) {
    const nA = ourNode.get(seg.from)!
    const nB = ourNode.get(seg.to)!
    const a = osmClusterFor(nA, s.id)
    const b = osmClusterFor(nB, s.id)
    const fromTxt = crossingText(othersAt(nA, s.id))
    const toTxt = crossingText(othersAt(nB, s.id))
    if (!a || !b) {
      if (!a) missingCorners.add(nA.id)
      if (!b) missingCorners.add(nB.id)
      report.push(`- ${seg.id}: ❓ no se pudo ubicar en OSM (${!a ? fromTxt : toTxt})`)
      continue
    }
    const fwd = reachable(s.id, a, b, 'vehicle')
    const back = reachable(s.id, b, a, 'vehicle')
    const foot = reachable(s.id, a, b, 'foot')
    const osmFlow = fwd && back ? 'twoway' : fwd ? 'oneway' : back ? 'oneway-reversed' : foot ? 'pedestrian' : 'none'
    const types = highwayTypesBetween(s.id, a, b).join(', ')
    const describe = (flow: string) =>
      ({
        twoway: `es de doble sentido entre ${fromTxt} y ${toTxt}`,
        oneway: `va desde ${fromTxt} hacia ${toTxt}`,
        'oneway-reversed': `va desde ${toTxt} hacia ${fromTxt}`,
        pedestrian: `es peatonal entre ${fromTxt} y ${toTxt}`,
        none: `no tiene un tramo continuo entre ${fromTxt} y ${toTxt}`,
      })[flow]!
    const ours = seg.flow
    const ok = ours === osmFlow
    const line = `En OSM, ${s.name} ${describe(osmFlow)}; en nuestros datos, ${ok ? 'también' : describe(ours)}.`
    report.push(`- ${seg.id}: ${ok ? '✅' : '⚠️'} ${line} (OSM highway: ${types || '¿?'})`)
    if (ok) coincidences.push(`${seg.id}: ${line}`)
    else mismatchesByStreet.set(s.id, [...(mismatchesByStreet.get(s.id) ?? []), { seg, text: line }])
  }
  report.push('')
}
for (const [streetId, items] of mismatchesByStreet) {
  differences.push({
    title: `${streetName.get(streetId)}: sentido distinto en ${items.length} cuadra(s)`,
    detail: items.map((i) => i.text).join(' '),
    streetIds: items.length === segments.filter((x) => x.streetId === streetId).length ? [streetId] : undefined,
    segmentIds: items.length === segments.filter((x) => x.streetId === streetId).length ? undefined : items.map((i) => i.seg.id),
  })
}
for (const id of missingCorners) {
  const n = ourNode.get(id)!
  differences.push({
    title: `Esquina ${label(n.streets)}: no existe como una sola esquina en OSM`,
    detail: `En nuestros datos ${label(n.streets)} se encuentran en un mismo punto (${id}); en OSM no comparten un punto de cruce.`,
    intersectionIds: [id],
  })
}

// 4) Entradas
report.push('## 4. Entradas', '')
for (const e of entries) {
  const ws = waysByEntry.get(e.id) ?? []
  if (!ws.length) {
    report.push(`- ${e.name}: ❌ no encontrada en OSM`)
    differences.push({ title: `${e.name}: no aparece en OSM`, detail: `No se encontró ${e.name} en OSM.`, intersectionIds: [e.intersectionId] })
    continue
  }
  // Punto de la entrada más cercano a la Av. España
  let best: { p: XY; d: number } | null = null
  for (const id of ws.flatMap((w) => w.nodes)) {
    const p = pos.get(id)!
    const d = Math.min(...ringPts.map((r) => dist(r, p)))
    if (!best || d < best.d) best = { p, d }
  }
  const ENTRY_TOLERANCE = 60 // metros entre el final de la avenida y la Av. España
  const ringNodes = intersections.filter((n) => n.streets.includes('av-espana'))
  const nearest = ringNodes.reduce((m, n) => (dist(imageToGeo(n), best!.p) < dist(imageToGeo(m), best!.p) ? n : m))
  const reaches = best!.d < ENTRY_TOLERANCE
  const ok = reaches && nearest.id === e.intersectionId
  let line: string
  if (reaches) {
    line = `${e.name}: en OSM nace junto a la esquina ${nearest.id}; en nuestros datos, ${e.intersectionId}.`
  } else {
    const entryNodes = new Set(ws.flatMap((w) => w.nodes))
    const connected = [...new Set(osmWays
      .filter((w) => !ws.includes(w) && w.tags.name && w.nodes.some((id) => entryNodes.has(id)))
      .map((w) => w.tags.name))].sort()
    line = `${e.name}: en OSM no llega a la Av. España (su punto más cercano queda a ${best!.d.toFixed(0)} m); ` +
      `se conecta con: ${connected.join(', ')}. En nuestros datos nace en ${e.intersectionId}.`
  }
  report.push(`- ${ok ? '✅' : '⚠️'} ${line}`)
  if (ok) coincidences.push(line)
  else differences.push({ title: `${e.name}: punto de entrada distinto`, detail: line, intersectionIds: [e.intersectionId] })
}
report.push('')

// Resumen
report.splice(
  6,
  0,
  `- **Coincidencias: ${coincidences.length} · Diferencias: ${differences.length}**`,
  '',
)
report.push('## Diferencias (pendientes de Camila)', '')
differences.forEach((d, i) => report.push(`${i + 1}. **${d.title}.** ${d.detail}`))
if (!differences.length) report.push('(ninguna)')

writeFileSync(new URL('REPORTE.md', OSM_DIR), report.join('\n') + '\n')
writeFileSync(new URL('diferencias.json', OSM_DIR), JSON.stringify(differences, null, 2))
console.log(`Coincidencias: ${coincidences.length}. Diferencias: ${differences.length}.`)

// ── utilidades geométricas ───────────────────────────────────────
function principalAxis(pts: XY[]): XY {
  const mx = pts.reduce((s, p) => s + p.x, 0) / pts.length
  const my = pts.reduce((s, p) => s + p.y, 0) / pts.length
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (const p of pts) {
    sxx += (p.x - mx) ** 2
    syy += (p.y - my) ** 2
    sxy += (p.x - mx) * (p.y - my)
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy)
  return { x: Math.cos(angle), y: Math.sin(angle) }
}
function project(p: XY, axis: XY): number {
  return p.x * axis.x + p.y * axis.y
}
function equalSeq(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i])
}
