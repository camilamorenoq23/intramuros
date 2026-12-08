import { cornerName, type ExploreData, type MapTarget } from './explore.ts'

// Buscador de calles, lugares, entradas y esquinas.
// Funciona aunque se escriba sin tildes, en minúsculas o con abreviaturas:
// "bolivar" encuentra "Bolívar"; "almagro", "D. de Almagro"; "pizarro junin",
// la esquina "Pizarro × Junín".

export interface SearchItem {
  target: MapTarget
  label: string
  /** Qué es: "Calle", "Iglesia", "Esquina"... */
  detail: string
  /** Texto normalizado donde se busca (nombre + sinónimos). */
  haystack: string
}

/** Minúsculas, sin tildes ni puntos, espacios simples: "D. de Almagro" → "d de almagro". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // quita las tildes (quedan como "marcas" aparte al descomponer)
    .toLowerCase()
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Nombres completos o comunes (para que también se encuentren así). */
const ALIASES: Record<string, string[]> = {
  'd-de-almagro': ['Diego de Almagro', 'Almagro'],
  'a-ugarte': ['Alfonso Ugarte', 'Ugarte'],
  'av-espana': ['Avenida España'],
  'catedral-de-trujillo': ['Catedral'],
}

export function buildSearchIndex(data: ExploreData, categoryLabel: (category: string) => string): SearchItem[] {
  const item = (target: MapTarget, label: string, detail: string, extra: string[] = []): SearchItem => ({
    target, label, detail,
    haystack: normalize([label, ...extra, ...(ALIASES[target.id] ?? [])].join(' ')),
  })
  const expand = (name: string) => [name.replace(/^Av\./, 'Avenida'), name.replace(/^Jr\./, 'Jirón')]
  return [
    ...data.streets.map((s) => item({ kind: 'street', id: s.id }, s.name, s.kind === 'pedestrian' ? 'Calle (en parte peatonal)' : 'Calle', expand(s.name))),
    ...data.landmarks.map((l) => item({ kind: 'landmark', id: l.id }, l.name, categoryLabel(l.category), l.aliases)),
    ...(data.referencePoints ?? []).map((r) =>
      item({ kind: 'reference', id: r.id }, r.name, r.kind === 'building' ? 'Punto de referencia' : 'Resto de la muralla', r.aliases),
    ),
    ...data.entries.map((e) => item({ kind: 'entry', id: e.id }, e.name, 'Entrada al óvalo', expand(e.name))),
    ...(data.accesses ?? []).map((a) => item({ kind: 'access', id: a.id }, a.name, 'Acceso a la Av. España', expand(a.name))),
    ...data.intersections.map((c) => item({ kind: 'corner', id: c.id }, cornerName(c.id, data), cornerDetail(c, data))),
  ]
}

/** Para distinguir las dos esquinas con el mismo nombre en la Av. España: su lado (norte, sur...) o su entrada. */
function cornerDetail(corner: ExploreData['intersections'][number], data: ExploreData): string {
  if (!corner.streets.includes('av-espana')) return 'Esquina'
  const entry = data.entries.find((e) => e.intersectionId === corner.id)
  if (entry) return `Esquina · sale ${entry.name}`
  const n = data.intersections.length
  const lat = data.intersections.reduce((s, c) => s + c.lat, 0) / n
  const lon = data.intersections.reduce((s, c) => s + c.lon, 0) / n
  const [dy, dx] = [corner.lat - lat, (corner.lon - lon) * Math.cos((lat * Math.PI) / 180)]
  const side = Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? 'norte' : 'sur') : dx > 0 ? 'este' : 'oeste'
  return `Esquina · lado ${side}`
}

/**
 * Busca: cada palabra escrita tiene que ser el comienzo de alguna palabra del nombre.
 * Orden: primero los que empiezan igual, luego calles y lugares, al final las esquinas.
 */
export function search(index: SearchItem[], query: string, limit = 8): SearchItem[] {
  const q = normalize(query)
  if (!q) return []
  const tokens = q.split(' ')
  const scored: { item: SearchItem; score: number }[] = []
  for (const item of index) {
    const words = item.haystack.split(' ')
    if (!tokens.every((t) => words.some((w) => w.startsWith(t)))) continue
    // Las esquinas solo aparecen si se escribieron dos calles ("pizarro junin").
    if (item.target.kind === 'corner' && tokens.length < 2) continue
    const label = normalize(item.label)
    let score = label === q ? 0 : label.startsWith(q) ? 1 : 2
    if (item.target.kind === 'corner') score += 3
    scored.push({ item, score })
  }
  return scored
    .sort((a, b) => a.score - b.score || a.item.label.localeCompare(b.item.label, 'es'))
    .slice(0, limit)
    .map((s) => s.item)
}
