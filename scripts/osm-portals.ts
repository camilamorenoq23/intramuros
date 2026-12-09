// Portadas y accesos (Fase 4 · Ajustes, Paso 1): ¿qué vías de afuera CONTINÚAN de frente
// en una calle del centro al cruzar la Av. España?
// - PORTADA: la vía sigue de frente como una calle interior (misma línea, a pocos metros y
//   con un ángulo parecido). Según el sentido de la primera cuadra de esa calle, es ENTRADA
//   (los autos entran), SALIDA (los autos salen), DOBLE (doble sentido) o PEATONAL.
// - ACCESO: la vía llega a la Av. España y ahí termina (en forma de T).
// Lee la caché de OpenStreetMap (referencia/osm/overpass.json) y escribe la tabla en
// referencia/portadas-tabla.md para revisarla. No cambia ningún dato de la app: la
// clasificación de la app se calcula con los mismos criterios en src/logic/portals.ts.
//   node scripts/osm-portals.ts
// Datos: © OpenStreetMap contributors (ODbL).

import { writeFileSync } from 'node:fs'
import { accesses, entries, intersections, segments, streets } from '../src/data/index.ts'
import { portalType as appPortalType } from '../src/logic/portalType.ts'
import { dist, insidePolygon, nearRing, normalize, OSM_DIR, osmWays, pos, ringNodeIds, STREET_PATTERNS, waysByEntry, waysByStreet, isVehicleWay, type OsmWay, type XY } from './osm-lib.ts'

/** Vías a revisar: las portadas de la app (y la Av. Moche) y los accesos. */
const CANDIDATES: { id: string; name: string; ways: OsmWay[]; extra?: boolean }[] = [
  ...[...waysByEntry.entries()].map(([id, ways]) => ({ id, name: ways[0].tags.name, ways })),
  ...[
    ['av-jose-maria-eguren', /^avenida jose maria eguren$/],
    ['av-juan-pablo-ii', /^avenida juan pablo ii$/],
    ['av-28-de-julio', /^avenida 28 de julio$/],
    ['av-29-de-diciembre', /^avenida 29 de diciembre$/],
  ].map(([id, re]) => {
    const ways = osmWays.filter((w) => w.tags.highway && w.tags.name && (re as RegExp).test(normalize(w.tags.name)))
    return { id: id as string, name: ways[0]?.tags.name ?? String(id), ways }
  }),
]
// Otras vías con nombre que tocan la Av. España (calles chicas): se revisan igual, en una
// sección aparte, para saber si alguna también sigue de frente.
{
  const known = new Set(CANDIDATES.flatMap((c) => c.ways.map((w) => w.id)))
  const ringIds = new Set(ringNodeIds)
  const extra = new Map<string, OsmWay[]>()
  for (const w of osmWays) {
    if (!w.tags.highway || !w.tags.name || known.has(w.id) || !isVehicleWay(w)) continue
    if (Object.values(STREET_PATTERNS).some((re) => re.test(normalize(w.tags.name)))) continue
    const touches = w.nodes.some((n) => ringIds.has(n))
    const outside = w.nodes.some((n) => !insidePolygon(pos.get(n)!) && !nearRing(pos.get(n)!, 10))
    if (touches && outside) extra.set(w.tags.name, [...(extra.get(w.tags.name) ?? []), w])
  }
  for (const [name, ways] of [...extra].sort()) {
    // Se agregan todos los tramos con ese nombre (no solo los que tocan).
    const all = osmWays.filter((w) => w.tags.name === name && w.tags.highway)
    CANDIDATES.push({ id: normalize(name).replaceAll(' ', '-'), name, ways: all.length ? all : ways, extra: true })
  }
}

/** Desfase lateral máximo (metros) y diferencia de ángulo máxima (grados) para "sigue de frente". */
const MAX_OFFSET = 20
const MAX_ANGLE = 30
/** Más allá de esto (desfase o ángulo) se marca "en el límite" en la tabla. */
const CLEAR_OFFSET = 10
const CLEAR_ANGLE = 20

