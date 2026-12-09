// Lugares definitivos (Fase 4, Paso 3): la lista la decidió Camila; la POSICIÓN y la
// FORMA de cada uno salen de OpenStreetMap. La imagen de referencia solo sirve para comparar.
//
// Uso: npm run osm:places            (usa la descarga guardada, si tiene todo)
//      npm run osm:places -- --nuevo (vuelve a descargar de OpenStreetMap)
//
// Lee:     referencia/osm/lugares.json (se descarga sola: los elementos de OSM de la lista)
//          referencia/osm/buildings.json (para hallar el edificio que contiene un punto)
// Escribe: src/data/landmarks.ts        (lugares que entran a las preguntas + sus edificios)
//          src/data/referencePoints.ts  (puntos de referencia: NO entran a las preguntas)
//          referencia/lugares-dudas.md  (lo que no se encontró o es dudoso)
//          referencia/formas-reporte.md (cada forma comparada con la última versión publicada)
// Si algo no está en OSM, NO se inventa: se anota en lugares-dudas.md. Solo si ya estaba en
// nuestros datos (desde la imagen) se conserva esa posición, marcada como fuente 'mapa'.
// Datos de OSM: © OpenStreetMap contributors (ODbL).

import { execSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { intersections } from '../src/data/intersections.ts'
import { segments } from '../src/data/segments.ts'
import { streets } from '../src/data/streets.ts'
import { mapAreas } from '../src/data/geometry.ts'
import { landmarks as previous } from '../src/data/landmarks.ts'
import type { LandmarkCategory, ReferenceKind, Source } from '../src/data/types.ts'
import { findBlocks, pointInPolygon, type Block } from '../src/logic/blocks.ts'
import { meanValueWeights } from '../src/logic/cityMap.ts'
import { orderBlockStreets } from '../src/logic/describe.ts'
import { dist, insideOval, LAT0, LON0, OSM_DIR, toXY, type XY } from './osm-lib.ts'

const RAW = new URL('lugares.json', OSM_DIR)
const DATA_DIR = new URL('../src/data/', import.meta.url)
const DOUBTS = new URL('../referencia/lugares-dudas.md', import.meta.url)
const SHAPES_REPORT = new URL('../referencia/formas-reporte.md', import.meta.url)
/** Última versión publicada: el reporte de formas compara contra ella. */
const PUBLISHED = 'a75b3b3'

// ── 1. La lista (decidida por Camila) ────────────────────────────
interface PlaceSpec {
  id: string
  name: string
  category: LandmarkCategory
  aliases?: string[]
  /** Elemento de OSM: "way/123", "node/123" o "relation/123". */
  osm?: string
  /** Plaza: id de su área en geometry.ts (si no es igual a su id). */
  area?: string
  /** Paseo: la calle y las esquinas donde empieza y termina el tramo peatonal. */
  walk?: { street: string; from: string; to: string }
  major?: boolean
  /**
   * Calles de su descripción, escritas a mano, cuando el lugar ocupa más de una manzana.
   * Ej.: Pizarro atraviesa la Plazuela El Recreo ("Sobre Estete, entre Pizarro y la Av. España").
   */
  streets?: string[]
  /** Duda que va a referencia/lugares-dudas.md (el lugar entra igual, con esta posición). */
  doubt?: string
  /**
   * OSM no lo tiene, pero Camila dio su esquina y su manzana: el punto va dentro de esa
   * manzana, a "meters" de la esquina, hacia el centro de la manzana.
   */
  inBlock?: { corner: string; streets: string[]; meters: number }
  /** Nota que va a referencia/lugares-dudas.md (sin ser una duda). */
  note?: string
}

interface ReferenceSpec {
  id: string
  name: string
  kind: ReferenceKind
  aliases?: string[]
  osm?: string
  /** Otro elemento de OSM del que se toman wikidata / wikimedia_commons (si el dibujado no los tiene). */
  tagsFrom?: string
  /**
   * Cuando OSM no tiene el contorno completo, sino sus piezas (tribunas, pista…): la forma es
   * el contorno que las envuelve a todas (como una liga estirada alrededor).
   */
  union?: string[]
  /** Posición confirmada por Camila cuando OSM no lo tiene: punto medio entre estas dos. */
  between?: [{ lat: number; lon: number }, { lat: number; lon: number }]
  note?: string
}

const PLACES: PlaceSpec[] = [
  // Plazas y paseos
  { id: 'plaza-de-armas', name: 'Plaza de Armas', category: 'square', aliases: ['Plaza Mayor'], osm: 'way/28764769', major: true },
  { id: 'plazuela-el-recreo', name: 'Plazuela El Recreo', category: 'square', osm: 'way/111216576', major: true, streets: ['estete', 'pizarro', 'av-espana'] },
  // Ajustes, Paso 5: la Plazuela Pinillos sale; entra la Plazuela Iquitos (Gamarra con Bolívar), con su forma de OSM.
  // Las plazuelas O'Donovan y Orbegoso quedan solo como contexto dibujado (sin preguntas).
  { id: 'plazuela-iquitos', name: 'Plazuela Iquitos', category: 'square', osm: 'way/111216570' },
  {
    id: 'paseo-peatonal-pizarro', name: 'Paseo Peatonal Pizarro', category: 'walk', aliases: ['Paseo Pizarro', 'Jirón Pizarro'],
    walk: { street: 'pizarro', from: 'orbegoso-pizarro', to: 'estete-pizarro' },
  },
  // Iglesias
  { id: 'catedral-de-trujillo', name: 'Catedral de Trujillo', category: 'church', osm: 'way/554533410', major: true },
  { id: 'iglesia-el-carmen', name: 'Iglesia y Monasterio El Carmen', category: 'church', aliases: ['El Carmen', 'Iglesia El Carmen'], osm: 'node/1413746206' },
  { id: 'iglesia-san-agustin', name: 'Iglesia San Agustín', category: 'church', osm: 'way/111216568', major: true },
  { id: 'iglesia-la-merced', name: 'Iglesia de La Merced', category: 'church', osm: 'way/1460828742' },
  { id: 'iglesia-san-francisco', name: 'Iglesia San Francisco', category: 'church', osm: 'way/111216561', major: true },
  { id: 'iglesia-santo-domingo', name: 'Iglesia Santo Domingo', category: 'church', osm: 'way/111216587', major: true },
  { id: 'iglesia-santa-clara', name: 'Iglesia Santa Clara', category: 'church', aliases: ['Monasterio Santa Clara'], osm: 'way/111216584' },
  { id: 'iglesia-de-belen', name: 'Iglesia de Belén', category: 'church', osm: 'way/111216565' },
  { id: 'iglesia-santa-ana', name: 'Iglesia Santa Ana', category: 'church', osm: 'way/461159985' },
  { id: 'iglesia-san-lorenzo', name: 'Iglesia San Lorenzo', category: 'church', osm: 'way/523824395', major: true },
  // Instituciones y servicios
  { id: 'municipalidad', name: 'Municipalidad Provincial de Trujillo', category: 'government', aliases: ['Municipalidad'], osm: 'way/110959961', major: true },
  // Confirmado por Camila (Ajustes, Paso 5): el edificio que OSM llama "Gobierno Regional La Libertad", frente a la Plaza.
  { id: 'casa-de-gobierno', name: 'Casa de Gobierno', category: 'government', aliases: ['Prefectura', 'Gobierno Regional'], osm: 'relation/7549856' },
  { id: 'corte-superior', name: 'Corte Superior de Justicia de La Libertad', category: 'justice', aliases: ['Corte Superior', 'Poder Judicial'], osm: 'way/468924712' },
  { id: 'sunat', name: 'SUNAT', category: 'government', osm: 'way/469258521' },
  { id: 'serpost', name: 'Serpost', category: 'service', aliases: ['Correo'], osm: 'way/110959963' },
  { id: 'hospital-belen', name: 'Hospital Belén', category: 'health', osm: 'way/110959962' },
  { id: 'hidrandina', name: 'Hidrandina', category: 'service', osm: 'way/524098315' },
  // Ajustes, Paso 5: sale el "Local Central de la UNT" (en OSM, "Departamento de Pesquería") y entra el Paraninfo.
  {
    id: 'paraninfo-unt', name: 'Paraninfo de la Universidad Nacional de Trujillo', category: 'university',
    aliases: ['Paraninfo de la UNT', 'Paraninfo UNT', 'Universidad Nacional de Trujillo', 'UNT'],
    inBlock: { corner: 'd-de-almagro-independencia', streets: ['bolognesi', 'd-de-almagro', 'independencia', 'san-martin'], meters: 24 },
    doubt: 'OSM no tiene el Paraninfo (se buscó "Paraninfo" y todo lo de la UNT en el centro). Camila dijo: en la esquina de ' +
      'Independencia con D. de Almagro. Esa esquina toca 4 manzanas; se usó la de Bolognesi–D. de Almagro × Independencia–San Martín ' +
      'porque ahí está la Iglesia La Compañía en OSM (https://www.openstreetmap.org/way/468924703), y el Paraninfo es parte de ese ' +
      'conjunto. El ícono va dentro de esa manzana, junto a la esquina. ¿Es esa manzana?',
  },
  // Colegios
  { id: 'colegio-interamericano', name: 'Colegio Interamericano', category: 'school', osm: 'way/1478879610' },
  { id: 'colegio-santa-rosa', name: 'Colegio Santa Rosa', category: 'school', osm: 'way/468951502' },
  { id: 'colegio-marcial-acharan', name: 'Colegio Marcial Acharán', category: 'school', osm: 'way/523818849' },
  { id: 'colegio-seminario', name: 'Colegio Seminario San Carlos y San Marcelo', category: 'school', aliases: ['Colegio Seminario', 'San Carlos y San Marcelo'], osm: 'way/522176068' },
  { id: 'colegio-raimondi', name: 'Colegio Antonio Raimondi', category: 'school', aliases: ['Colegio Raimondi'] },
  // Casonas y museos
  { id: 'casa-urquiaga', name: 'Casa Urquiaga', category: 'casona', aliases: ['Museo del BCR', 'Banco Central de Reserva', 'BCR'], osm: 'relation/19973993' },
  // Cierre de la Fase 6 (Camila): hoy es la sede del Club Central de Trujillo; se conoce por los dos nombres.
  { id: 'palacio-iturregui', name: 'Club Central de Trujillo (Palacio Iturregui)', category: 'casona', aliases: ['Palacio Iturregui', 'Club Central'], osm: 'relation/20001853' },
  { id: 'casa-de-la-emancipacion', name: 'Casa de la Emancipación', category: 'casona', osm: 'relation/7551382' },
  { id: 'casa-ganoza-chopitea', name: 'Casa Ganoza Chopitea', category: 'casona', osm: 'way/468947769' },
  // Pulido final de la Fase 4: en OSM figura "Museo de Juguete"; el nombre correcto es "del Juguete".
  { id: 'museo-del-juguete', name: 'Museo del Juguete', category: 'museum', aliases: ['Museo de Juguete'], osm: 'way/1424155150' },
  // Cultura y deporte
  { id: 'teatro-municipal', name: 'Teatro Municipal', category: 'culture', osm: 'way/111289587' },
  { id: 'teatro-san-juan', name: 'Teatro San Juan', category: 'culture', osm: 'way/1472768257' },
  { id: 'coliseo-inca', name: 'Coliseo Inca', category: 'sport', osm: 'way/255870803' },
  { id: 'club-libertad', name: 'Club Libertad', category: 'sport' },
  { id: 'hotel-costa-del-sol', name: 'Hotel Costa del Sol Trujillo Centro', category: 'service', aliases: ['Hotel Costa del Sol', 'Costa del Sol'], osm: 'relation/7552019' },
  // Comercio
  { id: 'mercado-central', name: 'Mercado Central', category: 'shop', osm: 'way/110959965' },
  {
    id: 'galerias-minchola', name: 'Galerías Minchola', category: 'shop', aliases: ['Minchola'],
    // Confirmado por Camila: Jr. Bolívar 682, con otra salida por Jr. Junín 648 (la misma manzana que Zarzar).
    inBlock: { corner: 'junin-bolivar', streets: ['ayacucho', 'bolivar', 'gamarra', 'junin'], meters: 24 },
    note: 'OSM no lo tiene. Camila dio su dirección: Jr. Bolívar 682, con otra salida por Jr. Junín 648 (manzana ' +
      'Gamarra–Junín × Ayacucho–Bolívar, la misma de Galerías Zarzar). El ícono va dentro de esa manzana, junto a la esquina Bolívar × Junín.',
  },
  { id: 'zarzar', name: 'Galerías Zarzar', category: 'shop', aliases: ['Zarzar'] },
  { id: 'portal-f', name: 'Portal F', category: 'shop', osm: 'way/1461365021' },
  { id: 'metro-pizarro', name: 'Supermercado Metro', category: 'shop', aliases: ['Metro', 'Metro Pizarro'], osm: 'node/4211526889' },
  { id: 'cineplanet', name: 'Cineplanet', category: 'culture', osm: 'node/2573525825' },
  // Bancos (sedes principales en Jr. Gamarra; el Banco de la Nación se queda donde está)
  { id: 'banco-de-la-nacion', name: 'Banco de la Nación', category: 'bank', osm: 'way/111289591' },
  { id: 'bcp', name: 'BCP', category: 'bank', aliases: ['Banco de Crédito del Perú', 'Banco de Crédito'], osm: 'way/111289592' },
  { id: 'bbva', name: 'BBVA', category: 'bank', aliases: ['BBVA Continental', 'Banco Continental'], osm: 'node/13403426197' },
  { id: 'interbank', name: 'Interbank', category: 'bank', osm: 'way/111289590' },
]

/** Puntos de referencia (como el Estadio Mansiche): forma y nombre de OSM; NO entran a las preguntas. */
const REFERENCES: ReferenceSpec[] = [
  {
    id: 'estadio-mansiche', name: 'Estadio Mansiche', kind: 'building', osm: 'node/14227453897',
    union: ['relation/16137420', 'relation/8816088'],
    note: 'OSM tiene el estadio solo como punto: su forma es el contorno de sus tribunas (relation/16137420) y su pista (relation/8816088).',
  },
  { id: 'coliseo-gran-chimu', name: 'Coliseo Gran Chimú', kind: 'building', osm: 'way/111220695' },
  { id: 'piscina-olimpica', name: 'Piscina Olímpica', kind: 'building', osm: 'way/249067862' },
  {
    // Pulido final de la Fase 4: el nombre completo (la sigla queda para el buscador).
    id: 'universidad-nacional-de-trujillo', name: 'Universidad Nacional de Trujillo', kind: 'building', aliases: ['UNT', 'Ciudad Universitaria'],
    osm: 'way/111289083', note: 'Campus de la Universidad Nacional de Trujillo (en OSM no tiene nombre, sí su enlace a Wikidata).',
  },
  {
    id: 'baluarte-herrera', name: 'Baluarte de Don Juan de Herrera y Valverde', kind: 'bastion', aliases: ['Baluarte Herrera'],
    // Confirmado por Camila: en la Av. España, entre la Av. Miraflores y la calle Minería
    // (donde cada una llega a la Av. España, según OSM).
    between: [{ lat: -8.105348, lon: -79.025657 }, { lat: -8.105211, lon: -79.026487 }],
    note: 'OSM no lo tiene: posición confirmada por Camila (Av. España, entre la Av. Miraflores y la calle Minería).',
  },
  { id: 'apiat', name: 'APIAT', kind: 'building', osm: 'way/524178149' },
  { id: 'boulevard', name: 'Boulevard', kind: 'building', osm: 'way/524124254' },
  { id: 'el-virrey', name: 'El Virrey', kind: 'building', osm: 'relation/20140544' },
  { id: 'zona-franca', name: 'Zona Franca', kind: 'building', osm: 'way/524150715' },
  { id: 'plaza-vea', name: 'Plaza Vea', kind: 'building', osm: 'way/468947755' },
  { id: 'bomberos', name: 'Bomberos', kind: 'building', aliases: ['Compañía de Bomberos Salvadora Trujillo'], osm: 'relation/20140209' },
  { id: 'muralla-av-espana', name: 'Muralla', kind: 'wall', aliases: ['Muralla de Trujillo', 'Muralla Defensiva'], osm: 'way/524178153' },
  { id: 'portada-de-la-sierra', name: 'Portada de la Sierra', kind: 'gate', osm: 'way/1459119499' },
]

/** Lugares que OSM no tiene, cuya manzana (desde la imagen) confirmó Camila (Ajustes, Paso 5). */
const BLOCK_CONFIRMED = ['colegio-raimondi', 'club-libertad', 'zarzar']

/** Pedidos que OSM no tiene y que no estaban en nuestros datos: no se dibujan. */
const NOT_IN_OSM_REFERENCES = [
  {
    name: 'Baluarte de Bazán',
    text: 'OSM no lo tiene (se buscó "Baluarte", "Bazán" y todo lo marcado como histórico alrededor del óvalo). ' +
      'Camila dijo: cuadra 26 de la Av. España, cerca de la Av. 28 de Julio. Para dibujarlo hace falta el punto exacto ' +
      '(por ejemplo, entre qué calles o frente a qué local).',
  },
]

// ── 2. Descarga (o lectura de la descarga guardada) ──────────────
type LL = { lat: number; lon: number }
type Member = { type: string; role: string; geometry?: LL[] }
interface El {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  geometry?: LL[]
  members?: Member[]
  tags?: Record<string, string>
}

const wanted = [...PLACES, ...REFERENCES].flatMap((p) =>
  [p.osm, 'tagsFrom' in p ? p.tagsFrom : undefined, ...('union' in p ? p.union ?? [] : [])].filter((k): k is string => !!k))

async function load(): Promise<El[]> {
  if (existsSync(RAW) && !process.argv.includes('--nuevo')) {
    const els: El[] = JSON.parse(readFileSync(RAW, 'utf8')).elements
    const have = new Set(els.map((e) => `${e.type}/${e.id}`))
    if (wanted.every((k) => have.has(k))) return els
    console.log('La descarga guardada no tiene todos los lugares: se vuelve a descargar.')
  }
  const ids = (type: string) => wanted.filter((k) => k.startsWith(`${type}/`)).map((k) => k.split('/')[1]).join(',')
  const query = `[out:json][timeout:90];\n(\n  node(id:${ids('node')});\n  way(id:${ids('way')});\n  relation(id:${ids('relation')});\n);\nout geom;`
  const servers = [
    'https://overpass-api.de/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ]
  for (let round = 0; round < 4; round++) {
    if (round > 0) await new Promise((r) => setTimeout(r, 15000 * 2 ** (round - 1)))
    for (const url of servers) {
      console.log(`Consultando OpenStreetMap (${new URL(url).host})…`)
      const text = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'intramuros-scripts' },
        body: 'data=' + encodeURIComponent(query),
      })
        .then((r) => (r.ok ? r.text() : `HTTP ${r.status}`))
        .catch(() => 'sin conexión')
      try {
        const json = JSON.parse(text) as { elements: El[] }
        if (!json.elements?.length) throw new Error('vacío')
        writeFileSync(RAW, text)
        return json.elements
      } catch {
        console.log(`  no respondió bien (${text.slice(0, 40).replace(/\s+/g, ' ')})`)
      }
    }
  }
  throw new Error('Ningún servidor de Overpass respondió; prueba más tarde.')
}

