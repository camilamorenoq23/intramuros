// Lugares candidatos: consulta en OpenStreetMap los lugares históricos, museos e
// iglesias que están dentro del óvalo y escribe referencia/lugares-candidatos.md
// (nombre, tipo, calles de su manzana y si ya está en nuestros datos).
// NO cambia los datos de la app: sirve para que Camila elija cuáles entran.
//
// Uso: npm run osm:candidates            (usa la descarga guardada, si existe)
//      npm run osm:candidates -- --nuevo (vuelve a descargar de OpenStreetMap)
// Datos de OSM: © OpenStreetMap contributors (ODbL).

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { intersections, landmarks, segments, streets } from '../src/data/index.ts'
import { findBlocks, pointInPolygon } from '../src/logic/blocks.ts'
import { blockSentence } from '../src/logic/describe.ts'
import { dist, insideOval, normalize, OSM_DIR, toXY } from './osm-lib.ts'
import type { XY } from './osm-lib.ts'

const QUERY = new URL('./osm-query-candidates.overpassql', import.meta.url)
const RAW = new URL('candidatos.json', OSM_DIR)
const OUT = new URL('../referencia/lugares-candidatos.md', import.meta.url)

interface El {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

// ── 1. Descarga (o lectura de la descarga guardada) ──────────────
async function load(): Promise<El[]> {
  if (existsSync(RAW) && !process.argv.includes('--nuevo')) {
    return JSON.parse(readFileSync(RAW, 'utf8')).elements
  }
  // Servidores públicos de Overpass: si todos están ocupados, se espera y se reintenta.
  const servers = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ]
  const body = 'data=' + encodeURIComponent(readFileSync(QUERY, 'utf8'))
  let json: { elements: El[] } | null = null
  for (let round = 0; round < 4 && !json; round++) {
    if (round > 0) await new Promise((r) => setTimeout(r, 15000 * 2 ** (round - 1)))
    for (const url of servers) {
      console.log(`Consultando OpenStreetMap (${new URL(url).host})…`)
      const text = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'intramuros-scripts' },
        body,
      })
        .then((r) => (r.ok ? r.text() : `HTTP ${r.status}`))
        .catch(() => 'sin conexión')
      try {
        json = JSON.parse(text)
        break
      } catch {
        console.log(`  no respondió bien (${text.slice(0, 40).replace(/\s+/g, ' ')})`)
      }
    }
  }
  if (!json) throw new Error('Ningún servidor de Overpass respondió; prueba más tarde.')
  writeFileSync(RAW, JSON.stringify(json))
  return json.elements
}

// ── 2. Tipo en palabras ──────────────────────────────────────────
const HISTORIC: Record<string, string> = {
  building: 'Casona o edificio histórico',
  city_gate: 'Portada de la antigua muralla',
  city_wall: 'Resto de la muralla',
  citywalls: 'Resto de la muralla',
  monument: 'Monumento',
  memorial: 'Memorial o placa',
  church: 'Iglesia histórica',
  monastery: 'Monasterio',
  archaeological_site: 'Sitio arqueológico',
  manor: 'Casona',
}
function kind(t: Record<string, string>): { group: string; label: string } {
  const worship = t.amenity === 'place_of_worship' || /church|cathedral|chapel|monastery|convent/.test(t.building ?? '')
  if (t.tourism === 'museum') return { group: 'Museos', label: t.historic ? 'Museo (en edificio histórico)' : 'Museo' }
  if (worship) {
    const label =
      t.building === 'cathedral' ? 'Catedral'
      : /monastery|convent/.test(t.building ?? '') ? 'Monasterio'
      : t.religion === 'muslim' ? 'Mezquita'
      : t.denomination && !/catholic/.test(t.denomination) ? 'Templo (no católico)'
      : 'Iglesia'
    return { group: 'Iglesias y templos', label }
  }
  if (t.historic) return { group: 'Lugares históricos', label: HISTORIC[t.historic] ?? `Histórico (${t.historic})` }
  return { group: 'Otros', label: 'Otro' }
}

// ── 3. Manzana: polígono de sus esquinas en metros ───────────────
const node = new Map(intersections.map((n) => [n.id, n]))
const blocks = findBlocks(intersections, segments).map((b) => ({
  ...b,
  poly: b.cornerIds.map((id) => toXY({ id: 0, lat: node.get(id)!.lat, lon: node.get(id)!.lon })),
}))
function distToPoly(p: XY, poly: XY[]): number {
  let best = Infinity
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i], poly[(i + 1) % poly.length]]
    const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2))
    best = Math.min(best, dist(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }))
  }
  return best
}
/** Manzana que contiene el punto; si cae justo afuera (el borde del óvalo es curvo), la más cercana. */
function blockOf(p: XY): { block: (typeof blocks)[number]; approx: boolean } | null {
  const inside = blocks.filter((b) => pointInPolygon(p, b.poly))
  if (inside.length > 0) return { block: inside.reduce((m, b) => (b.area < m.area ? b : m)), approx: false }
  const near = blocks.map((b) => ({ b, d: distToPoly(p, b.poly) })).sort((x, y) => x.d - y.d)[0]
  return near && near.d < 40 ? { block: near.b, approx: true } : null
}

