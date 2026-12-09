// Fotos candidatas para las fichas de la Fase 5 (Paso A: proponer; Paso B: preseleccionar).
// Uso: node scripts/commons-photos.ts
//
// Para cada lugar y punto de referencia:
// 1. Su elemento de Wikidata: el que trae OSM (etiqueta wikidata) o, si no hay, el que se llama
//    parecido y está cerca (a menos de 300 m). Se busca con UNA consulta a Wikidata de todo lo
//    que tiene coordenadas a menos de 3 km de la Plaza de Armas. Paso B: un emparejamiento por
//    nombre se ACEPTA solo si el nombre coincide (todas las palabras de uno están en el otro) y
//    está a menos de 50 m; si no, queda "revisar" y sus fotos no se preseleccionan solas.
// 2. Hasta 8 fotos de Wikimedia Commons: la imagen principal de Wikidata (P18), las de su
//    categoría de Commons y, si faltan, fotos sacadas a menos de 60 m cuyo nombre menciona el lugar.
//    Solo licencias libres: CC0, dominio público, CC BY y CC BY-SA (nada "NC" ni "ND").
// Escribe referencia/fotos-candidatas.md (para revisar a ojo) y referencia/fotos/candidatas.json.
// Las respuestas se guardan en referencia/fotos/cache/ (como las de OSM): correrlo de nuevo no
// vuelve a preguntar. APIs públicas y gratuitas, sin claves. User-Agent genérico (sin datos personales).

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { landmarks } from '../src/data/landmarks.ts'
import { referencePoints } from '../src/data/referencePoints.ts'

const ROOT = new URL('../referencia/', import.meta.url)
const CACHE = new URL('fotos/cache/', ROOT)
mkdirSync(CACHE, { recursive: true })
const UA = 'intramuros-scripts/1.0'
const PLAZA = { lat: -8.1118, lon: -79.0287 }

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** GET con caché en disco (la clave es la URL). */
async function getJson(url: string, accept = 'application/json'): Promise<any> {
  const file = new URL(`${createHash('sha1').update(url).digest('hex').slice(0, 20)}.json`, CACHE)
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
  for (let attempt = 1; attempt <= 6; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: accept } })
    if (res.ok) {
      const json = await res.json()
      writeFileSync(file, JSON.stringify(json))
      await wait(1500) // sin apuro: son servidores de una fundación sin fines de lucro
      return json
    }
    // 429 = "demasiadas consultas": se espera lo que pide el servidor (o cada vez más).
    const retryAfter = Number(res.headers.get('retry-after')) || 0
    console.log(`   (${res.status}; espero ${Math.max(retryAfter, 15 * attempt)} s y reintento)`)
    await wait(Math.max(retryAfter, 15 * attempt) * 1000)
  }
  throw new Error(`No se pudo leer ${url}`)
}

