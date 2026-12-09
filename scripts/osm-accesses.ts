// Accesos a la Av. España (Fase 4, Paso 2): vías de afuera que llegan a la Av. España pero
// no siguen de frente hacia el centro (en forma de T). Las portadas están en src/data/entries.ts;
// Jr. Atahualpa y Jr. Francisco de Zela pasaron a ser portadas (ver scripts/osm-portals.ts).
// La Av. Moche dejó de ser portada (Ajustes 2, Paso 1, confirmado por Camila): no sigue de frente
// en D. de Almagro. En OSM no llega a tocar la Av. España (hay un hueco de unos metros): se usa
// su punta más cercana al anillo, hasta GAP metros.
// Lee la descarga de OpenStreetMap guardada en referencia/osm/overpass.json (la misma caché
// de osm-compare y osm-geometry) y GENERA src/data/accesses.ts. No editar ese archivo a mano.
//   npm run osm:accesses
// Datos: © OpenStreetMap contributors (ODbL).

import { writeFileSync } from 'node:fs'
import { intersections } from '../src/data/index.ts'
import { dist, insideOval, LAT0, LON0, nearRing, normalize, osmWays, pos, ringCenter, toXY, type OsmWay, type XY } from './osm-lib.ts'

/** Las vías pedidas (nombre en OSM → nombre visible e id). */
const WANTED: { pattern: RegExp; id: string; name: string; kind: 'avenue' | 'jiron' }[] = [
  { pattern: /^avenida jose maria eguren$/, id: 'av-jose-maria-eguren', name: 'Av. José María Eguren', kind: 'avenue' },
  { pattern: /^avenida juan pablo ii$/, id: 'av-juan-pablo-ii', name: 'Av. Juan Pablo II', kind: 'avenue' },
  { pattern: /^avenida 28 de julio$/, id: 'av-28-de-julio', name: 'Av. 28 de Julio', kind: 'avenue' },
  { pattern: /^avenida 29 de diciembre$/, id: 'av-29-de-diciembre', name: 'Av. 29 de Diciembre', kind: 'avenue' },
  { pattern: /^avenida moche$/, id: 'av-moche', name: 'Av. Moche', kind: 'avenue' },
]
/** Si la vía no toca el anillo en OSM, su punta más cercana sirve si está a menos de esto (metros). */
const GAP = 60
/** Dos puntos de contacto más cerca que esto son el mismo acceso (metros). */
const SAME_POINT = 40
/** Si el acceso queda a menos de esto de una esquina del anillo, llega justo a esa esquina. */
const AT_CORNER = 20
/** Distancia (en línea recta) del punto "de afuera" que da la dirección de la vía. */
const OUTER = 130

const angle = (p: XY) => Math.atan2(p.y - ringCenter.y, p.x - ringCenter.x)
const onRing = (id: number) => nearRing(pos.get(id)!, 1)

// Esquinas del anillo, ordenadas alrededor del óvalo.
const ringCorners = intersections
  .filter((i) => i.streets.includes('av-espana'))
  .map((i) => ({ id: i.id, p: toXY({ id: 0, lat: i.lat, lon: i.lon }) }))
  .sort((a, b) => angle(a.p) - angle(b.p))

interface Touch { node: number; role: 'arrive' | 'leave' | 'both'; way: number }
interface Access {
  id: string; name: string; kind: 'avenue' | 'jiron'
  at: XY; outer: XY; flow: 'arrive' | 'leave' | 'twoway'
  between: [string, string]; atCorner?: string; ways: number[]
}