const ring = new Set(ringNodeIds)
const unit = (p: XY): XY => { const l = Math.hypot(p.x, p.y) || 1; return { x: p.x / l, y: p.y / l } }
const sub = (a: XY, b: XY): XY => ({ x: a.x - b.x, y: a.y - b.y })
const mean = (ps: XY[]): XY => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length })
const deg = (u: XY, v: XY) => (Math.acos(Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y))) * 180) / Math.PI

/** Grupos de puntos cercanos (las dos calzadas de la Av. España cuentan como un solo cruce). */
function groups(ids: number[], radius = 70): XY[] {
  const out: XY[][] = []
  for (const id of ids) {
    const p = pos.get(id)!
    const g = out.find((x) => x.some((q) => dist(q, p) < radius))
    if (g) g.push(p)
    else out.push([p])
  }
  return out.map(mean)
}

/** Dónde nace cada calle interior en la Av. España y hacia dónde entra. */
const inner = [...waysByStreet.entries()].filter(([id]) => id !== 'av-espana').flatMap(([streetId, ws]) => {
  const nodes = [...new Set(ws.filter(isVehicleWay).flatMap((w) => w.nodes).concat(ws.flatMap((w) => w.nodes)))]
  return groups(nodes.filter((n) => ring.has(n))).map((at) => {
    // Dirección: hacia el primer punto de la calle ya adentro (las calles tienen pocos puntos:
    // a veces el siguiente está recién en la otra esquina, a 100 m o más).
    const ahead = nodes.map((n) => pos.get(n)!).filter((p) => insidePolygon(p) && !nearRing(p, 15) && dist(p, at) > 20 && dist(p, at) < 250)
    const next = ahead.sort((p, q) => dist(p, at) - dist(q, at))[0]
    return next ? { streetId, at, dir: unit(sub(next, at)) } : null
  }).filter((x) => x !== null)
})

/** Esquina del anillo (nuestros datos) de una calle interior, la más cercana a un punto. */
function ringCorner(streetId: string, near: XY) {
  const cs = intersections.filter((i) => i.streets.includes('av-espana') && i.streets.includes(streetId))
  const xy = (i: (typeof cs)[number]) => {
    const n = { id: 0, lat: i.lat, lon: i.lon }
    // Mismas cuentas que toXY de osm-lib (metros desde el centro).
    return { x: (n.lon + 79.029) * Math.cos((-8.1115 * Math.PI) / 180) * 111320, y: (n.lat + 8.1115) * 110540 }
  }
  return cs.reduce((b, c) => (dist(xy(c), near) < dist(xy(b), near) ? c : b))
}

/** Tipo de portada según la primera cuadra de la calle interior desde la Av. España. */
function portalType(cornerId: string, streetId: string): 'entrada' | 'salida' | 'doble' | 'peatonal' {
  const seg = segments.find((s) => s.streetId === streetId && (s.from === cornerId || s.to === cornerId))!
  if (seg.flow === 'pedestrian') return 'peatonal'
  if (seg.flow === 'twoway') return 'doble'
  return seg.from === cornerId ? 'entrada' : 'salida'
}