// ── 3. Geometría ─────────────────────────────────────────────────
const round6 = (n: number) => Math.round(n * 1e6) / 1e6
const xyOf = (p: LL): XY => toXY({ id: 0, lat: p.lat, lon: p.lon })
const llOf = (p: XY): LL => ({
  lat: round6(p.y / 110540 + LAT0),
  lon: round6(p.x / (Math.cos((LAT0 * Math.PI) / 180) * 111320) + LON0),
})
const same = (a: LL, b: LL) => a.lat === b.lat && a.lon === b.lon

function signedArea(pts: XY[]): number {
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % pts.length]]
    s += a.x * b.y - b.x * a.y
  }
  return s / 2
}
const areaOf = (pts: XY[]) => Math.abs(signedArea(pts))

/** Centro de un polígono (centroide de área). */
function centroidOf(pts: XY[]): XY {
  const a = signedArea(pts)
  if (Math.abs(a) < 1e-6) return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length }
  let cx = 0
  let cy = 0
  for (let i = 0; i < pts.length; i++) {
    const [p, q] = [pts[i], pts[(i + 1) % pts.length]]
    const f = p.x * q.y - q.x * p.y
    cx += (p.x + q.x) * f
    cy += (p.y + q.y) * f
  }
  return { x: cx / (6 * a), y: cy / (6 * a) }
}

