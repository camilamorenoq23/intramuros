import { confirmedAddresses } from '../data/confirmedAddresses.ts'
import type { Street } from '../data/types.ts'
import { dist, type Pt } from './cityMap.ts'
import { andBefore } from './describe.ts'
import { imageDirection } from './graph.ts'
import { DIRECTION_SIDE, RING, towardSide } from './questions/facts.ts'
import type { QuizContext } from './questions/types.ts'

// Cuentas para la FICHA de un lugar (Fase 5): dirección, "entre qué calles" y cómo llegar a pie
// desde la Plaza de Armas. Sin código visual: todo sale de los datos y del grafo.

export const PLAZA_ID = 'plaza-de-armas'

/** Sin tildes y en minúsculas (para comparar nombres escritos de distintas formas). */
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Distancia de edición (para "Fransisco" ≈ "Francisco", "Bolivar" ≈ "Bolívar"). */
function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = keep
    }
  }
  return row[b.length]
}

/**
 * La calle de la app que corresponde a una calle escrita en OSM ("Jirón Fransisco Pizarro" →
 * pizarro). Se compara la última palabra del nombre de la app ("Almagro", "Ugarte", "Martín")
 * con las palabras de OSM, aceptando un error de escritura. null si no es ninguna (afuera del óvalo).
 */
export function streetFromOsm(raw: string, streets: Street[]): Street | null {
  const words = plain(raw).split(/[^a-z0-9]+/).filter(Boolean)
  for (const s of streets) {
    const key = plain(s.name).split(/[^a-z0-9]+/).filter(Boolean).at(-1)!
    if (words.some((w) => w === key || (key.length >= 5 && editDistance(w, key) <= 1))) return s
  }
  return null
}

/** Cómo se escribe una calle en una dirección: "Jr. Pizarro", "Av. España". */
export const addressName = (s: Street) => (s.kind === 'avenue' || /^(av|jr)\./i.test(s.name) ? s.name : `Jr. ${s.name}`)

const streetOf = (ctx: QuizContext, id: string) => ctx.data.streets.find((s) => s.id === id)!
const cornerById = (ctx: QuizContext, id: string) => ctx.model.corners.find((c) => c.id === id)!

/** Distancia de un punto a un tramo. */
function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy })
}

/** Un lado de la manzana: su calle y las dos esquinas que lo limitan. */
export interface BlockSide { streetId: string; corners: [string, string]; distance: number }

/** Los lados de la manzana de un lugar, del más cercano a su posición al más lejano. */
export function blockSides(ctx: QuizContext, landmarkId: string): BlockSide[] {
  const l = ctx.model.landmarks.find((x) => x.id === landmarkId)
  if (!l || l.cornerIds.length < 3) return []
  const ids = l.cornerIds
  return ids
    .map((a, i): BlockSide | null => {
      const b = ids[(i + 1) % ids.length]
      const [ca, cb] = [cornerById(ctx, a), cornerById(ctx, b)]
      const streetId = ca.streetIds.find((s) => cb.streetIds.includes(s))
      return streetId ? { streetId, corners: [a, b], distance: distToSegment(l.at, ca.at, cb.at) } : null
    })
    .filter((s): s is BlockSide => !!s)
    .sort((x, y) => x.distance - y.distance)
}

/** La otra calle de una esquina (la que no es `streetId`). */
const crossStreet = (ctx: QuizContext, cornerId: string, streetId: string): Street | null => {
  const other = cornerById(ctx, cornerId).streetIds.find((s) => s !== streetId)
  return other ? streetOf(ctx, other) : null
}

export interface PlaceAddress {
  /**
   * "Jr. Bolívar 350" o "Jr. Pizarro": SOLO si se sabe por qué calle se entra (addr:* de OSM o
   * confirmada por Camila). null si no se sabe: entonces la ficha dice solo "Entre X e Y".
   */
  street: string | null
  /** "entre Ayacucho y D. de Almagro" (la cuadra de la entrada; si no se sabe, la del lado más cercano). */
  between: string | null
  /** Otras puertas confirmadas: "Jr. Junín 648". */
  also: string[]
  /** De dónde sale: OSM (addr:*), confirmada por Camila o solo la manzana. */
  source: 'osm' | 'confirmada' | 'manzana'
}

