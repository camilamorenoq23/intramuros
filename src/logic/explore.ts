import type { EntryPoint, Intersection, Landmark, LandmarkCategory, ReferenceKind, ReferencePoint, RingAccess, Segment, SegmentFlow, Street } from '../data/types.ts'
import type { CityMapModel, Pt } from './cityMap.ts'
import { dist } from './cityMap.ts'
import { aboutMeters } from './accesses.ts'
import { blockSentence, joinAnd, orderBlockStreets } from './describe.ts'

// Lo que muestra el panel de "Explorar" al tocar una calle, un lugar o una esquina.
// Solo datos y textos: nada visual.

export interface ExploreData {
  streets: Street[]
  intersections: Intersection[]
  segments: Segment[]
  landmarks: Landmark[]
  entries: EntryPoint[]
  /** Accesos a la Av. España (Fase 4, Paso 2). */
  accesses?: RingAccess[]
  /** Puntos de referencia (Fase 4, Paso 3): no entran a las preguntas. */
  referencePoints?: ReferencePoint[]
}

/** Lo que se puede tocar (o buscar) en el mapa. */
export type MapTarget =
  | { kind: 'street'; id: string }
  | { kind: 'landmark'; id: string }
  | { kind: 'corner'; id: string }
  | { kind: 'entry'; id: string }
  /** Un acceso a la Av. España (no es portada). */
  | { kind: 'access'; id: string }
  /** Un punto de referencia (estadio, centro comercial, resto de la muralla...). */
  | { kind: 'reference'; id: string }
  /** Una manzana (id de model.blocks). Solo la usan las preguntas; Explorar no la selecciona. */
  | { kind: 'block'; id: string }

// ── Nombres ────────────────────────────────────────────────────────

const AXIS_ORDER: Record<Street['axis'], number> = { vertical: 0, horizontal: 1, ring: 2 }

/** Nombre de una esquina: "Pizarro × Junín" (primero la vertical, luego la horizontal, al final la Av. España). */
export function cornerName(cornerId: string, data: ExploreData): string {
  const corner = data.intersections.find((c) => c.id === cornerId)
  if (!corner) return cornerId
  const byId = new Map(data.streets.map((s) => [s.id, s]))
  return [...corner.streets]
    .sort((a, b) => AXIS_ORDER[byId.get(a)!.axis] - AXIS_ORDER[byId.get(b)!.axis])
    .map((id) => byId.get(id)?.name ?? id)
    .join(' × ')
}

/** Entrada (avenida de afuera) que nace en esta esquina, si hay. */
export function entryAt(cornerId: string, data: ExploreData): EntryPoint | undefined {
  return data.entries.find((e) => e.intersectionId === cornerId)
}

// ── Calles ─────────────────────────────────────────────────────────

/**
 * Cuadras de una calle EN ORDEN, como un recorrido de una punta a la otra.
 * En calles de un solo sentido, el orden es el del tránsito (así están los datos).
 * La Av. España es un anillo: empieza en su primera cuadra.
 */
export function orderedSegments(streetId: string, segments: Segment[]): Segment[] {
  const own = segments.filter((s) => s.streetId === streetId)
  if (own.length === 0) return []
  const arriving = new Set(own.map((s) => s.to))
  const start = own.find((s) => !arriving.has(s.from)) ?? own[0] // anillo: no hay punta
  const next = new Map(own.map((s) => [s.from, s]))
  const result: Segment[] = []
  const used = new Set<string>()
  for (let s: Segment | undefined = start; s && !used.has(s.id); s = next.get(s.to)) {
    used.add(s.id)
    result.push(s)
  }
  return result
}

export interface Crossing {
  cornerId: string
  /** Calle(s) que se cruzan aquí (sin la propia). */
  name: string
  /** Avenida de afuera que nace en esta esquina (solo en la Av. España). */
  entryName?: string
  /** Cómo es la cuadra que va de este cruce al siguiente (el último no tiene). */
  nextFlow?: SegmentFlow
}

export interface FlowRun {
  flow: SegmentFlow
  from: string
  to: string
}

export interface StreetInfo {
  id: string
  name: string
  isRing: boolean
  /** Cruces en orden (en calles de un sentido, en el orden en que se recorre). */
  crossings: Crossing[]
  /** Tramos seguidos con el mismo tipo de tránsito. */
  runs: FlowRun[]
  /** Resumen del sentido, en palabras. */
  directionText: string
  /** Lugares sobre esta calle, en el orden del recorrido. */
  landmarks: { id: string; name: string; category: LandmarkCategory }[]
}

