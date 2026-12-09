import type {
  AreaKind,
  EntryPoint,
  Intersection,
  Landmark,
  LandmarkCategory,
  LatLon,
  MapArea,
  LandmarkBuilding,
  MapLine,
  ReferenceKind,
  ReferencePoint,
  RingAccess,
  Segment,
  SegmentFlow,
  Street,
} from '../data/types.ts'
import { blockAt, findBlocks } from './blocks.ts'
import { portalType, type PortalType } from './portalType.ts'
import { averageLatLon, createLocalProjection } from './projection.ts'

// "Modelo del dibujo" del mapa (Fase 2): todas las formas en METROS sobre un plano,
// con x hacia el este e y hacia el SUR (como una pantalla con el norte arriba).
// Aquí no hay nada visual: solo geometría. El componente CityMap decide colores,
// giro, acercamiento y tamaños en pantalla.

export interface Pt {
  x: number
  y: number
}

/** Anchos en metros (el hueco entre manzanas, con veredas). */
export const WIDTHS = {
  street: 12,
  /** Pizarro peatonal: más ancho que un jirón, para que se note. */
  pedestrian: 16,
  entry: 16,
  /** Una calzada de una calle con dos calzadas (Av. España, Gamarra). */
  carriageway: 7.5,
  /** Vereda entre una calzada y la manzana. */
  sidewalk: 2.5,
  /** Redondeo de las esquinas de las manzanas. */
  blockCorner: 2,
}

export interface StreetShape {
  segmentId: string
  streetId: string
  flow: SegmentFlow
  pedestrian: boolean
  /** Cuadra en sentido de tránsito (de "from" a "to"). */
  points: Pt[]
  width: number
  /** No se dibuja: la cubre una plaza (por ejemplo, Pizarro dentro de la Plazuela El Recreo). */
  hidden: boolean
}

export interface CarriagewayShape {
  id: string
  streetId: string
  /** En sentido del tránsito. */
  points: Pt[]
  closed: boolean
}

export interface BlockShape {
  id: string
  cornerIds: string[]
  /** Contorno ya recortado (deja el ancho de la calle). */
  points: Pt[]
  /** La manzana es una plaza (se pinta como plaza, no como manzana). */
  isSquare: boolean
}

export interface AreaShape {
  id: string
  name?: string
  kind: AreaKind
  points: Pt[]
}

export interface LandmarkSpot {
  id: string
  name: string
  category: LandmarkCategory
  at: Pt
  /** Esquinas de su manzana (del grafo), si está dentro de una. */
  cornerIds: string[]
  /** Forma que se resalta al tocarlo: su manzana o su propia plaza (vacía en un paseo). */
  footprint: Pt[]
  /** Paseo peatonal: su recorrido (de esquina a esquina). Su nombre va sobre los adoquines. */
  path?: Pt[]
  /** Lugar principal (se ve con el mapa alejado). */
  major: boolean
}

/** Punto de referencia (no entra a las preguntas): su forma (si OSM la tiene) y su nombre. */
export interface ReferenceShape {
  id: string
  name: string
  kind: ReferenceKind
  at: Pt
  /** Contorno (abierto); null si no tiene forma (va solo su marca). */
  points: Pt[] | null
  /** ¿Dentro del óvalo? (Los de adentro, solo con el mapa cerca.) */
  inside: boolean
}

/**
 * Desde este acercamiento (píxeles por metro) se ven TODOS los lugares; más lejos,
 * solo los principales, para que el óvalo completo no se llene de íconos.
 * Con el óvalo entero en pantalla la escala va de 0,25 a 0,65; a 0,75 una cuadra
 * mide unos 80 px y los íconos ya caben sin amontonarse.
 */
export const ALL_PLACES_SCALE = 0.75

/** ¿Se dibuja (y se puede tocar) este lugar con este acercamiento? El elegido, siempre. */
export function landmarkVisible(l: LandmarkSpot, scale: number, selectedId?: string): boolean {
  return l.major || scale >= ALL_PLACES_SCALE || l.id === selectedId
}

/** Esquina (cruce) en metros. */
export interface CornerSpot {
  id: string
  at: Pt
  streetIds: string[]
}

export interface EntryShape {
  id: string
  name: string
  from: Pt
  to: Pt
}