const streetName = new Map(streets.map((s) => [s.id, s.name]))
const rows: string[] = []
const extraRows: string[] = []
const summary: string[] = []
/** Esquina del anillo más cercana a un punto (para ubicar los accesos). */
const nearestRingCorner = (p: XY) => {
  const cs = intersections.filter((i) => i.streets.includes('av-espana'))
  const xy = (i: (typeof cs)[number]) => ({ x: (i.lon + 79.029) * Math.cos((-8.1115 * Math.PI) / 180) * 111320, y: (i.lat + 8.1115) * 110540 })
  return cs.reduce((b, c) => (dist(xy(c), p) < dist(xy(b), p) ? c : b))
}
for (const c of CANDIDATES) {
  const out = c.extra ? extraRows : rows
  const vehicle = c.ways.filter(isVehicleWay)
  const nodes = [...new Set(vehicle.flatMap((w) => w.nodes))]
  let touches = groups(nodes.filter((n) => ring.has(n)))
  let gap = false
  if (touches.length === 0) {
    // Algunas vías no comparten un punto con la Av. España en OSM (queda un hueco de unos
    // metros): se usa su punta más cercana a la Av. España, si está a menos de 60 m.
    const ends = vehicle.flatMap((w) => [w.nodes[0], w.nodes.at(-1)!]).map((n) => pos.get(n)!)
    const near = ends.filter((p) => nearRing(p, 60)).sort((p, q) => Math.min(...ringNodeIds.map((r) => dist(pos.get(r)!, p))) - Math.min(...ringNodeIds.map((r) => dist(pos.get(r)!, q))))
    if (near.length) { touches = [near[0]]; gap = true }
  }
  if (touches.length === 0) {
    out.push(`| ${c.name} | no toca la Av. España en OSM | — | — | — | — |`)
    continue
  }
  for (const at of touches) {
    // Hacia dónde viene la vía: sus puntos de afuera, a 30-150 m del cruce.
    const outside = nodes.map((n) => pos.get(n)!).filter((p) => !insidePolygon(p) && !nearRing(p, 10) && dist(p, at) > 30 && dist(p, at) < 150)
    if (outside.length === 0) continue
    const u = unit(sub(at, mean(outside))) // dirección hacia adentro
    // La calle interior que mejor sigue esa línea.
    const scored = inner.map((s) => {
      const d = sub(s.at, at)
      return { ...s, offset: Math.abs(d.x * u.y - d.y * u.x), along: d.x * u.x + d.y * u.y, angle: deg(u, s.dir) }
    }).filter((s) => s.along > -20 && s.along < 80).sort((a, b) => a.offset + a.angle / 2 - (b.offset + b.angle / 2))
    const best = scored[0]
    const continues = !!best && best.offset <= MAX_OFFSET && best.angle <= MAX_ANGLE
    const edge = continues && (best.offset > CLEAR_OFFSET || best.angle > CLEAR_ANGLE)
    const corner = best ? ringCorner(best.streetId, best.at) : null
    const where = corner
      ? `${continues ? '' : 'cerca de '}esquina con ${streetName.get(best.streetId)} (\`${corner.id}\`)`
      : `cerca de \`${nearestRingCorner(at).id}\` (ninguna calle interior en su línea)`
    const type = continues && corner ? portalType(corner.id, best.streetId) : 'acceso'
    const label = { entrada: 'Portada · ENTRADA', salida: 'Portada · SALIDA', doble: 'Portada · DOBLE', peatonal: 'Portada · PEATONAL', acceso: 'Acceso (en T)' }[type]
    const marks = `${gap ? ' ¹' : ''}${edge ? ' ²' : ''}`
    // Lo que usa la app (src/data): portada con su tipo, o acceso. Si no coincide con OSM, se marca.
    const entry = entries.find((e) => e.id === c.id)
    const app = entry ? `Portada · ${appPortalType(entry, segments).toUpperCase()}` : accesses.some((a) => a.id === c.id) ? 'Acceso' : '—'
    const agrees = app === '—' || app === label || (app === 'Acceso' && type === 'acceso')
    const appCell = `${app}${!agrees ? ' ³' : ''}`
    out.push(`| ${c.name}${marks} | ${where} | ${continues ? streetName.get(best.streetId) : 'ninguna'} | ${label} | ${best ? `${best.offset.toFixed(0)} m` : '—'} | ${best ? `${best.angle.toFixed(0)}°` : '—'} | ${appCell} |`)
    summary.push(`${c.extra ? '  (calle) ' : ''}${c.id.padEnd(22)} ${type.padEnd(9)} ${continues ? best.streetId : '-'} (${best?.offset.toFixed(0)} m, ${best?.angle.toFixed(0)}°)${edge ? ' EN EL LÍMITE' : ''}`)
  }
}