export function streetInfo(streetId: string, data: ExploreData, model: CityMapModel): StreetInfo | null {
  const street = data.streets.find((s) => s.id === streetId)
  if (!street) return null
  const legs = orderedSegments(streetId, data.segments)
  const isRing = street.axis === 'ring'
  const nameOf = new Map(data.streets.map((s) => [s.id, s.name]))
  const cornerById = new Map(data.intersections.map((c) => [c.id, c]))

  const crossingAt = (cornerId: string, nextFlow?: SegmentFlow): Crossing => {
    const others = (cornerById.get(cornerId)?.streets ?? []).filter((id) => id !== streetId)
    return {
      cornerId,
      name: others.map((id) => nameOf.get(id) ?? id).join(' / ') || '—',
      entryName: entryAt(cornerId, data)?.name,
      nextFlow,
    }
  }
  const crossings = legs.map((s) => crossingAt(s.from, s.flow))
  if (legs.length > 0 && !isRing) crossings.push(crossingAt(legs.at(-1)!.to))

  // Tramos con el mismo tipo de tránsito ("de Orbegoso a Estete: peatonal").
  const runs: FlowRun[] = []
  for (let i = 0; i < legs.length; i++) {
    const label = (k: number) => {
      const c = crossings[k % crossings.length]
      return c.entryName ? `${c.name} (${c.entryName})` : c.name
    }
    const last = runs.at(-1)
    if (last && last.flow === legs[i].flow) last.to = label(i + 1)
    else runs.push({ flow: legs[i].flow, from: label(i), to: label(i + 1) })
  }

  // Lugares sobre la calle, ordenados según el recorrido.
  const pathPts = crossings.map((c) => model.corners.find((k) => k.id === c.cornerId)!.at)
  const along = (p: Pt) => positionAlong(p, pathPts)
  const landmarks = model.landmarks
    .filter((l) => data.landmarks.find((x) => x.id === l.id)?.streets.includes(streetId))
    .sort((a, b) => along(a.at) - along(b.at))
    .map((l) => ({ id: l.id, name: l.name, category: l.category }))

  return { id: streetId, name: street.name, isRing, crossings, runs, directionText: directionText(runs, isRing), landmarks }
}

function directionText(runs: FlowRun[], isRing: boolean): string {
  if (isRing) return 'Doble sentido, con dos calzadas separadas por una berma.'
  if (runs.length === 1) {
    const r = runs[0]
    if (r.flow === 'pedestrian') return 'Peatonal en todo su recorrido.'
    if (r.flow === 'twoway') return 'Doble sentido en todo su recorrido.'
    return `Un solo sentido: de ${r.from} hacia ${r.to}.`
  }
  return runs
    .map((r) =>
      r.flow === 'oneway'
        ? `un solo sentido de ${r.from} hacia ${r.to}`
        : r.flow === 'twoway'
          ? `doble sentido entre ${r.from} y ${r.to}`
          : `peatonal de ${r.from} a ${r.to}`,
    )
    .map((t, i) => (i === 0 ? t[0].toUpperCase() + t.slice(1) : t))
    .join('; ')
    .concat('.')
}

/** Distancia recorrida a lo largo de una línea hasta el punto más cercano a p. */
export function positionAlong(p: Pt, line: Pt[]): number {
  let best = Infinity
  let bestS = 0
  let s = 0
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]]
    const len = dist(a, b)
    const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (len * len))) : 0
    const q = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
    if (dist(p, q) < best) {
      best = dist(p, q)
      bestS = s + t * len
    }
    s += len
  }
  return bestS
}

// ── Lugares ────────────────────────────────────────────────────────

export interface LandmarkInfo {
  id: string
  name: string
  category: LandmarkCategory
  /** Calles de su manzana, en el orden "horizontales · verticales". */
  streets: { id: string; name: string }[]
  /** "Junín / Colón · Grau / Ayacucho" */
  blockText: string
  nearestCorner: { id: string; name: string } | null
}