/** Portada: además, si es entrada, salida, doble o peatonal (ver portalType.ts). */
export interface PortalShape extends EntryShape {
  type: PortalType
  /** Principal (nombre siempre) o secundaria (nombre al acercar). */
  rank: 'major' | 'minor'
}

/** Acceso a la Av. España (no es portada): dónde la toca y hacia dónde se aleja. */
export interface AccessShape extends EntryShape {
  flow: RingAccess['flow']
}

/** Tramo donde puede ir el nombre de una calle (una cuadra o un arco del anillo). */
export interface LabelCandidate {
  streetId: string
  segmentId: string
  from: string
  to: string
  /** Se puede poner nombre aquí (no en tramos tapados por una plaza). */
  usable: boolean
  points: Pt[]
}

export interface CityMapModel {
  blocks: BlockShape[]
  areas: AreaShape[]
  footways: Pt[][]
  streets: StreetShape[]
  carriageways: CarriagewayShape[]
  /** Cuadras que se dibujan con sus calzadas reales (no como una sola calle). */
  splitSegmentIds: Set<string>
  /** Berma central de la Av. España: entre la calzada exterior y la interior. */
  median: { outer: Pt[]; inner: Pt[] } | null
  entries: PortalShape[]
  /** Accesos a la Av. España (Fase 4, Paso 2): vías que llegan a ella sin seguir al centro. */
  accesses: AccessShape[]
  landmarks: LandmarkSpot[]
  corners: CornerSpot[]
  /** Una línea por cuadra (también las del anillo, por el medio de la avenida). */
  labelCandidates: LabelCandidate[]
  /** Edificios de los lugares, recortados a su manzana. */
  buildings: { landmarkId: string; points: Pt[] }[]
  /** Calles de afuera del óvalo (tenues). */
  contextLines: { rank: 'major' | 'minor'; points: Pt[] }[]
  /** Puntos de referencia (capa propia; no entran a las preguntas). */
  references: ReferenceShape[]
  /** Nombres de plazuelas y parques que no son un "lugar" con ícono. */
  areaLabels: { id: string; name: string; at: Pt }[]
  /** Todos los puntos relevantes (para encuadrar el mapa completo). */
  extent: Pt[]
  /** Solo el óvalo (calzada exterior de la Av. España). */
  ovalExtent: Pt[]
}

export interface CityMapInput {
  streets: Street[]
  intersections: Intersection[]
  segments: Segment[]
  landmarks: Landmark[]
  entries: EntryPoint[]
  accesses?: RingAccess[]
  areas: MapArea[]
  footways: MapLine[]
  carriageways: MapLine[]
  buildings?: LandmarkBuilding[]
  contextLines?: MapLine[]
  references?: ReferencePoint[]
}

