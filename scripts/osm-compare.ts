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


import { writeFileSync } from 'node:fs'
import { entries, intersections, segments, streets } from '../src/data/index.ts'
import type { Intersection, Segment } from '../src/data/index.ts'
import {
  OSM_DIR, clustersByStreet, crossingText, dist, highwayTypesBetween, imageToGeo, insidePolygon,
  label, matchName, meanResidual, nearRing, osmClusterFor, osmWays, othersAt, ourNode, ourSequence,
  pairs, pos, raw, reachable, ringNodeIds, ringPts, streetName, streetNodeSets, waysByEntry,
  waysByStreet, ENTRY_PATTERNS, STREET_PATTERNS, type Cluster, type XY,
} from './osm-lib.ts'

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

// Esquinas donde se juntan 3 o más calles: en OSM debe haber un punto común a todas.
report.push('## 3b. Esquinas de 3 o más calles', '')
if (!intersections.some((x) => x.streets.length >= 3)) report.push('- (ninguna: no hay esquinas de 3 o más calles)')
for (const n of intersections.filter((x) => x.streets.length >= 3)) {
  const sets = n.streets.map((s) => streetNodeSets.get(s) ?? new Set<number>())
  const shared = [...sets[0]].filter((id) => sets.every((set) => set.has(id)))
  if (shared.length) {
    report.push(`- ✅ ${n.id}: ${label(n.streets)} comparten un punto en OSM.`)
    coincidences.push(`Esquina ${n.id}: un solo punto en OSM`)
  } else if (!missingCorners.has(n.id)) {
    report.push(`- ⚠️ ${n.id}: ${label(n.streets)} no comparten un punto en OSM.`)
    differences.push({
      title: `Esquina ${label(n.streets)}: no es un solo punto en OSM`,
      detail: `En nuestros datos ${label(n.streets)} se juntan en ${n.id}; en OSM no hay un punto común a todas (se cruzan por pares, muy cerca). Ver duda O10.`,
      intersectionIds: [n.id],
    })
  }
}
report.push('')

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