export function landmarkInfo(landmarkId: string, data: ExploreData, model: CityMapModel): LandmarkInfo | null {
  const l = data.landmarks.find((x) => x.id === landmarkId)
  const spot = model.landmarks.find((x) => x.id === landmarkId)
  if (!l || !spot) return null
  const nameOf = new Map(data.streets.map((s) => [s.id, s.name]))
  // Esquina más cercana: entre las de su manzana (o, en una plaza, entre las de sus calles).
  const candidates = spot.cornerIds.length
    ? model.corners.filter((c) => spot.cornerIds.includes(c.id))
    : model.corners.filter((c) => c.streetIds.some((s) => l.streets.includes(s)))
  const nearest = candidates.reduce<(typeof candidates)[number] | null>(
    (m, c) => (!m || dist(c.at, spot.at) < dist(m.at, spot.at) ? c : m),
    null,
  )
  if (l.category === 'walk') {
    // Paseo: su calle y las que lo cortan (por donde sí pasan autos).
    const [own, ...cross] = l.streets
    const [first, last] = [cross[0], cross.at(-1)!].map((id) => nameOf.get(id) ?? id)
    const middle = cross.slice(1, -1).map((id) => nameOf.get(id) ?? id)
    return {
      id: l.id, name: l.name, category: l.category,
      streets: l.streets.map((id) => ({ id, name: nameOf.get(id) ?? id })),
      blockText: `Es el tramo peatonal de ${nameOf.get(own) ?? own}, de ${first} a ${last}.` +
        (middle.length ? ` Lo cruzan ${joinAnd(middle)}, por donde sí pasan autos.` : ''),
      nearestCorner: nearest ? { id: nearest.id, name: cornerName(nearest.id, data) } : null,
    }
  }
  return {
    id: l.id,
    name: l.name,
    category: l.category,
    streets: orderBlockStreets(l.streets, data.streets).map((id) => ({ id, name: nameOf.get(id) ?? id })),
    blockText: blockSentence(l.streets, data.streets),
    nearestCorner: nearest ? { id: nearest.id, name: cornerName(nearest.id, data) } : null,
  }
}

// ── Esquinas ───────────────────────────────────────────────────────

export interface CornerInfo {
  id: string
  name: string
  entryName?: string
  /** Lugares de las manzanas que tocan esta esquina. */
  landmarks: { id: string; name: string; category: LandmarkCategory }[]
}

export function cornerInfo(cornerId: string, data: ExploreData, model: CityMapModel): CornerInfo | null {
  const corner = model.corners.find((c) => c.id === cornerId)
  if (!corner) return null
  const landmarks = model.landmarks
    .filter((l) => l.cornerIds.includes(cornerId))
    .sort((a, b) => dist(a.at, corner.at) - dist(b.at, corner.at))
    .map((l) => ({ id: l.id, name: l.name, category: l.category }))
  return { id: cornerId, name: cornerName(cornerId, data), entryName: entryAt(cornerId, data)?.name, landmarks }
}

// ── Puntos de referencia ───────────────────────────────────────────

export interface ReferenceInfo {
  id: string
  name: string
  kind: ReferenceKind
  /** Qué es y dónde queda, en frases cortas. */
  sentences: string[]
  /** Esquina más cercana (para ir a ella). */
  nearestCorner: { id: string; name: string } | null
}

const WALL_TEXT: Record<Exclude<ReferenceKind, 'building'>, string> = {
  wall: 'Es un tramo que queda de la antigua muralla de Trujillo, construida entre 1687 y 1690.',
  gate: 'Es lo que queda de una de las puertas de la antigua muralla de Trujillo, construida entre 1687 y 1690.',
  bastion: 'Es un baluarte (una punta de defensa) de la antigua muralla de Trujillo, construida entre 1687 y 1690.',
}

/** Panel de un punto de referencia: qué es, dónde queda y que no entra a las preguntas. */
export function referenceInfo(referenceId: string, data: ExploreData, model: CityMapModel): ReferenceInfo | null {
  const ref = model.references.find((r) => r.id === referenceId)
  if (!ref) return null
  const nearest = model.corners.reduce((m, c) => (dist(c.at, ref.at) < dist(m.at, ref.at) ? c : m))
  const sentences: string[] = []
  if (ref.kind !== 'building') sentences.push(WALL_TEXT[ref.kind])
  if (ref.inside) {
    sentences.push(`Está dentro del óvalo, cerca de la esquina ${cornerName(nearest.id, data)} (${aboutMeters(dist(nearest.at, ref.at))}).`)
  } else {
    // Afuera: la portada o el acceso más cercano.
    const gates = [
      ...model.entries.map((e) => ({ name: e.name, at: e.from, what: 'la portada de' })),
      ...model.accesses.map((a) => ({ name: a.name, at: a.from, what: 'el acceso de' })),
    ]
    const gate = gates.reduce((m, g) => (dist(g.at, ref.at) < dist(m.at, ref.at) ? g : m))
    const onRing = dist(nearest.at, ref.at) < 120
    sentences.push(
      onRing
        ? `Está junto a la Av. España, cerca de la esquina ${cornerName(nearest.id, data)} (${aboutMeters(dist(nearest.at, ref.at))}).`
        : `Está afuera del óvalo; lo más cercano es ${gate.what} ${gate.name} (${aboutMeters(dist(gate.at, ref.at))}).`,
    )
  }
  sentences.push('Es un punto de referencia: te ayuda a orientarte, pero no entra en las preguntas.')
  return { id: ref.id, name: ref.name, kind: ref.kind, sentences, nearestCorner: { id: nearest.id, name: cornerName(nearest.id, data) } }
}