export function buildCityMap(data: CityMapInput): CityMapModel {
  const projection = createLocalProjection(averageLatLon(data.intersections))
  const toPlan = (p: LatLon): Pt => {
    const m = projection.toMeters(p)
    return { x: m.x, y: -m.y }
  }
  const node = new Map(data.intersections.map((n) => [n.id, toPlan(n)]))
  const streetById = new Map(data.streets.map((s) => [s.id, s]))
  const isRing = (s: Segment) => streetById.get(s.streetId)?.axis === 'ring'

  // ── Calzadas dobles ────────────────────────────────────────────
  const carriageways: CarriagewayShape[] = data.carriageways.map((c) => {
    const points = c.points.map(toPlan)
    const closed = c.points.length > 2 && dist(points[0], points.at(-1)!) < 0.5
    return { id: c.id, streetId: c.streetId ?? '', points, closed }
  })
  const ringInner = carriageways.find((c) => c.id === 'av-espana-interior')
  const ringOuter = carriageways.find((c) => c.id === 'av-espana-exterior')

  // Cuadras con calzadas propias (Gamarra entre la Av. España y Zepita): se
  // dibujan con sus calzadas reales y su jardín; el hueco entre manzanas es más ancho.
  const splitSegmentIds = new Set<string>()
  const segmentHalfGap = new Map<string, number>()
  for (const s of data.segments) {
    if (isRing(s)) continue
    const own = carriageways.filter((c) => c.streetId === s.streetId && !c.closed)
    if (own.length < 2) continue
    const [a, b] = [node.get(s.from)!, node.get(s.to)!]
    const near = own.filter((c) => c.points.every((p) => distToSegment(p, a, b) < 25))
    if (near.length < 2) continue
    splitSegmentIds.add(s.id)
    // Distancia de cada calzada al eje de la cuadra.
    const offsets = near.map((c) => average(c.points.map((p) => distToSegment(p, a, b))))
    segmentHalfGap.set(s.id, Math.max(...offsets) + WIDTHS.carriageway / 2 + WIDTHS.sidewalk)
  }

  const areas: AreaShape[] = data.areas.map((a) => ({
    id: a.id, name: a.name, kind: a.kind, points: a.points.map(toPlan),
  }))
  const squares = areas.filter((a) => a.kind === 'square')
  // Plazas grandes (no los atrios chicos) que pueden cubrir un tramo peatonal.
  const bigSquares = squares.filter((a) => polygonArea(a.points) > 2000)

  // ── Calles (cuadras) ───────────────────────────────────────────
  const streets: StreetShape[] = data.segments
    .filter((s) => !isRing(s))
    .map((s) => {
      const points = [node.get(s.from)!, node.get(s.to)!]
      const pedestrian = s.flow === 'pedestrian'
      const mid = centroid(points)
      return {
        segmentId: s.id,
        streetId: s.streetId,
        flow: s.flow,
        pedestrian,
        points,
        width: pedestrian ? WIDTHS.pedestrian : WIDTHS.street,
        hidden: pedestrian && bigSquares.some((a) => pointInPolygon(mid, a.points)),
      }
    })

  // ── Manzanas ───────────────────────────────────────────────────
  const ringHalfGap = WIDTHS.carriageway / 2 + WIDTHS.sidewalk
  const segmentBetween = new Map<string, Segment>()
  for (const s of data.segments) {
    segmentBetween.set(`${s.from}|${s.to}`, s)
    segmentBetween.set(`${s.to}|${s.from}`, s)
  }
  const faces = findBlocks(data.intersections, data.segments)

  const blocks: BlockShape[] = []
  const blockOfFace = new Map<string, BlockShape>()
  faces.forEach((face, i) => {
    // Contorno con un "medio ancho de calle" por tramo.
    const outline: Pt[] = []
    const halfGaps: number[] = []
    const ids = face.cornerIds
    ids.forEach((id, k) => {
      const next = ids[(k + 1) % ids.length]
      const seg = segmentBetween.get(`${id}|${next}`)!
      const [a, b] = [node.get(id)!, node.get(next)!]
      if (isRing(seg) && ringInner) {
        // Borde con la Av. España: sigue la curva real de la calzada interior.
        const path = arcBetween(ringInner.points, a, b)
        path.slice(0, -1).forEach((p) => {
          outline.push(p)
          halfGaps.push(ringHalfGap)
        })
      } else {
        const half = segmentHalfGap.get(seg.id) ?? (seg.flow === 'pedestrian' ? WIDTHS.pedestrian : WIDTHS.street) / 2
        outline.push(a)
        halfGaps.push(half)
      }
    })
    const points = insetPolygon(outline, halfGaps.map((h) => h + WIDTHS.blockCorner))
    // Si al dejar el ancho de las calles casi no queda manzana (por ejemplo, el
    // triangulito de Bolognesi × Grau junto a la Av. España), no se dibuja: así
    // no quedan manchas.
    if (points.length < 3 || polygonArea(points) < 80) return
    const center = centroid(points)
    const isSquare = squares.some(
      (sq) => pointInPolygon(center, sq.points) && polygonArea(sq.points) > 0.5 * polygonArea(points),
    )
    const block = { id: `manzana-${i + 1}`, cornerIds: ids, points, isSquare }
    blocks.push(block)
    blockOfFace.set(ids.join(), block)
  })

  // ── Lugares ────────────────────────────────────────────────────
  // Manda OSM (Fase 4, Paso 3): el ícono va en su posición real (lat, lon), que es el
  // centro de su edificio. Su manzana sale de x, y (la misma posición en la imagen).
  const landmarks: LandmarkSpot[] = []
  const usedAreas = new Set<string>()
  for (const l of data.landmarks) {
    if (l.category === 'walk') {
      // Paseo: su recorrido es su tramo peatonal; el punto, la mitad del recorrido.
      const path = walkPath(l.streets[0], data.segments, streets).map((id) => node.get(id)!)
      if (path.length < 2) continue
      landmarks.push({ id: l.id, name: l.name, category: l.category, at: pointAlong(path, 0.5), cornerIds: [], footprint: [], path, major: l.major === true })
      continue
    }
    const areaId = l.areaId ?? l.id
    const ownArea = squares.find((a) => a.id === areaId)
    const face = blockAt(l, faces, data.intersections)
    let at = toPlan(l)
    if (ownArea) {
      usedAreas.add(areaId)
      // En una plaza, el ícono va sobre su pileta o su monumento (si OSM lo tiene).
      const heart = areas.find((a) => a.id.startsWith(`${areaId}-fountain`) || a.id.startsWith(`${areaId}-monument`))
      at = centroid((heart ?? ownArea).points.slice(0, -1))
    }
    const block = face ? blockOfFace.get(face.cornerIds.join()) : undefined
    landmarks.push({
      id: l.id, name: l.name, category: l.category, at,
      cornerIds: face?.cornerIds ?? [],
      footprint: ownArea ? ownArea.points : (block?.points ?? []),
      major: l.major === true,
    })
  }

  // ── Entradas ───────────────────────────────────────────────────
  const entries: PortalShape[] = data.entries.map((e) => ({
    id: e.id,
    name: e.name,
    from: node.get(e.intersectionId)!,
    to: toPlan({ lat: e.outerLat, lon: e.outerLon }),
    type: portalType(e, data.segments),
    rank: e.rank,
  }))

  const accesses: AccessShape[] = (data.accesses ?? []).map((a) => ({
    id: a.id,
    name: a.name,
    from: toPlan(a),
    to: toPlan({ lat: a.outerLat, lon: a.outerLon }),
    flow: a.flow,
  }))

  // ── Dónde pueden ir los nombres ────────────────────────────────
  const labelCandidates: LabelCandidate[] = []
  for (const s of data.segments) {
    if (isRing(s)) {
      if (!ringInner || !ringOuter) continue
      // En el anillo: por el medio de la avenida (entre sus dos calzadas).
      const arc = arcBetween(ringInner.points, node.get(s.from)!, node.get(s.to)!)
      const mid = arc.map((p) => midpointTo(p, ringOuter.points))
      labelCandidates.push({ streetId: s.streetId, segmentId: s.id, from: s.from, to: s.to, usable: true, points: mid })
    } else {
      const usable = !streets.find((x) => x.segmentId === s.id)?.hidden
      labelCandidates.push({ streetId: s.streetId, segmentId: s.id, from: s.from, to: s.to, usable, points: [node.get(s.from)!, node.get(s.to)!] })
    }
  }

  // ── Edificios de los lugares: dentro de su manzana (se recortan al borde) ──
  const buildings: CityMapModel['buildings'] = []
  for (const b of data.buildings ?? []) {
    const l = data.landmarks.find((x) => x.id === b.landmarkId)
    const face = l && blockAt(l, faces, data.intersections)
    const block = face && blockOfFace.get(face.cornerIds.join())
    if (!block) continue
    const shape = b.points.slice(0, -1).map(toPlan)
    const points = clipToConvex(shape, block.points)
    if (points.length >= 3 && polygonArea(points) > 20) buildings.push({ landmarkId: b.landmarkId, points })
  }

  // ── Contexto exterior, puntos de referencia y nombres de plazuelas ──
  const contextLines = (data.contextLines ?? []).map((c) => ({ rank: c.rank ?? 'minor', points: c.points.map(toPlan) }))
  const references: ReferenceShape[] = (data.references ?? []).map((r) => {
    let points = r.points ? r.points.slice(0, -1).map(toPlan) : null
    const at = points ? centroid(points) : toPlan(r)
    // Los de adentro del óvalo se recortan a su manzana (como los edificios de los lugares).
    const block = r.inside && points ? blocks.find((b) => pointInPolygon(at, b.points)) : undefined
    if (block && points) {
      const clipped = clipToConvex(points, block.points)
      points = clipped.length >= 3 ? clipped : points
    }
    return { id: r.id, name: r.name, kind: r.kind, at, points, inside: r.inside }
  })
  const areaLabels = areas
    .filter((a) => (a.kind === 'square' || a.kind === 'park') && a.name && !usedAreas.has(a.id))
    .map((a) => ({ id: a.id, name: a.name!, at: centroid(a.points.slice(0, -1)) }))

  const ovalExtent = ringOuter?.points ?? [...node.values()]
  const extent = [...ovalExtent, ...node.values(), ...entries.map((e) => e.to), ...accesses.map((a) => a.to)]

  return {
    blocks,
    areas,
    footways: data.footways.map((f) => f.points.map(toPlan)),
    streets,
    carriageways,
    splitSegmentIds,
    median: ringInner && ringOuter ? { outer: ringOuter.points, inner: ringInner.points } : null,
    entries,
    accesses,
    landmarks,
    corners: data.intersections.map((n) => ({ id: n.id, at: node.get(n.id)!, streetIds: n.streets })),
    labelCandidates,
    buildings,
    contextLines,
    references,
    areaLabels,
    extent,
    ovalExtent,
  }
}