// ── 1. Wikidata: todo lo que tiene coordenadas cerca del centro ──
interface WdItem { id: string; labels: string[]; lat: number; lon: number; image?: string; category?: string; description?: string }
const sparql = `
SELECT ?item ?label ?alt ?coord ?image ?cat ?desc WHERE {
  SERVICE wikibase:around {
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:center "Point(${PLAZA.lon} ${PLAZA.lat})"^^geo:wktLiteral ; wikibase:radius "3" .
  }
  OPTIONAL { ?item rdfs:label ?label FILTER(LANG(?label) IN ("es", "en")) }
  OPTIONAL { ?item skos:altLabel ?alt FILTER(LANG(?alt) = "es") }
  OPTIONAL { ?item wdt:P18 ?image }
  OPTIONAL { ?item wdt:P373 ?cat }
  OPTIONAL { ?item schema:description ?desc FILTER(LANG(?desc) = "es") }
}`
const wdRaw = await getJson(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`, 'application/sparql-results+json')
const items = new Map<string, WdItem>()
for (const b of wdRaw.results.bindings) {
  const id = b.item.value.split('/').pop()
  const [lon, lat] = b.coord.value.replace(/^Point\(|\)$/g, '').split(' ').map(Number)
  const it = items.get(id) ?? { id, labels: [], lat, lon }
  for (const k of ['label', 'alt']) if (b[k] && !it.labels.includes(b[k].value)) it.labels.push(b[k].value)
  if (b.image) it.image ??= decodeURIComponent(b.image.value.split('/').pop()).replace(/_/g, ' ')
  if (b.cat) it.category ??= b.cat.value
  if (b.desc) it.description ??= b.desc.value
  items.set(id, it)
}
console.log(`Wikidata: ${items.size} elementos con coordenadas a menos de 3 km.`)

const STOP = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'trujillo', 'peru', 'provincial'])
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const tokens = (s: string) => new Set(plain(s).split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w)))
/** Parecido entre dos nombres (0 a 1): palabras en común sobre el promedio de palabras. */
function likeness(a: string, b: string): number {
  const [x, y] = [tokens(a), tokens(b)]
  if (!x.size || !y.size) return 0
  const common = [...x].filter((w) => y.has(w)).length
  return (2 * common) / (x.size + y.size)
}
const meters = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  Math.hypot((a.lat - b.lat) * 111_320, (a.lon - b.lon) * 111_320 * Math.cos((a.lat * Math.PI) / 180))

// ── 2. Commons ──
interface Photo {
  file: string
  page: string
  thumb: string
  url800: string
  width: number
  height: number
  author: string
  license: string
  licenseUrl?: string
  origin: 'wikidata (P18)' | 'categoría de Commons' | 'foto cercana' | 'OSM (wikimedia_commons)' | 'búsqueda a mano'
}

/**
 * Fotos encontradas A MANO en Commons (no salen de Wikidata ni de la búsqueda cercana). Van al
 * final de la lista, para no cambiar el número de las candidatas que ya se revisaron (C1, C2…).
 */
const EXTRA_FILES: Record<string, string[]> = {
  // Cierre de la Fase 5: las otras eran fachadas sueltas; esta muestra el paseo a lo largo.
  'paseo-peatonal-pizarro': ['File:Jirón Pizarro.jpg'],
}
const FREE = /^(cc0|public domain|pd\b|pd-|cc[ -]by(-sa)?[ -]\d(\.\d)?)/i
const stripHtml = (s: string) => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()

const api = (params: Record<string, string>) =>
  `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`

async function fileInfo(titles: string[]): Promise<Map<string, Omit<Photo, 'origin'>>> {
  const out = new Map<string, Omit<Photo, 'origin'>>()
  for (let i = 0; i < titles.length; i += 40) {
    const j = await getJson(api({ action: 'query', prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '800', titles: titles.slice(i, i + 40).join('|') }))
    for (const p of j.query?.pages ?? []) {
      const ii = p.imageinfo?.[0]
      if (!ii || !/image\/(jpeg|png)/.test(ii.mime)) continue
      const md = ii.extmetadata ?? {}
      const license = md.LicenseShortName?.value ?? ''
      if (!FREE.test(license) || /\b(nc|nd)\b/i.test(license)) continue
      out.set(p.title, {
        file: p.title,
        page: ii.descriptionurl,
        // Wikimedia solo sirve miniaturas de tamaños estándar (330 px sí; 240 px ya no).
        thumb: ii.thumburl.replace(/\/\d+px-/, '/330px-'),
        url800: ii.thumburl,
        width: ii.width,
        height: ii.height,
        author: stripHtml(md.Artist?.value ?? 'Autor desconocido'),
        license,
        licenseUrl: md.LicenseUrl?.value,
      })
    }
  }
  return out
}

async function categoryFiles(category: string): Promise<string[]> {
  const j = await getJson(api({ action: 'query', list: 'categorymembers', cmtitle: `Category:${category.replace(/^Category:/, '')}`, cmtype: 'file', cmlimit: '30' }))
  return (j.query?.categorymembers ?? []).map((m: { title: string }) => m.title)
}

async function nearbyFiles(at: { lat: number; lon: number }, name: string): Promise<string[]> {
  const j = await getJson(api({ action: 'query', list: 'geosearch', gscoord: `${at.lat}|${at.lon}`, gsradius: '60', gsnamespace: '6', gslimit: '50' }))
  const words = [...tokens(name)].filter((w) => !['iglesia', 'casa', 'colegio', 'jr', 'av'].includes(w))
  // Solo las que en su nombre mencionan el lugar (si no, son fotos de cualquier cosa de la cuadra).
  return (j.query?.geosearch ?? []).map((g: { title: string }) => g.title).filter((t: string) => words.some((w) => plain(t).includes(w)))
}

// ── 3. Cada lugar ──
interface Place { id: string; name: string; aliases?: string[]; lat: number; lon: number; wikidata?: string; commons?: string; group: 'lugar' | 'punto de referencia' }
const places: Place[] = [
  ...landmarks.map((l) => ({ ...l, group: 'lugar' as const })),
  ...referencePoints.map((r) => ({ ...r, group: 'punto de referencia' as const })),
]

interface Result {
  place: Place
  wikidata?: { id: string; label: string; how: 'OSM' | 'nombre y cercanía'; distance: number; description?: string; status: 'aceptado' | 'revisar' }
  photos: Photo[]
}
/** ¿El nombre coincide? Todas las palabras importantes de uno están en el otro. */
const sameName = (names: string[], labels: string[]) => names.some((n) => labels.some((l) => {
  const [x, y] = [tokens(n), tokens(l)]
  return (x.size > 0 && [...x].every((w) => y.has(w))) || (y.size > 0 && [...y].every((w) => x.has(w)))
}))
const results: Result[] = []
for (const place of places) {
  let wd: Result['wikidata']
  if (place.wikidata && items.has(place.wikidata)) {
    const it = items.get(place.wikidata)!
    wd = { id: it.id, label: it.labels[0] ?? it.id, how: 'OSM', distance: meters(it, place), description: it.description, status: 'aceptado' }
  } else {
    const names = [place.name, ...(place.aliases ?? [])]
    const scored = [...items.values()]
      .map((it) => ({ it, score: Math.max(...names.flatMap((n) => it.labels.map((l) => likeness(n, l)))), d: meters(it, place) }))
      .filter((x) => x.score >= 0.66 && x.d <= 300)
      .sort((a, b) => b.score - a.score || a.d - b.d)
    if (scored[0]) {
      const ok = sameName(names, scored[0].it.labels) && scored[0].d < 50
      wd = { id: scored[0].it.id, label: scored[0].it.labels[0], how: 'nombre y cercanía', distance: scored[0].d, description: scored[0].it.description, status: ok ? 'aceptado' : 'revisar' }
    }
  }
  const item = wd ? items.get(wd.id) : undefined
  const wanted: { file: string; origin: Photo['origin'] }[] = []
  const add = (file: string, origin: Photo['origin']) => {
    const f = file.startsWith('File:') ? file : `File:${file}`
    if (!wanted.some((w) => w.file === f)) wanted.push({ file: f, origin })
  }
  if (item?.image) add(item.image, 'wikidata (P18)')
  if (place.commons?.startsWith('File:')) add(place.commons, 'OSM (wikimedia_commons)')
  const category = item?.category ?? (place.commons?.startsWith('Category:') ? place.commons : undefined)
  if (category) for (const f of await categoryFiles(category)) add(f, 'categoría de Commons')
  if (wanted.length < 8) for (const f of await nearbyFiles(place, place.name)) add(f, 'foto cercana')
  const info = await fileInfo(wanted.map((w) => w.file))
  // Primero la de Wikidata; después las más grandes y apaisadas (sirven mejor para una ficha).
  const photos = wanted
    .flatMap((w) => (info.has(w.file) ? [{ ...info.get(w.file)!, origin: w.origin }] : []))
    .sort((a, b) => Number(b.origin === 'wikidata (P18)') - Number(a.origin === 'wikidata (P18)') || Number(b.width >= b.height) - Number(a.width >= a.height) || b.width - a.width)
    .slice(0, 8)
  const extra = (EXTRA_FILES[place.id] ?? []).filter((f) => !photos.some((p) => p.file === f))
  if (extra.length) {
    const more = await fileInfo(extra)
    for (const f of extra) if (more.has(f)) photos.push({ ...more.get(f)!, origin: 'búsqueda a mano' })
  }
  results.push({ place, wikidata: wd, photos })
  console.log(`   ${photos.length ? '✓' : '·'} ${place.name}${wd ? ` (${wd.id}, ${wd.how})` : ''}: ${photos.length} foto(s)`)
}

// ── 4. Escribir ──
const withPhoto = results.filter((r) => r.photos.length)
const without = results.filter((r) => !r.photos.length)
writeFileSync(new URL('fotos/candidatas.json', ROOT), JSON.stringify(results, null, 1))
const md = `# Fotos candidatas para las fichas (Fase 5)

Generado por \`node scripts/commons-photos.ts\` (Commons) y \`node scripts/openverse-photos.ts\` (Flickr).
Para revisar, mejor la galería interna \`#revisar-fichas\` (\`npm run dev\`): ahí se ve la foto
preseleccionada de cada lugar y las demás candidatas. Solo fotos de **Wikimedia Commons** con licencia libre (CC0, dominio público,
CC BY o CC BY-SA). Nunca de Google Maps.

- Con al menos una foto libre: **${withPhoto.length} de ${results.length}** (${withPhoto.filter((r) => r.place.group === 'lugar').length} lugares y ${withPhoto.filter((r) => r.place.group !== 'lugar').length} puntos de referencia).
- **Sin foto libre: ${without.length}** — ${without.map((r) => r.place.name).join(', ') || 'ninguno'}.
- Wikidata encontrado: ${results.filter((r) => r.wikidata).length} (${results.filter((r) => r.wikidata?.how === 'OSM').length} desde OSM y ${results.filter((r) => r.wikidata?.how === 'nombre y cercanía').length} por nombre y cercanía). Aceptados: ${results.filter((r) => r.wikidata?.status === 'aceptado').length}. **Para revisar** (nombre distinto o a 50 m o más): ${results.filter((r) => r.wikidata?.status === 'revisar').map((r) => `${r.place.name} (${Math.round(r.wikidata!.distance)} m, "${r.wikidata!.label}")`).join('; ') || 'ninguno'}.

Cómo leer cada foto: miniatura · archivo (enlace a su página en Commons) · autor · licencia · de dónde salió.
"Foto cercana" = sacada a menos de 60 m y con el nombre del lugar en el archivo: revisar con más cuidado.

${results.map((r) => `## ${r.place.name} (${r.place.group})

${r.wikidata ? `Wikidata: [${r.wikidata.id}](https://www.wikidata.org/wiki/${r.wikidata.id}) — "${r.wikidata.label}"${r.wikidata.description ? ` (${r.wikidata.description})` : ''}, ${r.wikidata.how === 'OSM' ? 'etiqueta de OSM' : `por nombre y cercanía (a ${Math.round(r.wikidata.distance)} m)`}: ${r.wikidata.status === 'aceptado' ? 'aceptado' : '**revisar**'}.` : 'Wikidata: no encontrado.'}

${r.photos.length ? r.photos.map((p, i) => `${i + 1}. ![${p.file}](${p.thumb})  \n   [${p.file.replace(/^File:/, '')}](${p.page}) · ${p.author} · ${p.license} · ${p.origin} · ${p.width}×${p.height}`).join('\n') : '**SIN FOTO LIBRE** (en la ficha: recuadro "Foto pendiente").'}
`).join('\n')}`
writeFileSync(new URL('fotos-candidatas.md', ROOT), md)
console.log(`\nCon foto libre: ${withPhoto.length} de ${results.length}. Sin foto: ${without.length}.`)
console.log('Escrito referencia/fotos-candidatas.md y referencia/fotos/candidatas.json')