/** La calle de la entrada, si se sabe: confirmada por Camila o addr:street de OSM (y es un lado de su manzana). */
export function entranceSide(ctx: QuizContext, placeId: string): { side: BlockSide; number?: string; source: 'osm' | 'confirmada' } | null {
  const sides = blockSides(ctx, placeId)
  const confirmed = confirmedAddresses[placeId]
  const bySide = (streetId?: string) => sides.find((s) => s.streetId === streetId)
  if (confirmed && bySide(confirmed.street)) return { side: bySide(confirmed.street)!, number: confirmed.number, source: 'confirmada' }
  const card = ctx.data.landmarks.find((l) => l.id === placeId)
  const fromOsm = card?.osmAddress ? streetFromOsm(card.osmAddress.street, ctx.data.streets) : null
  if (fromOsm && bySide(fromOsm.id)) return { side: bySide(fromOsm.id)!, number: card?.osmAddress?.housenumber, source: 'osm' }
  return null
}

/** "entre Ayacucho y D. de Almagro": las dos calles que cruzan ese lado, en su orden (de Larco a El Recreo o de Moche a Mansiche). */
function betweenText(ctx: QuizContext, side: BlockSide): string | null {
  const [a, b] = side.corners.map((c) => crossStreet(ctx, c, side.streetId)).sort((x, y) => (x?.order ?? 0) - (y?.order ?? 0))
  return a && b ? `entre ${a.name} ${andBefore(b.name)} ${b.name}` : null
}

/**
 * Dirección de un lugar. La calle (y el número) solo si se sabe por dónde se entra: confirmada por
 * Camila o addr:* de OSM. Si no, solo "entre X e Y" (las calles que cruzan el lado de su manzana
 * más cercano a su posición: eso vale para toda la manzana, sin adivinar la calle).
 */
export function placeAddress(ctx: QuizContext, landmarkId: string): PlaceAddress | null {
  // Las plazas y el paseo no tienen "una" calle: su ficha nombra todas las de su manzana.
  const category = ctx.data.landmarks.find((l) => l.id === landmarkId)?.category
  if (category === 'square' || category === 'walk') return null
  const sides = blockSides(ctx, landmarkId)
  if (!sides.length) return null
  const entrance = entranceSide(ctx, landmarkId)
  if (!entrance) return { street: null, between: betweenText(ctx, sides[0]), also: [], source: 'manzana' }
  const name = addressName(streetOf(ctx, entrance.side.streetId))
  const also = (confirmedAddresses[landmarkId]?.also ?? []).map((a) => `${addressName(streetOf(ctx, a.street))}${a.number ? ` ${a.number}` : ''}`)
  return {
    street: `${name}${entrance.number ? ` ${entrance.number}` : ''}`,
    between: betweenText(ctx, entrance.side),
    also,
    source: entrance.source,
  }
}

/** Un tramo del camino: varias cuadras seguidas por la misma calle (0,5 = media cuadra). */
export interface WalkLeg { streetId: string; blocks: number; toward: string }

export interface Walk {
  legs: WalkLeg[]
  /** Esquina donde termina el camino (en la manzana del lugar), o la última antes de la puerta. */
  endCorner: string
  /** Esquinas compartidas con la plaza: 2 = frente a ella; 1 = en diagonal. */
  sharedWithPlaza: number
  /** ¿Se sabe por qué calle se entra? Entonces el camino termina EN LA PUERTA (media cuadra por esa calle). */
  toDoor: boolean
  /** La puerta da a la Plaza de Armas (o, sin puerta conocida, su manzana está frente a ella). */
  facesPlaza: boolean
}

const DOOR = '__puerta'

/**
 * Camino A PIE desde la Plaza de Armas hasta un lugar (a pie se puede ir en cualquier sentido).
 * Busca el de menos cuadras y, entre esos, el de menos vueltas (prefiere no usar la Av. España).
 * Si se sabe por qué calle se entra (dirección de OSM o confirmada), el camino termina en la
 * puerta: llega a una esquina de ESE lado y sigue media cuadra por esa calle (Fase 5, Paso B).
 * Si no, termina en una esquina del lado más cercano a su posición, si se puede.
 */