// ── Geometría ────────────────────────────────────────────────────

/**
 * Esquinas del tramo peatonal de una calle, en orden: sus cuadras peatonales que se
 * dibujan (sin la que queda tapada por una plaza, como la de la Plazuela El Recreo).
 */
export function walkPath(streetId: string, segments: Segment[], shapes: StreetShape[]): string[] {
  const visible = new Set(shapes.filter((s) => s.pedestrian && !s.hidden).map((s) => s.segmentId))
  const own = segments.filter((s) => s.streetId === streetId && s.flow === 'pedestrian' && visible.has(s.id))
  const start = own.find((s) => !own.some((o) => o.to === s.from))
  if (!start) return []
  const path = [start.from]
  for (let s: Segment | undefined = start; s; s = own.find((o) => o.from === path.at(-1))) path.push(s.to)
  return path
}

/** Punto a una fracción t (0 a 1) del largo de una línea. */
export function pointAlong(points: Pt[], t: number): Pt {
  const lengths = points.slice(1).map((p, i) => dist(points[i], p))
  let left = lengths.reduce((a, b) => a + b, 0) * t
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const k = lengths[i] ? Math.min(1, left / lengths[i]) : 0
      return { x: points[i].x + (points[i + 1].x - points[i].x) * k, y: points[i].y + (points[i + 1].y - points[i].y) * k }
    }
    left -= lengths[i]
  }
  return points[0]
}