/** Contorno exterior (abierto: sin repetir el primer punto). En una relación, el anillo "outer" más grande. */
function outline(e: El): LL[] | null {
  const open = (pts: LL[]) => (pts.length > 1 && same(pts[0], pts.at(-1)!) ? pts.slice(0, -1) : pts)
  if (e.type === 'way') return e.geometry && e.geometry.length > 3 ? open(e.geometry) : null
  if (e.type !== 'relation') return null
  const parts = (e.members ?? []).filter((m) => m.type === 'way' && m.role === 'outer' && m.geometry?.length).map((m) => [...m.geometry!])
  const rings: LL[][] = []
  while (parts.length) {
    const ring = parts.shift()!
    while (parts.length && !same(ring[0], ring.at(-1)!)) {
      const i = parts.findIndex((p) => same(p[0], ring.at(-1)!) || same(p.at(-1)!, ring.at(-1)!))
      if (i < 0) break
      const p = parts.splice(i, 1)[0]
      ring.push(...(same(p[0], ring.at(-1)!) ? p : p.reverse()).slice(1))
    }
    if (ring.length > 3) rings.push(open(ring))
  }
  if (!rings.length) return null
  return rings.reduce((m, r) => (areaOf(r.map(xyOf)) > areaOf(m.map(xyOf)) ? r : m))
}