export function walkFromPlaza(ctx: QuizContext, landmarkId: string): Walk | null {
  const plaza = ctx.model.landmarks.find((l) => l.id === PLAZA_ID)
  const place = ctx.model.landmarks.find((l) => l.id === landmarkId)
  if (!plaza || !place || !place.cornerIds.length) return null
  const shared = place.cornerIds.filter((c) => plaza.cornerIds.includes(c)).length
  const category = ctx.data.landmarks.find((l) => l.id === landmarkId)?.category
  const door = category === 'square' || category === 'walk' ? null : entranceSide(ctx, landmarkId)?.side ?? null
  const front = new Set(blockSides(ctx, landmarkId)[0]?.corners ?? [])
  const adj = new Map<string, { to: string; streetId: string; length: number }[]>()
  const link = (a: string, b: string, streetId: string, length = 1) => adj.set(a, [...(adj.get(a) ?? []), { to: b, streetId, length }])
  for (const s of ctx.data.segments) {
    link(s.from, s.to, s.streetId)
    link(s.to, s.from, s.streetId)
  }
  // La puerta: un punto a media cuadra de las dos esquinas de su lado.
  if (door) for (const c of door.corners) link(c, DOOR, door.streetId, 0.5)
  const facesPlaza = door ? door.corners.every((c) => plaza.cornerIds.includes(c)) : shared >= 2
  // Dijkstra sobre (esquina, calle por la que se llegó): 1 por cuadra, 0,4 por vuelta, 0,5 extra en la Av. España.
  type State = { corner: string; streetId: string | null; cost: number; prev: State | null }
  const best = new Map<string, number>()
  const queue: State[] = plaza.cornerIds.map((c) => ({ corner: c, streetId: null, cost: 0, prev: null }))
  const targets = new Set(door ? [DOOR] : place.cornerIds)
  // Sin puerta conocida, llegar a una esquina del lado donde está el lugar vale un poco más.
  const score = (st: State) => st.cost + (door || front.has(st.corner) ? 0 : 0.3)
  let done: State | null = null
  while (queue.length) {
    queue.sort((x, y) => x.cost - y.cost)
    const cur = queue.shift()!
    if (done && cur.cost > done.cost + 0.3) break
    const key = `${cur.corner}|${cur.streetId}`
    if (best.has(key) && best.get(key)! <= cur.cost) continue
    best.set(key, cur.cost)
    if (targets.has(cur.corner)) {
      if (!done || score(cur) < score(done)) done = cur
      continue
    }
    for (const n of adj.get(cur.corner) ?? []) {
      const turn = cur.streetId && cur.streetId !== n.streetId ? 0.4 : 0
      const ring = n.streetId === RING ? 0.5 * n.length : 0
      queue.push({ corner: n.to, streetId: n.streetId, cost: cur.cost + n.length + turn + ring, prev: cur })
    }
  }
  if (!done) return null
  // Se reconstruye el camino y se agrupa por calle.
  const steps: { from: string; to: string; streetId: string }[] = []
  for (let s: State | null = done; s?.prev; s = s.prev) steps.unshift({ from: s.prev.corner, to: s.corner, streetId: s.streetId! })
  const legs: WalkLeg[] = []
  for (const st of steps) {
    // La media cuadra hasta la puerta va hacia la otra esquina de ese lado.
    const to = st.to === DOOR ? door!.corners.find((c) => c !== st.from)! : st.to
    const a = ctx.data.intersections.find((i) => i.id === st.from)!
    const b = ctx.data.intersections.find((i) => i.id === to)!
    const toward = st.streetId === RING ? '' : towardSide(DIRECTION_SIDE[imageDirection(a, b)])
    const blocks = st.to === DOOR ? 0.5 : 1
    const last = legs.at(-1)
    if (last && last.streetId === st.streetId && last.toward === toward) last.blocks += blocks
    else legs.push({ streetId: st.streetId, blocks, toward })
  }
  const endCorner = done.corner === DOOR ? steps.at(-1)!.from : done.corner
  return { legs, endCorner, sharedWithPlaza: shared, toDoor: !!door, facesPlaza }
}

/** "2 cuadras", "media cuadra", "1 cuadra y media" (después del primer tramo, "y 1 por…"). */
function blocksText(n: number, first: boolean): string {
  const whole = Math.floor(n)
  const half = n !== whole
  if (!whole) return 'media cuadra'
  const unit = whole === 1 ? 'cuadra' : 'cuadras'
  if (half) return `${whole} ${unit} y media`
  return first ? `${whole} ${unit}` : `${whole}`
}

/** "2 cuadras por Pizarro hacia el lado de El Recreo y 1 por Gamarra hacia el lado de Mansiche." */
export function walkText(ctx: QuizContext, landmarkId: string): string | null {
  if (landmarkId === PLAZA_ID) return null
  const walk = walkFromPlaza(ctx, landmarkId)
  if (!walk) return null
  if (walk.facesPlaza) return 'Está frente a la Plaza de Armas.'
  if (!walk.toDoor && walk.sharedWithPlaza === 1) return 'Está en diagonal a la Plaza de Armas (cruzando una esquina).'
  const parts = walk.legs.map((l, i) => {
    const name = streetOf(ctx, l.streetId).name
    return `${blocksText(l.blocks, i === 0)} por ${name}${l.toward ? ` ${l.toward}` : ''}`
  })
  const joined = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}`
  return `Desde la Plaza de Armas: ${joined}${walk.toDoor ? ', hasta la puerta' : ''}.`
}