export function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function average(xs: number[]): number {
  return xs.reduce((s, x) => s + x, 0) / xs.length
}

export function centroid(points: Pt[]): Pt {
  return { x: average(points.map((p) => p.x)), y: average(points.map((p) => p.y)) }
}

/** Área con signo (fórmula del "cordón de zapato"). */
function signedArea(points: Pt[]): number {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const [p, q] = [points[i], points[(i + 1) % points.length]]
    sum += p.x * q.y - q.x * p.y
  }
  return sum / 2
}

export function polygonArea(points: Pt[]): number {
  return Math.abs(signedArea(points))
}

export function pointInPolygon(p: Pt, polygon: Pt[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [a, b] = [polygon[i], polygon[j]]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/**
 * Achica un polígono: mueve cada lado hacia adentro su propia distancia.
 * Se hace "recortando" el polígono con cada lado corrido (sirve para manzanas
 * convexas o casi convexas). Si no queda nada, devuelve [].
 */
export function insetPolygon(points: Pt[], distances: number[]): Pt[] {
  return clipByEdges(points, points, distances)
}

/** Recorta una forma para que quede dentro de un polígono convexo (por ejemplo, un edificio dentro de su manzana). */
export function clipToConvex(subject: Pt[], clipper: Pt[]): Pt[] {
  return clipByEdges(subject, clipper, clipper.map(() => 0))
}

/** Recorta "subject" con cada lado de "edges", corrido hacia adentro su distancia. */
function clipByEdges(subject: Pt[], edges: Pt[], distances: number[]): Pt[] {
  const points = edges
  const sign = signedArea(points) > 0 ? 1 : -1
  let result = subject
  for (let i = 0; i < points.length && result.length > 0; i++) {
    const [a, b] = [points[i], points[(i + 1) % points.length]]
    const len = dist(a, b)
    if (len < 0.5) continue // lados mínimos: su dirección no es confiable
    // Normal hacia adentro.
    const n = { x: (-(b.y - a.y) / len) * sign, y: ((b.x - a.x) / len) * sign }
    const d = distances[i]
    const side = (p: Pt) => n.x * (p.x - a.x) + n.y * (p.y - a.y) - d
    const clipped: Pt[] = []
    for (let k = 0; k < result.length; k++) {
      const [p, q] = [result[k], result[(k + 1) % result.length]]
      const [sp, sq] = [side(p), side(q)]
      if (sp >= 0) clipped.push(p)
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq)
        clipped.push({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) })
      }
    }
    result = clipped
  }
  return result
}

