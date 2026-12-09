// PUERTAS POR CONFIRMAR (Fase 6, Paso B, punto 2).
// Uso: node scripts/door-proposals.ts  →  referencia/puertas-por-confirmar.md
//
// Para los 12 lugares de "¿Qué lugares conoces?" y todas las iglesias y casonas: por qué calle se
// entra. Primero mira si ya está confirmada (src/data/confirmedAddresses.ts) o en OSM (addr:street);
// si no, muestra la PROPUESTA de src/data/doorProposals.ts con su porqué y sus fuentes. Además
// busca nodos entrance=* de OSM pegados al edificio de cada lugar (la descarga está en
// referencia/osm/entrances.json; para bajarla otra vez:
//   curl --data-urlencode "data@scripts/osm-query-entrances.overpassql" -o referencia/osm/entrances.json https://overpass-api.de/api/interpreter).

import { readFileSync, writeFileSync } from 'node:fs'
import { doorProposals } from '../src/data/doorProposals.ts'
import { quizCtx as ctx } from '../src/logic/appModel.ts'
import { distToSegment, type Pt } from '../src/logic/cityMap.ts'
import { addressName, blockSides, placeDoors } from '../src/logic/placeCard.ts'
import { averageLatLon, createLocalProjection } from '../src/logic/projection.ts'
import { streetViewLink } from '../src/logic/streetView.ts'
import { TOUR_GRID } from '../src/logic/tour.ts'

const projection = createLocalProjection(averageLatLon(ctx.data.intersections))
const toPlan = (p: { lat: number; lon: number }): Pt => {
  const m = projection.toMeters(p)
  return { x: m.x, y: -m.y }
}
const streetName = (id: string) => addressName(ctx.data.streets.find((s) => s.id === id)!)

interface OsmEntrance { id: number; lat: number; lon: number; tags: Record<string, string>; at: Pt }
const entrances: OsmEntrance[] = JSON.parse(readFileSync(new URL('../referencia/osm/entrances.json', import.meta.url), 'utf8'))
  .elements.map((e: Omit<OsmEntrance, 'at'>) => ({ ...e, at: toPlan(e) }))

/** Puertas de OSM a menos de 8 m del edificio del lugar, con la calle de su manzana más cercana. */
function osmEntrances(id: string): string[] {
  const buildings = ctx.model.buildings.filter((b) => b.landmarkId === id)
  const sides = blockSides(ctx, id)
  return entrances
    .filter((e) => buildings.some((b) => b.points.some((p, i) => distToSegment(e.at, p, b.points[(i + 1) % b.points.length]) < 8)))
    .map((e) => {
      const corner = (c: string) => ctx.model.corners.find((x) => x.id === c)!.at
      const near = [...sides].sort((a, b) => distToSegment(e.at, corner(a.corners[0]), corner(a.corners[1])) - distToSegment(e.at, corner(b.corners[0]), corner(b.corners[1])))[0]
      const kind = e.tags.entrance === 'main' ? 'principal' : 'puerta'
      return `nodo ${e.id} (${kind}${e.tags.name ? `, "${e.tags.name}"` : ''}) → ${near ? streetName(near.streetId) : '¿?'}`
    })
}

const targets = ctx.data.landmarks.filter((l) => (TOUR_GRID.includes(l.id) || l.category === 'church' || l.category === 'casona') && l.category !== 'square' && l.category !== 'walk')
const HOW = { fuentes: 'dirección en fuentes publicadas', plaza: 'el lado que da a la plaza, y la foto' }
const toConfirm: string[] = []
const done: string[] = []
for (const l of targets) {
  const known = placeDoors(ctx, l.id)
  const osm = osmEntrances(l.id)
  const sv = streetViewLink(ctx, l.id)
  if (known.length) {
    const how = known[0].source === 'confirmada' ? 'confirmada por Camila' : 'OSM, addr:street'
    done.push(`- **${l.name}**: ${known.map((d) => streetName(d.side.streetId)).join(' y ')} (${how}).${osm.length ? ` Puertas en OSM: ${osm.join('; ')}.` : ''}`)
    continue
  }
  const p = doorProposals[l.id]
  const lines = [`### ${toConfirm.length + 1}. ${l.name}`, '']
  if (!p) lines.push('- [ ] **Sin propuesta**: el paseo llega a su esquina más cercana.')
  else {
    lines.push(`- [ ] **Propuesta: ${streetName(p.street)}** (${HOW[p.how]})`)
    lines.push(`- Por qué: ${p.why}`)
    if (p.check) lines.push(`- Para mirar: ${p.check}`)
    lines.push(`- Fuentes: ${p.sources.map((u) => `<${u}>`).join(' · ')}`)
  }
  const others = blockSides(ctx, l.id).map((s) => streetName(s.streetId)).filter((n) => !p || n !== streetName(p.street))
  lines.push(`- Las otras calles de su manzana: ${others.join(', ')}.`)
  lines.push(`- Puertas marcadas en OSM (entrance=*): ${osm.length ? osm.join('; ') : 'ninguna'}.`)
  if (sv) lines.push(`- Street View: ${sv}`)
  toConfirm.push(lines.join('\n'))
}

writeFileSync(new URL('../referencia/puertas-por-confirmar.md', import.meta.url), `# Puertas por confirmar (Fase 6, Paso B)

Archivo GENERADO por \`node scripts/door-proposals.ts\`. Privado.

El recorrido guiado tiene que llegar **por la puerta**, no por detrás. Para los ${targets.length} lugares que revisa
(los de "¿Qué lugares conoces?", las iglesias y las casonas), mientras tanto usa la **propuesta**. La ficha
del lugar NO la muestra: solo muestra lo confirmado o lo que trae OSM.

**Cómo confirmar:** en la calle (o en Street View), marca la casilla si la puerta principal da a esa calle.
Si no, anota la correcta. Las confirmadas pasan a src/data/confirmedAddresses.ts (y salen de esta lista).

Las puertas marcadas en OpenStreetMap (nodos \`entrance=*\`) casi no existen en el centro: solo hay ${entrances.length}
en toda la zona, y ninguna en estos edificios salvo las que se indican.

## Por confirmar (${toConfirm.length})

${toConfirm.join('\n\n')}

## Ya resueltas (${done.length})

${done.join('\n')}
`)
console.log(`Escrito referencia/puertas-por-confirmar.md (${toConfirm.length} por confirmar, ${done.length} resueltas).`)