const accesses: Access[] = []
for (const want of WANTED) {
  const ways = osmWays.filter((w) => w.tags.name && want.pattern.test(normalize(w.tags.name)))
  // Dónde toca la Av. España: la punta de una vía que está sobre el anillo.
  const touches: Touch[] = []
  for (const w of ways) {
    const oneway = w.tags.oneway === 'yes' || w.tags.oneway === '1'
    const [first, last] = [w.nodes[0], w.nodes[w.nodes.length - 1]]
    // Un tramo que empieza y termina sobre la Av. España solo cruza entre sus dos calzadas:
    // no dice si la vía llega o sale.
    if (onRing(first) && onRing(last)) continue
    if (onRing(first)) touches.push({ node: first, role: oneway ? 'leave' : 'both', way: w.id })
    if (onRing(last)) touches.push({ node: last, role: oneway ? 'arrive' : 'both', way: w.id })
  }
  if (touches.length === 0) {
    // Hueco en OSM: la punta (de cualquier tramo) más cercana al anillo, si está cerca.
    const ends = ways.flatMap((w) => [
      { node: w.nodes[0], role: (w.tags.oneway === 'yes' ? 'leave' : 'both') as Touch['role'], way: w.id },
      { node: w.nodes[w.nodes.length - 1], role: (w.tags.oneway === 'yes' ? 'arrive' : 'both') as Touch['role'], way: w.id },
    ])
    const gap = (t: Touch) => Math.min(...ringCorners.map((c) => dist(c.p, pos.get(t.node)!)))
    const best = ends.sort((a, b) => gap(a) - gap(b))[0]
    if (!best || gap(best) > GAP) {
      console.log(`⚠ ${want.name}: no toca la Av. España en OSM`)
      continue
    }
    console.log(`  ${want.name}: no toca la Av. España en OSM; se usa su punta a ${Math.round(gap(best))} m de la esquina más cercana`)
    touches.push(best)
  }
  // Los contactos cercanos entre sí son un solo acceso.
  const groups: Touch[][] = []
  for (const t of touches) {
    const g = groups.find((x) => x.some((y) => dist(pos.get(y.node)!, pos.get(t.node)!) < SAME_POINT))
    if (g) g.push(t)
    else groups.push([t])
  }
  if (groups.length > 1) console.log(`⚠ ${want.name}: toca la Av. España en ${groups.length} puntos distintos`)
  groups.forEach((g, k) => {
    const pts = g.map((t) => pos.get(t.node)!)
    const at = { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length }
    const roles = new Set(g.map((t) => t.role))
    const flow = roles.has('both') || (roles.has('arrive') && roles.has('leave')) ? 'twoway' : roles.has('arrive') ? 'arrive' : 'leave'
    // Dirección de la vía hacia afuera: su nodo de afuera más cerca de OUTER metros.
    const outside = ways.flatMap((w: OsmWay) => w.nodes).map((id) => pos.get(id)!).filter((p) => !insideOval(p) && dist(p, at) < OUTER * 2)
    const outer = outside.reduce((b, p) => (Math.abs(dist(p, at) - OUTER) < Math.abs(dist(b, at) - OUTER) ? p : b), outside[0])
    // Esquinas del anillo a cada lado (o la esquina misma, si llega justo ahí).
    const a = angle(at)
    const nearest = ringCorners.reduce((b, c) => (dist(c.p, at) < dist(b.p, at) ? c : b))
    const after = ringCorners.findIndex((c) => angle(c.p) > a)
    const next = ringCorners[after === -1 ? 0 : after]
    const prev = ringCorners[(after === -1 ? ringCorners.length : after) - 1 + (after === 0 ? ringCorners.length : 0)]
    accesses.push({
      id: groups.length > 1 ? `${want.id}-${k + 1}` : want.id,
      name: want.name, kind: want.kind, at, outer, flow,
      between: [prev.id, next.id],
      atCorner: dist(nearest.p, at) < AT_CORNER ? nearest.id : undefined,
      ways: [...new Set(g.map((t) => t.way))],
    })
  })
}

// Accesos de vías distintas que llegan al mismo punto: uno solo (con los dos nombres).
const merged: Access[] = []
for (const x of accesses) {
  const same = merged.find((m) => dist(m.at, x.at) < SAME_POINT)
  if (same) {
    console.log(`  ${x.name} llega al mismo punto que ${same.name}: es un solo acceso`)
    same.name = `${same.name} / ${x.name}`
    same.id = `${same.id}--${x.id}`
    same.ways.push(...x.ways)
    if (same.flow !== x.flow) same.flow = 'twoway'
  } else merged.push(x)
}
// En el orden del óvalo (como las portadas).
merged.sort((p, q) => angle(p.at) - angle(q.at))

// De metros (OSM) a latitud y longitud: la cuenta de toXY (osm-lib), al revés.
const toLatLon = (p: XY) => ({
  lat: LAT0 + p.y / 110540,
  lon: LON0 + p.x / (Math.cos((LAT0 * Math.PI) / 180) * 111320),
})
const r6 = (v: number) => Number(v.toFixed(6))

const lines = merged.map((m) => {
  const at = toLatLon(m.at)
  const outer = toLatLon(m.outer)
  const fields = [
    `id: '${m.id}'`, `name: '${m.name}'`, `kind: '${m.kind}'`,
    `lat: ${r6(at.lat)}`, `lon: ${r6(at.lon)}`, `outerLat: ${r6(outer.lat)}`, `outerLon: ${r6(outer.lon)}`,
    `flow: '${m.flow}'`, `between: ['${m.between[0]}', '${m.between[1]}']`,
    ...(m.atCorner ? [`atCorner: '${m.atCorner}'`] : []),
    `osmWays: [${m.ways.join(', ')}]`, `source: 'osm'`,
  ]
  return `  { ${fields.join(', ')} },`
})

const file = `import type { RingAccess } from './types.ts'

// ARCHIVO GENERADO por scripts/osm-accesses.ts (npm run osm:accesses). No editar a mano.
// Accesos a la Av. España: vías de afuera que llegan a la Av. España pero no siguen hacia el
// centro (las portadas están en entries.ts). Datos: © OpenStreetMap contributors (ODbL).
// - lat, lon: dónde toca la Av. España (si tiene dos calzadas, el punto medio).
// - outerLat, outerLon: un punto de la vía ~${OUTER} m afuera (da su dirección).
// - flow: 'arrive' solo llega a la Av. España; 'leave' solo sale de ella; 'twoway' las dos cosas.
// - between: esquinas del anillo a cada lado; atCorner: la esquina, si llega justo ahí.
export const accesses: RingAccess[] = [
${lines.join('\n')}
]
`
writeFileSync(new URL('../src/data/accesses.ts', import.meta.url), file)
for (const m of merged) {
  console.log(`✓ ${m.name.padEnd(24)} ${m.flow.padEnd(7)} ${m.atCorner ? `en ${m.atCorner}` : `entre ${m.between.join(' y ')}`}`)
}
console.log(`Escrito src/data/accesses.ts (${merged.length} accesos).`)