/** Punto más cercano sobre una línea, y su posición (largo recorrido desde el inicio). */
function projectOnPolyline(p: Pt, line: Pt[]): { s: number; point: Pt } {
  let best = Infinity
  let bestS = 0
  let bestPoint = line[0]
  let s = 0
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]]
    const len = dist(a, b)
    const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (len * len))) : 0
    const q = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
    if (dist(p, q) < best) {
      best = dist(p, q)
      bestS = s + t * len
      bestPoint = q
    }
    s += len
  }
  return { s: bestS, point: bestPoint }
}

/**
 * Tramo de un anillo cerrado entre dos puntos, por el camino más corto.
 * Empieza y termina en los puntos del anillo más cercanos a a y b (así el borde
 * nunca "retrocede" si la esquina queda unos metros fuera de la calzada).
 */
export function arcBetween(loop: Pt[], a: Pt, b: Pt): Pt[] {
  const cum = [0]
  for (let i = 0; i + 1 < loop.length; i++) cum.push(cum[i] + dist(loop[i], loop[i + 1]))
  const total = cum.at(-1)!
  const [pa, pb] = [projectOnPolyline(a, loop), projectOnPolyline(b, loop)]
  const [sa, sb] = [pa.s, pb.s]
  const forward = (sb - sa + total) % total
  const goForward = forward <= total / 2
  const span = goForward ? forward : total - forward
  // Distancia recorrida desde a hasta cada vértice del anillo, en el sentido elegido.
  const between = loop
    .slice(0, -1)
    .map((p, i) => ({ p, s: goForward ? (cum[i] - sa + total) % total : (sa - cum[i] + total) % total }))
    .filter((v) => v.s > 0.5 && v.s < span - 0.5)
    .sort((x, y) => x.s - y.s)
    .map((v) => v.p)
  return [pa.point, ...between, pb.point]
}

/** Punto medio entre p y el punto más cercano de otra línea (para ir "por el medio" de la avenida). */
function midpointTo(p: Pt, line: Pt[]): Pt {
  let best = line[0]
  let bestD = Infinity
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]]
    const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len2))
    const q = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
    if (dist(p, q) < bestD) {
      bestD = dist(p, q)
      best = q
    }
  }
  return { x: (p.x + best.x) / 2, y: (p.y + best.y) / 2 }
}

/**
 * "Coordenadas de valor medio": describen un punto dentro de un polígono como
 * una mezcla de sus esquinas. Con los mismos pesos y las esquinas reales, el
 * punto cae en el lugar equivalente de la manzana real.
 */
export function meanValueWeights(p: Pt, polygon: Pt[]): number[] {
  const n = polygon.length
  const v = polygon.map((q) => ({ x: q.x - p.x, y: q.y - p.y }))
  const r = v.map((q) => Math.hypot(q.x, q.y))
  const atCorner = r.findIndex((x) => x < 1e-9)
  if (atCorner >= 0) return polygon.map((_, i) => (i === atCorner ? 1 : 0))
  const tanHalf = v.map((a, i) => {
    const b = v[(i + 1) % n]
    const angle = Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y)
    return Math.tan(angle / 2)
  })
  const w = r.map((ri, i) => (tanHalf[(i - 1 + n) % n] + tanHalf[i]) / ri)
  const sum = w.reduce((s, x) => s + x, 0)
  return w.map((x) => x / sum)
}