const NL = String.fromCharCode(10)
// Alternancia: en cada lado, las portadas ordenadas por el orden de su calle.
const SIDES = [
  { name: 'Lado de Moche', axis: 'horizontal', end: 'izquierda' },
  { name: 'Lado de Mansiche', axis: 'horizontal', end: 'derecha' },
  { name: 'Lado de Larco', axis: 'vertical', end: 'arriba' },
  { name: 'Lado de El Recreo', axis: 'vertical', end: 'abajo' },
]
const alternation = SIDES.map((side) => {
  const list = streets
    .filter((s) => s.axis === side.axis)
    .sort((a, b) => a.order - b.order)
    .flatMap((s) => {
      const corner = `espana-${s.id}-${side.end}`
      if (!intersections.some((i) => i.id === corner)) return []
      const e = entries.find((x) => x.intersectionId === corner && x.continuationOf === s.id)
      const t = appPortalType({ intersectionId: corner, continuationOf: s.id }, segments)
      return [{ street: s.name, order: s.order, type: t, portal: e?.name }]
    })
  const oneWay = list.filter((x) => x.type === 'entrada' || x.type === 'salida')
  const ok = oneWay.every((a) => oneWay.every((b) => a.order >= b.order || (a.type === b.type) === ((b.order - a.order) % 2 === 0)))
  const items = list.map((x) => `${x.street} ${x.type}${x.portal ? ` (${x.portal})` : ''}`).join(' · ')
  const others = list.filter((x) => x.type === 'doble' || x.type === 'peatonal').map((x) => `${x.street} (${x.type})`)
  return `- **${side.name}:** ${items}. ${ok ? 'Se turnan' : '⚠️ NO se turnan'}${others.length ? `; no cuentan las de doble sentido o peatonales: ${others.join(', ')}` : ''}.`
})
const md = `# Portadas y accesos: la tabla

Generado por \`scripts/osm-portals.ts\` con la caché de OpenStreetMap (\`referencia/osm/overpass.json\`).

**Regla.** Una vía de afuera es **portada** si sigue de frente en una calle del centro al cruzar la Av. España. Eso significa:
- **desfase** de ${MAX_OFFSET} m o menos: la distancia de costado entre la línea de la avenida y donde nace la calle interior;
- **ángulo** de ${MAX_ANGLE}° o menos entre la avenida y la calle interior.

Si no sigue de frente, es un **acceso** (llega en forma de T).

**Tipo de portada.** Sale del sentido de la primera cuadra de la calle interior, según nuestros datos:
- **entrada**: la calle se aleja de la Av. España, así que los autos entran;
- **salida**: la calle va hacia la Av. España, así que los autos salen;
- **doble**: esa cuadra es de doble sentido;
- **peatonal**: esa cuadra es peatonal.

En los accesos, el desfase y el ángulo son los de la calle interior más cercana, para comparar.

## Portadas y accesos de la app

"Según OSM" aplica la regla a los datos de OSM; "En la app" es lo que usa Intramuros (src/data/entries.ts y accesses.ts).

| Vía | Punto en la Av. España | Calle interior | Según OSM | Desfase | Ángulo | En la app |
|---|---|---|---|---|---|---|
${rows.join(NL)}

## ¿Se turnan las entradas y las salidas?

En cada lado del óvalo, las portadas en el orden de sus calles (la regla de la Lección 7):

${alternation.join(NL)}

## Otras calles con nombre que tocan la Av. España (no se agregan a la app)

Son calles chicas. Se revisaron con la misma regla solo para saber si alguna sigue de frente.

| Calle | Punto en la Av. España | Calle interior | Según OSM | Desfase | Ángulo | En la app |
|---|---|---|---|---|---|---|
${extraRows.join(NL)}

¹ En OSM esta vía no llega a tocar la Av. España: queda un hueco de unos metros. Se usó su punta más cercana.
² En el límite: pasa la regla, pero con un desfase de más de ${CLEAR_OFFSET} m o un ángulo de más de ${CLEAR_ANGLE}°. Conviene confirmarlo en el terreno.
³ La app no sigue a OSM aquí, porque Camila lo confirmó en el terreno (Fase 4, Ajustes 2).

Datos: © OpenStreetMap contributors (ODbL).
`
writeFileSync(new URL('portadas-tabla.md', new URL('../', OSM_DIR)), md)
console.log(summary.join('\n'))
console.log('Escrito referencia/portadas-tabla.md')