/** Todos los puntos de un elemento (en una relación, los de todas sus piezas). */
const allPoints = (e: El): LL[] => (e.type === 'relation' ? (e.members ?? []).flatMap((m) => m.geometry ?? []) : e.geometry ?? [])

/** Contorno convexo que envuelve todos los puntos (algoritmo de la "cadena monótona"). */
function convexHull(points: LL[]): LL[] {
  const pts = [...new Map(points.map((p) => [`${p.lat},${p.lon}`, p])).values()].sort((a, b) => a.lon - b.lon || a.lat - b.lat)
  const cross = (o: LL, a: LL, b: LL) => (a.lon - o.lon) * (b.lat - o.lat) - (a.lat - o.lat) * (b.lon - o.lon)
  const half = (list: LL[]) => {
    const h: LL[] = []
    for (const p of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop()
      h.push(p)
    }
    return h.slice(0, -1)
  }
  return [...half(pts), ...half([...pts].reverse())]
}

// Dirección de OSM (Fase 5): addr:street y addr:housenumber, si existen.
interface OsmAddress { street: string; housenumber?: string }
const addressOf = (tags?: Record<string, string>): OsmAddress | undefined =>
  tags?.['addr:street'] ? { street: tags['addr:street'], housenumber: tags['addr:housenumber'] } : undefined

// Edificios de buildings.json: para un lugar que en OSM es solo un punto, su edificio.
const buildingEls: El[] = existsSync(new URL('buildings.json', OSM_DIR))
  ? JSON.parse(readFileSync(new URL('buildings.json', OSM_DIR), 'utf8')).elements
  : []
const buildingPolys = buildingEls.flatMap((e) => {
  const o = e.tags?.building ? outline(e) : null
  return o ? [{ e, ll: o, xy: o.map(xyOf) }] : []
})
function hostBuilding(at: XY): { e: El; ll: LL[]; xy: XY[] } | null {
  return buildingPolys
    .filter((b) => pointInPolygon(at, b.xy) && areaOf(b.xy) < 6000)
    .sort((a, b) => areaOf(a.xy) - areaOf(b.xy))[0] ?? null
}