// ── 4. ¿Ya está en nuestros datos? ───────────────────────────────
const FILLER = new Set(['iglesia', 'parroquia', 'museo', 'templo', 'de', 'del', 'la', 'el', 'los', 'las', 'y'])
const words = (name: string) => normalize(name).split(/[^a-z0-9]+/).filter((w) => w && !FILLER.has(w))
const blockKey = (streetIds: string[]) => [...streetIds].sort().join(',')
function existing(name: string, streetIds: string[] | undefined) {
  const mine = new Set(words(name))
  const same = landmarks.find((l) => {
    const w = words(l.name)
    return w.length > 0 && w.every((x) => mine.has(x))
  })
  const neighbors = streetIds
    ? landmarks.filter((l) => l !== same && blockKey(l.streets) === blockKey(streetIds)).map((l) => l.name)
    : []
  return { same, neighbors }
}

// ── 5. Armar la lista ────────────────────────────────────────────
const elements = await load()
interface Row { name: string; label: string; group: string; streets: string; approx: boolean; same?: string; neighbors: string[]; osm: string; at: XY }
const rows: Row[] = []
let unnamed = 0
let outside = 0
for (const el of elements) {
  const t = el.tags ?? {}
  const ll = el.center ?? (el.lat !== undefined ? { lat: el.lat, lon: el.lon! } : null)
  if (!ll) continue
  const at = toXY({ id: el.id, ...ll })
  if (!insideOval(at)) { outside++; continue }
  if (!t.name) { unnamed++; continue }
  const { group, label } = kind(t)
  const found = blockOf(at)
  const { same, neighbors } = existing(t.name, found?.block.streetIds)
  rows.push({
    name: t.name.replace(/\s+/g, ' ').trim(),
    label,
    group,
    streets: found ? blockSentence(found.block.streetIds, streets) : 'Junto a la Av. España, fuera de nuestras manzanas',
    approx: found?.approx ?? false,
    same: same?.name,
    neighbors,
    osm: `${el.type}/${el.id}`,
    at,
  })
}
// Un mismo lugar puede venir dos veces (punto y edificio): se queda uno.
const unique = rows.filter((r, i) => !rows.some((o, j) => j < i && normalize(o.name) === normalize(r.name) && dist(o.at, r.at) < 80))

// ── 6. Escribir el informe ───────────────────────────────────────
const GROUPS = ['Iglesias y templos', 'Museos', 'Lugares históricos', 'Otros']
const cell = (s: string) => s.replace(/\|/g, '/')
const lines: string[] = [
  '# Lugares candidatos (OpenStreetMap)',
  '',
  `Lugares históricos, museos e iglesias que OpenStreetMap tiene dentro del óvalo: **${unique.length}** con nombre.`,
  'Ninguno se agregó a la app: Camila elige cuáles entran (y en qué grupo).',
  '',
  '- **Calles de su manzana**: calculadas con nuestro mapa. "≈" = el lugar está pegado al borde del óvalo y se tomó la manzana más cercana.',
  '- **¿Ya está?**: "Sí" si coincide con uno de nuestros 39 lugares; si no, se nombran los nuestros que están en la misma manzana.',
  `- Se dejaron fuera ${unnamed} sin nombre y ${outside} que están fuera del óvalo.`,
  '- Generado con `npm run osm:candidates`. Datos: © OpenStreetMap contributors.',
  '',
]
for (const group of GROUPS) {
  const list = unique.filter((r) => r.group === group).sort((a, b) => a.name.localeCompare(b.name, 'es'))
  if (list.length === 0) continue
  lines.push(`## ${group} (${list.length})`, '', '| Nombre | Tipo | Calles de su manzana | ¿Ya está? | OSM |', '|---|---|---|---|---|')
  for (const r of list) {
    const already = r.same ? `**Sí** (${r.same})` : r.neighbors.length ? `No · en su manzana: ${r.neighbors.join(', ')}` : 'No'
    lines.push(`| ${cell(r.name)} | ${r.label} | ${r.approx ? '≈ ' : ''}${cell(r.streets)} | ${already} | ${r.osm} |`)
  }
  lines.push('')
}
writeFileSync(OUT, lines.join('\n'))
const yes = unique.filter((r) => r.same).length
console.log(`${unique.length} candidatos (${yes} ya están en nuestros datos) → referencia/lugares-candidatos.md`)