// ── 4. Manzanas (en metros, con las esquinas reales) ─────────────
const faces = findBlocks(intersections, segments)
const corner = new Map(intersections.map((n) => [n.id, n]))
const realPoly = (f: Block) => f.cornerIds.map((id) => xyOf(corner.get(id)!))
const imagePoly = (f: Block) => f.cornerIds.map((id) => ({ x: corner.get(id)!.x, y: corner.get(id)!.y }))
function distToPoly(p: XY, poly: XY[]): number {
  if (pointInPolygon(p, poly)) return 0
  let best = Infinity
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i], poly[(i + 1) % poly.length]]
    const [dx, dy] = [b.x - a.x, b.y - a.y]
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, dist(p, { x: a.x + t * dx, y: a.y + t * dy }))
  }
  return best
}
/** Manzana que contiene el punto; si cae en una calle o junto a la Av. España, la más cercana (hasta 40 m). */
function faceAt(p: XY): { face: Block; off: number } | null {
  const scored = faces.map((f) => ({ face: f, off: distToPoly(p, realPoly(f)) })).sort((a, b) => a.off - b.off || a.face.area - b.face.area)
  return scored[0] && scored[0].off <= 40 ? scored[0] : null
}
/** La misma posición, llevada a la imagen (dentro de la misma manzana), solo para comparar. */
function toImage(p: XY, f: Block): XY {
  const real = realPoly(f)
  const c = centroidOf(real)
  // Si el punto quedó apenas fuera de la manzana, se acerca a su centro hasta entrar.
  let q = p
  for (let t = 0.05; !pointInPolygon(q, real) && t <= 1; t += 0.05) q = { x: p.x + (c.x - p.x) * t, y: p.y + (c.y - p.y) * t }
  const w = meanValueWeights(q, real)
  const img = imagePoly(f)
  return { x: Math.round(w.reduce((s, k, i) => s + k * img[i].x, 0)), y: Math.round(w.reduce((s, k, i) => s + k * img[i].y, 0)) }
}

// ── 5. Armar los datos ───────────────────────────────────────────
const els = await load()
const byKey = new Map(els.map((e) => [`${e.type}/${e.id}`, e]))
const previousById = new Map(previous.map((l) => [l.id, l]))
const doubts: string[] = []
const osmLink = (k: string) => `https://www.openstreetmap.org/${k}`

interface PlaceOut {
  spec: PlaceSpec
  at: LL
  x: number
  y: number
  streets: string[]
  source: Source
  osmName?: string
  wikidata?: string
  commons?: string
  /** Etiquetas addr:street / addr:housenumber de OSM (del lugar o, si no tiene, de su edificio). */
  address?: OsmAddress
  building?: { osmId: string; osmName: string; points: LL[] }
  /** De dónde sale su forma: su propio polígono, el edificio que contiene su punto, su plaza, o ninguna. */
  shapeKind: ShapeKind
}
type ShapeKind = 'propio' | 'edificio' | 'plaza' | 'union' | 'punto'
const placesOut: PlaceOut[] = []
const missingPlaces: string[] = []

for (const spec of PLACES) {
  if (spec.walk) {
    // Paseo: el punto medio de su tramo peatonal; "calles" = la suya y las que lo cortan.
    const ids: string[] = []
    let [a, found] = [spec.walk.from, false]
    ids.push(a)
    while (a !== spec.walk.to) {
      const s = segments.find((x) => x.streetId === spec.walk!.street && x.flow === 'pedestrian' && x.from === a)
      if (!s) break
      a = s.to
      ids.push(a)
      found = a === spec.walk.to
    }
    if (!found) throw new Error(`No se encontró el tramo peatonal de ${spec.name}`)
    const pts = ids.map((id) => corner.get(id)!)
    const mid = ids.length % 2 ? pts[(ids.length - 1) / 2] : {
      lat: (pts[ids.length / 2 - 1].lat + pts[ids.length / 2].lat) / 2, lon: (pts[ids.length / 2 - 1].lon + pts[ids.length / 2].lon) / 2,
      x: (pts[ids.length / 2 - 1].x + pts[ids.length / 2].x) / 2, y: (pts[ids.length / 2 - 1].y + pts[ids.length / 2].y) / 2,
    }
    const cross = [...new Set(ids.flatMap((id) => corner.get(id)!.streets).filter((s) => s !== spec.walk!.street))]
    placesOut.push({
      spec, at: { lat: round6(mid.lat), lon: round6(mid.lon) }, x: Math.round(mid.x), y: Math.round(mid.y),
      streets: [spec.walk.street, ...orderBlockStreets(cross, streets)], source: 'confirmado-camila', shapeKind: 'punto',
    })
    continue
  }
  if (spec.inBlock) {
    // Esquina y manzana dadas por Camila: el punto va dentro de la manzana, junto a la esquina.
    const { corner: cid, streets: around, meters } = spec.inBlock
    const face = faces.find((f) => f.streetIds.length === around.length && around.every((x) => f.streetIds.includes(x)))
    if (!face || !face.cornerIds.includes(cid)) throw new Error(`${spec.name}: no hay una manzana de ${around.join(', ')} con la esquina ${cid}`)
    const c = xyOf(corner.get(cid)!)
    const mid = centroidOf(realPoly(face))
    const len = dist(c, mid)
    const p = { x: c.x + ((mid.x - c.x) / len) * meters, y: c.y + ((mid.y - c.y) / len) * meters }
    const img = toImage(p, face)
    placesOut.push({
      spec, at: llOf(p), x: img.x, y: img.y, streets: orderBlockStreets(face.streetIds, streets), source: 'confirmado-camila', shapeKind: 'punto',
    })
    if (spec.doubt) doubts.push(`### ${spec.name} (entra, con duda)\n\n${spec.doubt}`)
    if (spec.note) doubts.push(`### ${spec.name} (entra)\n\n${spec.note}`)
    continue
  }
  const e = spec.osm ? byKey.get(spec.osm) : undefined
  if (!e) {
    // No está en OSM: se conserva la posición que ya teníamos (de la imagen), si existía.
    const old = previousById.get(spec.id)
    if (!old) {
      missingPlaces.push(spec.id)
      doubts.push(`### ${spec.name} (no entra todavía)\n\nOSM no lo tiene (se buscó por nombre en todo el centro) y no estaba en nuestros datos, así que no se puede ubicar sin adivinar. ` +
        'Para agregarlo hace falta su cuadra exacta (entre qué calles y de qué lado), o que alguien lo agregue a OpenStreetMap.')
      continue
    }
    const f = faces.find((x) => pointInPolygon(old, imagePoly(x)))
    const w = f ? meanValueWeights(old, imagePoly(f)) : null
    const real = f && w ? realPoly(f) : null
    const at = real && w ? llOf({ x: w.reduce((s, k, i) => s + k * real[i].x, 0), y: w.reduce((s, k, i) => s + k * real[i].y, 0) }) : { lat: old.lat ?? 0, lon: old.lon ?? 0 }
    placesOut.push({ spec, at, x: old.x, y: old.y, streets: old.streets, source: 'mapa', shapeKind: 'punto' })
    doubts.push(BLOCK_CONFIRMED.includes(spec.id)
      ? `### ${spec.name} (manzana confirmada)\n\nOSM no lo tiene. Se conserva la manzana que tenía desde la imagen (${old.streets.join(', ')}); ` +
        'Camila la confirmó en los Ajustes de la Fase 4 (Paso 5).'
      : `### ${spec.name}\n\nOSM no lo tiene (se buscó por nombre en todo el centro). Se conserva la posición que tenía desde la imagen: ` +
        `manzana de ${old.streets.join(', ')}. ¿Está bien esa manzana?`)
    continue
  }
  const shape = outline(e)
  let center: XY = shape ? centroidOf(shape.map(xyOf)) : xyOf({ lat: e.lat!, lon: e.lon! })
  let building: PlaceOut['building']
  let shapeKind: ShapeKind = 'punto'
  let hostTags: Record<string, string> | undefined
  if (shape) {
    building = { osmId: spec.osm!, osmName: e.tags?.name ?? '', points: [...shape, shape[0]] }
    shapeKind = 'propio'
  } else {
    const host = hostBuilding(center)
    if (host) {
      building = { osmId: `${host.e.type}/${host.e.id}`, osmName: `${e.tags?.name ?? spec.name} (punto dentro de este edificio)`, points: [...host.ll, host.ll[0]] }
      shapeKind = 'edificio'
      hostTags = host.e.tags
    }
  }
  // Una plaza con su área dibujada (geometry.ts): el centro de esa área.
  const area = spec.category === 'square' ? mapAreas.find((a) => a.id === (spec.area ?? spec.id)) : undefined
  if (area) {
    center = centroidOf(area.points.slice(0, -1).map(xyOf))
    building = undefined
    shapeKind = 'plaza'
  }
  const fa = faceAt(center)
  if (!fa) throw new Error(`${spec.name}: su posición de OSM no cae en ninguna manzana del óvalo`)
  if (fa.off > 0) console.log(`   ${spec.name}: cae a ${fa.off.toFixed(0)} m de su manzana (en la calle): se usa la más cercana`)
  const img = toImage(center, fa.face)
  placesOut.push({
    spec, at: llOf(center), x: img.x, y: img.y,
    streets: spec.streets ?? orderBlockStreets(fa.face.streetIds, streets), source: 'osm',
    osmName: e.tags?.name !== spec.name ? e.tags?.name : undefined,
    wikidata: e.tags?.wikidata, commons: e.tags?.wikimedia_commons, building, shapeKind,
    address: addressOf(e.tags) ?? addressOf(hostTags),
  })
  if (spec.doubt) doubts.push(`### ${spec.name} (entra, con duda)\n\n${spec.doubt}`)
}

// Bancos: ¿su sede está en Jr. Gamarra? Se mide a qué lado de su manzana está más cerca su punto de OSM.
const bankFronts: string[] = []
for (const id of ['bcp', 'bbva', 'interbank']) {
  const p = placesOut.find((x) => x.spec.id === id)!
  const at = xyOf(p.at)
  const fa = faceAt(at)!
  const ids = fa.face.cornerIds
  const sides = ids.map((a, i) => {
    const b = ids[(i + 1) % ids.length]
    const street = corner.get(a)!.streets.find((s) => corner.get(b)!.streets.includes(s))!
    return { street, d: distToPoly(at, [xyOf(corner.get(a)!), xyOf(corner.get(b)!)]) }
  }).sort((x, y) => x.d - y.d)
  const name = (sid: string) => streets.find((s) => s.id === sid)?.name ?? sid
  bankFronts.push(`${p.spec.name}: Jr. ${name(sides[0].street)} (a ${Math.round(sides[0].d)} m; la siguiente calle, ${name(sides[1].street)}, a ${Math.round(sides[1].d)} m)`)
  if (sides[0].street !== 'gamarra') doubts.push(`### ${p.spec.name}\n\nSu sede de OSM da a ${name(sides[0].street)}, no a Jr. Gamarra. ¿Cuál es la principal?`)
}

// ── Puntos de referencia ──
interface RefOut { spec: ReferenceSpec; at: LL; points?: LL[]; inside: boolean; source: Source; osmName?: string; wikidata?: string; commons?: string; address?: OsmAddress; shapeKind: ShapeKind }
const refsOut: RefOut[] = []
for (const spec of REFERENCES) {
  if (spec.between) {
    const [a, b] = spec.between.map(xyOf)
    const at = llOf({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
    refsOut.push({ spec, at, inside: false, source: 'confirmado-camila', shapeKind: 'punto' })
    continue
  }
  const e = byKey.get(spec.osm!)
  if (!e) throw new Error(`No se encontró ${spec.name} (${spec.osm}) en OSM`)
  const pieces = (spec.union ?? []).map((k) => {
    const piece = byKey.get(k)
    if (!piece) throw new Error(`No se encontró ${k} (pieza de ${spec.name}) en OSM`)
    return piece
  })
  const shape = pieces.length ? convexHull(pieces.flatMap(allPoints)) : outline(e)
  const center = shape ? centroidOf(shape.map(xyOf)) : xyOf({ lat: e.lat!, lon: e.lon! })
  const tags = { ...(spec.tagsFrom ? byKey.get(spec.tagsFrom)?.tags : {}), ...e.tags }
  refsOut.push({
    spec, at: llOf(center), points: shape ? [...shape, shape[0]].map((p) => ({ lat: round6(p.lat), lon: round6(p.lon) })) : undefined,
    inside: insideOval(center), source: 'osm',
    osmName: e.tags?.name !== spec.name ? e.tags?.name : undefined,
    wikidata: tags.wikidata, commons: tags.wikimedia_commons, shapeKind: !shape ? 'punto' : pieces.length ? 'union' : 'propio',
    address: addressOf(tags),
  })
}

// ── 5b. Reporte de formas (comparadas con la última versión publicada) ──
// Se leen los datos publicados desde Git (en una carpeta temporal) para comparar.
const before = await (async () => {
  const dir = mkdtempSync(join(tmpdir(), 'intramuros-'))
  for (const f of ['types.ts', 'landmarks.ts', 'referencePoints.ts']) {
    writeFileSync(join(dir, f), execSync(`git show ${PUBLISHED}:src/data/${f}`, { encoding: 'utf8' }))
  }
  const lm = await import(pathToFileURL(join(dir, 'landmarks.ts')).href)
  const rp = await import(pathToFileURL(join(dir, 'referencePoints.ts')).href)
  const out = new Map<string, { at: LL; points?: LL[] }>()
  for (const l of lm.landmarks as { id: string; lat: number; lon: number; areaId?: string }[]) {
    const b = (lm.landmarkBuildings as { landmarkId: string; points: LL[] }[]).find((x) => x.landmarkId === l.id)
    const area = mapAreas.find((a) => a.id === (l.areaId ?? l.id))
    out.set(l.id, { at: l, points: b?.points ?? area?.points })
  }
  for (const r of rp.referencePoints as { id: string; lat: number; lon: number; points?: LL[] }[]) out.set(r.id, { at: r, points: r.points })
  return out
})()
const SHAPE_TEXT: Record<ShapeKind, string> = {
  propio: 'polígono propio de OSM', edificio: 'edificio de OSM que contiene su punto', plaza: 'área de la plaza (OSM)',
  union: 'contorno de sus piezas en OSM', punto: 'solo punto',
}
const areaM2 = (pts?: LL[]) => (pts && pts.length > 3 ? areaOf(pts.map(xyOf)) : 0)
const shapeRows = [
  ...placesOut.map((p) => ({ id: p.spec.id, name: p.spec.name, kind: p.shapeKind, at: p.at, points: p.building?.points ?? (p.shapeKind === 'plaza' ? mapAreas.find((a) => a.id === (p.spec.area ?? p.spec.id))?.points : undefined), group: 'Lugar' })),
  ...refsOut.map((r) => ({ id: r.spec.id, name: r.spec.name, kind: r.shapeKind, at: r.at, points: r.points, group: 'Referencia' })),
].map((r) => {
  const old = before.get(r.id)
  const moved = old ? dist(xyOf(old.at), xyOf(r.at)) : undefined
  const [a0, a1] = [areaM2(old?.points), areaM2(r.points)]
  const change = old && a0 && a1 ? (a1 - a0) / a0 : old && !a0 && !a1 ? 0 : undefined
  const flag = !old ? 'nuevo' : (moved ?? 0) > 15 || change === undefined || Math.abs(change) > 0.3 ? '⚠️' : ''
  return { ...r, moved, a0, a1, change, flag }
})
const pct = (x?: number) => (x === undefined ? '—' : `${x > 0 ? '+' : ''}${Math.round(x * 100)} %`)
writeFileSync(SHAPES_REPORT, `# Formas de lugares y puntos de referencia

Archivo generado por \`npm run osm:places\` (scripts/osm-places.ts). Privado: no se publica.
Compara cada forma con la última versión publicada (${PUBLISHED}). ⚠️ = el centro se movió más de 15 m,
el área cambió más de 30 %, o pasó de punto a forma (o al revés). "nuevo" = no estaba antes.

| Tipo | Nombre | Forma ahora | Centro se movió | Área antes → ahora (m²) | Cambio | |
|---|---|---|---|---|---|---|
${shapeRows.map((r) => `| ${r.group} | ${r.name} | ${SHAPE_TEXT[r.kind]} | ${r.moved === undefined ? '—' : `${Math.round(r.moved)} m`} | ${r.a0 ? Math.round(r.a0) : '—'} → ${r.a1 ? Math.round(r.a1) : '—'} | ${pct(r.change)} | ${r.flag} |`).join('\n')}

Solo punto (OSM no tiene su contorno ni un edificio que lo contenga): ${shapeRows.filter((r) => r.kind === 'punto').map((r) => r.name).join(', ') || 'ninguno'}.
`)

// ── 6. Escribir ──────────────────────────────────────────────────
const q = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const list = (xs: string[]) => `[${xs.map(q).join(', ')}]`
const flat = (pts: LL[]) => pts.map((p) => `${round6(p.lat)}, ${round6(p.lon)}`).join(', ')
const card = (x: { wikidata?: string; commons?: string; address?: OsmAddress }) =>
  `${x.wikidata ? ` wikidata: ${q(x.wikidata)},` : ''}${x.commons ? ` commons: ${q(x.commons)},` : ''}` +
  (x.address ? ` osmAddress: { street: ${q(x.address.street)}${x.address.housenumber ? `, housenumber: ${q(x.address.housenumber)}` : ''} },` : '')

writeFileSync(new URL('landmarks.ts', DATA_DIR), `import type { Landmark, LandmarkBuilding, LatLon } from './types.ts'

// Lugares que entran a las preguntas (Fase 4, Paso 3: lista decidida por Camila).
// Archivo GENERADO por scripts/osm-places.ts (npm run osm:places): no editar a mano;
// para cambiar la lista, se cambia el script.
// - lat, lon: posición de OSM (el centro de su edificio o de su plaza). Manda OSM.
// - x, y: esa misma posición llevada a la imagen (dentro de su manzana), solo para comparar.
// - streets: calles que rodean su manzana ("horizontales · verticales", ver src/logic/describe.ts).
// - source 'mapa': OSM no lo tiene; se conserva la posición que tenía desde la imagen
//   (ver referencia/lugares-dudas.md).
// - major: uno de los lugares principales, que se ven con el mapa alejado.
// - wikidata / commons: etiquetas de OSM, para las fichas de la Fase 5.
// - osmAddress: addr:street / addr:housenumber de OSM, tal cual (con sus errores de escritura);
//   la ficha la lleva al nombre de calle de la app (src/logic/placeCard.ts).
// Datos de OSM: © OpenStreetMap contributors (ODbL).
export const landmarks: Landmark[] = [
${placesOut.map((p) => `  { id: ${q(p.spec.id)}, name: ${q(p.spec.name)}, category: ${q(p.spec.category)}, group: 'essential',${p.spec.aliases ? ` aliases: ${list(p.spec.aliases)},` : ''} streets: ${list(p.streets)}, lat: ${p.at.lat}, lon: ${p.at.lon}, x: ${p.x}, y: ${p.y},${p.spec.major ? ' major: true,' : ''}${p.spec.area ? ` areaId: ${q(p.spec.area)},` : ''}${p.spec.osm && p.source === 'osm' ? ` osmId: ${q(p.spec.osm)},` : ''}${p.osmName ? ` osmName: ${q(p.osmName)},` : ''}${card(p)} source: ${q(p.source)} },`).join('\n')}
]

// Puntos en una sola línea para que el archivo sea corto: [lat, lon, lat, lon, ...].
const pts = (flat: number[]): LatLon[] =>
  flat.flatMap((v, i) => (i % 2 === 0 ? [{ lat: v, lon: flat[i + 1] }] : []))

/** Edificio (o terreno) de cada lugar que OSM tiene dibujado (fuente OSM). */
export const landmarkBuildings: LandmarkBuilding[] = [
${placesOut.filter((p) => p.building).map((p) => `  { landmarkId: ${q(p.spec.id)}, osmId: ${q(p.building!.osmId)}, osmName: ${q(p.building!.osmName)}, source: 'osm', points: pts([${flat(p.building!.points)}]) },`).join('\n')}
]
`)

writeFileSync(new URL('referencePoints.ts', DATA_DIR), `import type { LatLon, ReferencePoint } from './types.ts'

// Puntos de referencia (Fase 4, Paso 3): ayudan a orientarse, pero NO entran a las preguntas.
// Se dibujan con su forma y su nombre de OSM, en la capa "Puntos de referencia".
// Archivo GENERADO por scripts/osm-places.ts (npm run osm:places): no editar a mano.
// Datos de OSM: © OpenStreetMap contributors (ODbL).

const pts = (flat: number[]): LatLon[] =>
  flat.flatMap((v, i) => (i % 2 === 0 ? [{ lat: v, lon: flat[i + 1] }] : []))

export const referencePoints: ReferencePoint[] = [
${refsOut.map((r) => `  { id: ${q(r.spec.id)}, name: ${q(r.spec.name)}, kind: ${q(r.spec.kind)},${r.spec.aliases ? ` aliases: ${list(r.spec.aliases)},` : ''} lat: ${r.at.lat}, lon: ${r.at.lon}, inside: ${r.inside},${r.spec.osm ? ` osmId: ${q(r.spec.osm)},` : ''}${r.osmName ? ` osmName: ${q(r.osmName)},` : ''}${card(r)} source: ${q(r.source)},${r.spec.note ? ` note: ${q(r.spec.note)},` : ''}${r.points ? ` points: pts([${flat(r.points)}]),` : ''} },`).join('\n')}
]
`)

// ── 7. Dudas ─────────────────────────────────────────────────────
// Cambios pedidos por Camila respecto de los 39 lugares de la imagen (Fase 4, Paso 3).
const removed = ['Chifa Chung Heng', 'Inversiones Lima', 'Copy Ventas', 'Tiendas Boris', 'Fito Pan', 'Walon']
const toReferences = ['Boulevard', 'El Virrey', 'Plaza Vea', 'Bomberos']
for (const id of ['chifa-chung-heng', 'inversiones-lima', 'copy-ventas', 'tiendas-boris', 'fito-pan', 'walon']) {
  if (PLACES.some((p) => p.id === id)) throw new Error(`${id} se quitó: no debe estar en la lista`)
}
const withWikidata = [...placesOut, ...refsOut].filter((p) => p.wikidata)
writeFileSync(DOUBTS, `# Lugares: dudas (Fase 4, Paso 3)

Archivo generado por \`npm run osm:places\` (scripts/osm-places.ts). Privado: no se publica.
Cada duda tiene el nombre en OSM y su enlace, para revisarla en https://www.openstreetmap.org.

## Lugares que entran a las preguntas

${doubts.join('\n\n')}

## Puntos de referencia

${NOT_IN_OSM_REFERENCES.map((r) => `### ${r.name} (no se dibuja)\n\n${r.text}`).join('\n\n')}

### Baluarte de Don Juan de Herrera y Valverde (se dibuja)

OSM no lo tiene. Se dibuja con la posición que confirmó Camila: en la Av. España, entre la Av. Miraflores
y la calle Minería (el punto medio entre donde cada una llega a la Av. España). No tiene forma: va solo su marca de baluarte.

## Para revisar en el mapa

- Plazuelas Orbegoso y O'Donovan: dibujadas como contexto (con su nombre al acercar); no entran a las preguntas.
  La Plazuela Iquitos (Gamarra con Bolívar) sí entra, con su forma de OSM (https://www.openstreetmap.org/way/111216570).
- Salieron en los Ajustes (Paso 5): Plazuela Pinillos y Local Central de la UNT.
- Baluarte de Bazán: no se dibuja hasta saber su punto exacto.
- Lugares quitados: ${removed.join(', ')}.
- Pasan a ser puntos de referencia (ya no entran a las preguntas): ${toReferences.join(', ')}.
- Bancos: BCP (${osmLink('way/111289592')}), BBVA (${osmLink('node/13403426197')}) e Interbank (${osmLink('way/111289590')}) tienen
  una sola sede dentro del óvalo en OSM. Calle a la que dan: ${bankFronts.join('; ')}. El Banco de la Nación figura en OSM como "Banco de la Nación - Oficina Principal",
  en Jr. Almagro (${osmLink('way/111289591')}): no hay otra sede suya en Jr. Gamarra, así que se queda donde estaba.

## Fase 5: lugares con Wikidata en OSM

${withWikidata.length} de ${placesOut.length + refsOut.length}: ${withWikidata.map((p) => `${p.spec.name} (${p.wikidata})`).join(', ')}.
`)

console.log(`✅ ${placesOut.length} lugares (${placesOut.filter((p) => p.source === 'osm').length} desde OSM) · ${refsOut.length} puntos de referencia`)
console.log(`   Sin ubicar (no entran): ${missingPlaces.join(', ') || 'ninguno'}`)
console.log(`   Quitados: ${removed.join(', ')} · pasan a referencia: ${toReferences.join(', ')}`)
console.log(`   Con wikidata: ${withWikidata.map((p) => p.spec.id).join(', ')}`)
for (const p of placesOut) console.log(`   · ${p.spec.id.padEnd(26)} ${p.source.padEnd(17)} ${p.streets.join(', ')}`)
