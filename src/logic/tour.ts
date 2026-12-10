import type { Pt } from './cityMap.ts'
import { imageDirection } from './graph.ts'
import type { LessonQuestion } from './lessons.ts'
import { generateMatching } from './lessonQuestions.ts'
import { blockSides, PLAZA_ID, tourDoors, walkSearch, type Door, type WalkStart, type WalkStep } from './placeCard.ts'
import { normalizeDeg, sideOf, type Side } from './perspective.ts'
import { placePhoto } from './placePhotos.ts'
import { DIRECTION_SIDE, RING, canDriveFrom, placeInPhrase, segmentBetween, towardSide } from './questions/facts.ts'
import { createRng } from './questions/random.ts'
import type { Question, QuizContext } from './questions/types.ts'

// RECORRIDO GUIADO (Fase 6, Paso A: propuesta B, "Un paseo desde tu lugar").
// Sin código visual: arma el paseo a pie, sus frases y sus mini preguntas a partir de los datos.
//
// Cómo se arma, en 4 pasos:
// 1. SALIDA Y LLEGADA: sale del lugar conocido más lejano a la Plaza de Armas y termina SIEMPRE en
//    la Plaza (Paso B). Si no conoce ninguno, sale de la Plaza y vuelve a ella.
// 2. PARADAS: los otros lugares que conoce y, hasta completar 6, lugares famosos: cada vez el que
//    menos alarga el paseo ("inserción más barata"), con ventaja para los más conocidos y sin
//    paradas pegadas (cada tramo nuevo de al menos 1 cuadra).
// 3. TRAMOS: entre parada y parada, el camino a pie más corto por el grafo de esquinas
//    (walkSearch, el mismo de "Cómo llegar"); si el lugar tiene varias puertas, llega a la más
//    cercana. Cada tramo se parte por calle: dónde doblas y hacia qué lado del óvalo sigues.
// 4. FRASES: el mapa gira para que siempre avances hacia arriba (como un GPS), así que izquierda
//    y derecha se calculan según la dirección en que caminas: con el producto cruz (sideOf).

/** Los 12 lugares de "¿Qué lugares conoces?": los más reconocibles, todos con foto confirmada. */
export const TOUR_GRID = [
  'plaza-de-armas',
  'catedral-de-trujillo',
  'plazuela-el-recreo',
  'paseo-peatonal-pizarro',
  'municipalidad',
  'casa-urquiaga',
  'casa-de-la-emancipacion',
  'palacio-iturregui',
  'iglesia-la-merced',
  'iglesia-santo-domingo',
  'teatro-municipal',
  'paraninfo-unt',
]

/** Cuántas paradas (contando el punto de partida). */
export const TOUR_SIZE = { min: 5, target: 6, max: 7 }
/** Una mini pregunta cada tantos tramos. */
export const QUESTION_EVERY = 2
/** Un tramo nuevo tiene al menos esta distancia (en cuadras, con las vueltas). */
const MIN_LEG = 1
/** Una parada nueva queda al menos a esta distancia de todas las demás (en cuadras, con las vueltas). */
const MIN_GAP = 1.5
/** El paseo no pasa de este largo (en cuadras, con las vueltas): unos 15 a 20 minutos a pie. */
const MAX_BLOCKS = 12
/** Hasta cuántas cuadras de "suerte" puede sumar o restar el azar fijo al elegir una parada nueva. */
const LUCK_BLOCKS = 1.5

/** Si sales a menos de esto de la Plaza (en cuadras), el sector del paseo lo elige la semilla. */
const NEAR_PLAZA = 3
/** Cuánto cuesta (en cuadras) una parada en el lado opuesto al sector del paseo. */
const SECTOR_BLOCKS = 4

/** Semilla del paseo, a partir de los lugares que conoces (los mismos lugares dan el mismo paseo). */
export function tourSeed(known: string[]): number {
  let h = 7
  for (const ch of [...known].sort().join('|')) h = (h * 31 + ch.charCodeAt(0)) % 1_000_003
  return h
}

/** Dónde estás parada: en una puerta del lugar o, si no se sabe por dónde se entra, en una esquina. */
interface Spot { placeId: string; door: Door | null; corner: string | null }

/** Un movimiento: una cuadra (o media, desde o hasta una puerta) por una calle. */
interface Move { from: Pt; to: Pt; streetId: string; blocks: number; corners: [string, string] | null; dirFrom: string; dirTo: string }

/** Un tramo por UNA calle, sin doblar. */
export interface TourRun {
  streetId: string
  blocks: number
  /** "hacia el lado de El Recreo" ('' en la Av. España, que da la vuelta). */
  toward: string
  /** Al empezar este tramo: doblas a la izquierda, a la derecha o sigues de frente (null en el primero). */
  turn: Side | 'straight' | null
  /** Hacia dónde caminas (en el plano del mapa: x al este, y al sur). */
  heading: Pt
  /** Giro del mapa para que avances hacia arriba de la pantalla (como un GPS). */
  rotation: number
  /** Los puntos del tramo (para dibujarlo). */
  path: Pt[]
  /** Lugares que te quedan a un lado (o delante) al pasar (`block`: la cuadra, "calle|esquinaA|esquinaB"). */
  mentions: { id: string; side: Where; block: string }[]
  /** La primera cuadra entera del tramo (para el dato de los autos). */
  block?: [string, string]
  // ── Lo que se ve en la pantalla de este tramo (un tramo por pantalla, como un GPS) ──
  /** Qué haces: "Por Colón", "Dobla a la izquierda por Independencia". */
  lead: string
  /** Hacia dónde y cuánto: "hacia el lado de Mansiche · 1 cuadra". */
  detail: string
  /** Qué ves al pasar: "a tu derecha: Coliseo Inca" ('' si nada). */
  seen: string
  /** Todo junto, en una línea: "Por Colón hacia el lado de Mansiche · 1 cuadra · a tu derecha: Coliseo Inca". */
  text: string
  /** Dato de los autos, corto (va en una etiqueta): "En auto: hacia el lado de Larco, como caminas". */
  traffic: string | null
}

export interface TourLeg {
  from: string
  to: string
  runs: TourRun[]
  blocks: number
  /** Al llegar: de qué lado te queda la puerta (o el lugar), o si lo tienes delante. */
  arrival: { side: Where; door: Door | null }
  /** La frase de llegada: "Llegaste a la Catedral: su puerta queda a tu derecha". */
  arrivalText: string
  /** Todo lo del tramo en orden (para el documento de ejemplos): cada calle, su dato de autos y la llegada. */
  sentences: string[]
}

export interface Tour {
  known: string[]
  stops: string[]
  legs: TourLeg[]
  /** Después de qué tramos (1, 2, 3…) va una mini pregunta. */
  questionAfter: number[]
  /** Calles caminadas y lugares vistos (al terminar quedan como "vistos" en el progreso). */
  streets: string[]
  places: string[]
}

// ── Ayudas ──────────────────────────────────────────────────────────

const cornerPt = (ctx: QuizContext, id: string): Pt => ctx.model.corners.find((c) => c.id === id)!.at
const placePt = (ctx: QuizContext, id: string): Pt => ctx.model.landmarks.find((l) => l.id === id)!.at
const nameOf = (ctx: QuizContext, id: string) => ctx.data.landmarks.find((l) => l.id === id)!.name
const streetName = (ctx: QuizContext, id: string) => ctx.data.streets.find((s) => s.id === id)!.name
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const unit = (a: Pt, b: Pt): Pt => {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  return { x: (b.x - a.x) / len, y: (b.y - a.y) / len }
}
const SIDE_WORD: Record<Side, string> = { left: 'izquierda', right: 'derecha' }

/** Dónde te queda algo mientras caminas: a un lado o delante ("frente a ti"). */
export type Where = Side | 'ahead'
/** Hasta cuántos grados de tu dirección algo cuenta como "frente a ti". */
export const AHEAD_DEGREES = 35

/**
 * Dónde queda `p` para alguien parado en `at` que camina hacia `heading`: delante (a no más de
 * AHEAD_DEGREES de su dirección; por ejemplo, El Recreo al final de Pizarro), a su izquierda o a
 * su derecha.
 */
export function relativeSide(at: Pt, heading: Pt, p: Pt): Where {
  const v = { x: p.x - at.x, y: p.y - at.y }
  const forward = v.x * heading.x + v.y * heading.y
  const lateral = Math.abs(heading.x * v.y - heading.y * v.x)
  if (forward > 0 && (Math.atan2(lateral, forward) * 180) / Math.PI <= AHEAD_DEGREES) return 'ahead'
  return sideOf(at, heading, p)
}

/** "a tu izquierda", "a tu derecha", "frente a ti". */
export const whereText = (w: Where) => (w === 'ahead' ? 'frente a ti' : `a tu ${SIDE_WORD[w]}`)
/** "a la Catedral", "al Teatro Municipal". */
const toPlace = (name: string) => placeInPhrase(name).replace(/^el /, 'al ').replace(/^(?!al )/, 'a ')

/** Giro del mapa que pone "heading" hacia arriba de la pantalla (lo contrario de screenUp). */
export function headingRotation(heading: Pt): number {
  return normalizeDeg((-Math.atan2(heading.x, -heading.y) * 180) / Math.PI)
}

/** "hacia el lado de El Recreo": hacia qué lado del óvalo vas de la esquina a a la b (por sus posiciones en la imagen). */
function towardOf(ctx: QuizContext, streetId: string, a: string, b: string): string {
  if (streetId === RING) return ''
  const [ia, ib] = [a, b].map((id) => ctx.data.intersections.find((i) => i.id === id)!)
  return towardSide(DIRECTION_SIDE[imageDirection(ia, ib)])
}

/** "media cuadra", "1 cuadra", "1 cuadra y media", "3 cuadras". */
export function blocksPhrase(n: number): string {
  const whole = Math.floor(n)
  const half = n - whole >= 0.5
  if (!whole) return 'media cuadra'
  return `${whole} ${whole === 1 ? 'cuadra' : 'cuadras'}${half ? ' y media' : ''}`
}

/**
 * Las esquinas de una parada: las de su manzana o, si es un paseo (el Paseo Peatonal Pizarro, que
 * no tiene manzana propia), las de su calle con las calles que lo cortan.
 */
export function stopCorners(ctx: QuizContext, placeId: string): string[] {
  const own = ctx.model.landmarks.find((l) => l.id === placeId)?.cornerIds ?? []
  if (own.length) return own
  const l = ctx.data.landmarks.find((x) => x.id === placeId)
  if (l?.category !== 'walk') return []
  const [main, ...cuts] = l.streets
  return ctx.data.intersections.filter((i) => i.streets.includes(main) && cuts.some((c) => i.streets.includes(c))).map((i) => i.id)
}

/** Comercios conocidos: se nombran al pasar solo si en esa cuadra no hay un lugar histórico o institucional. */
const COMMERCIAL_CATEGORIES = new Set(['shop', 'bank'])
const COMMERCIAL_IDS = new Set(['cineplanet', 'hotel-costa-del-sol'])
export const isCommercial = (ctx: QuizContext, id: string) =>
  COMMERCIAL_IDS.has(id) || COMMERCIAL_CATEGORIES.has(ctx.data.landmarks.find((l) => l.id === id)?.category ?? '')

const isWalk = (ctx: QuizContext, id: string) => ctx.data.landmarks.find((l) => l.id === id)?.category === 'walk'
const search = (ctx: QuizContext, to: string, starts: WalkStart[]) => walkSearch(ctx, to, starts, isWalk(ctx, to) ? stopCorners(ctx, to) : undefined, tourDoors)

/** Desde dónde puede salir alguien que está en un lugar (para planear): sus puertas o sus esquinas. */
function placeStarts(ctx: QuizContext, placeId: string): WalkStart[] {
  const doors = tourDoors(ctx, placeId)
  if (doors.length) return doors.flatMap((d) => d.side.corners.map((corner) => ({ corner, cost: 0.5, streetId: d.side.streetId })))
  return stopCorners(ctx, placeId).map((corner) => ({ corner }))
}

const spotStarts = (spot: Spot): WalkStart[] =>
  spot.door ? spot.door.side.corners.map((corner) => ({ corner, cost: 0.5, streetId: spot.door!.side.streetId })) : [{ corner: spot.corner! }]

/** Lugares de cada lado de cuadra: "calle|esquinaA|esquinaB" → ids. */
function placesBySide(ctx: QuizContext): Map<string, string[]> {
  const map = new Map<string, string[]>()
  for (const l of ctx.data.landmarks) {
    for (const s of blockSides(ctx, l.id)) {
      const key = `${s.streetId}|${[...s.corners].sort().join('|')}`
      map.set(key, [...(map.get(key) ?? []), l.id])
    }
  }
  return map
}

// ── 1 y 2: las paradas ──────────────────────────────────────────────

/**
 * Los lugares más conocidos, en orden: primero los 12 de "¿Qué lugares conoces?" y después las
 * iglesias y casonas con foto. Como paradas nuevas se prefieren los primeros de la lista.
 */
export function famousPlaces(ctx: QuizContext): string[] {
  const withPhoto = (id: string) => !!placePhoto(id, ctx.data.landmarks.find((l) => l.id === id))
  const heritage = ctx.data.landmarks.filter((l) => (l.category === 'church' || l.category === 'casona') && withPhoto(l.id)).map((l) => l.id)
  const rest = ctx.data.landmarks.filter((l) => withPhoto(l.id) && !isCommercial(ctx, l.id)).map((l) => l.id)
  return [...new Set([...TOUR_GRID, ...heritage, ...rest])]
}

/** Cuánto "cuesta" (en cuadras) elegir un lugar menos conocido: un lugar del puesto 10 vale 2 cuadras más que el primero. */
const FAME_STEP = 0.15

/**
 * Las paradas del paseo, en orden. Empieza en el lugar conocido más lejano a la Plaza de Armas y
 * TERMINA SIEMPRE en la Plaza (si no conoces ninguno, sale de la Plaza y vuelve a ella). Pasa por los
 * otros lugares que conoces y completa con lugares famosos, eligiendo cada vez el que menos alarga
 * el paseo, con ventaja para los más conocidos. Como el paseo sale de tu lugar y va hacia la Plaza,
 * las paradas cambian según dónde empiezas.
 */
export function planStops(ctx: QuizContext, known: string[], seed = tourSeed(known)): string[] {
  const valid = known.filter((id, i) => known.indexOf(id) === i && stopCorners(ctx, id).length > 0)
  const memo = new Map<string, number>()
  const cost = (a: string, b: string): number => {
    const key = `${a}>${b}`
    if (!memo.has(key)) memo.set(key, a === b ? 0 : search(ctx, b, placeStarts(ctx, a))?.cost ?? Infinity)
    return memo.get(key)!
  }
  // 1. Punto de partida (el conocido más lejano a la Plaza) y llegada (la Plaza).
  const start = valid.length ? [...valid].sort((a, b) => cost(PLAZA_ID, b) - cost(PLAZA_ID, a))[0] : PLAZA_ID
  const stops = [start, PLAZA_ID]
  /** Mete `id` donde menos alarga el paseo (entre la salida y la Plaza). */
  const bestInsertion = (id: string, minLeg: number) => {
    let best: { at: number; extra: number } | null = null
    for (let at = 1; at < stops.length; at++) {
      const [prev, next] = [stops[at - 1], stops[at]]
      const [toIt, fromIt] = [cost(prev, id), cost(id, next)]
      if (toIt < minLeg || fromIt < minLeg) continue
      const extra = toIt + fromIt - cost(prev, next)
      if (!best || extra < best.extra - 1e-9) best = { at, extra }
    }
    return best
  }
  // 2. Los otros lugares que conoces, del más lejano al más cercano a la Plaza, cada uno donde menos alarga.
  const rest = valid.filter((id) => id !== start && id !== PLAZA_ID).sort((a, b) => cost(PLAZA_ID, b) - cost(PLAZA_ID, a))
  for (const id of rest.slice(0, TOUR_SIZE.max - 2)) {
    const at = bestInsertion(id, 0)
    if (at) stops.splice(at.at, 0, id)
  }
  // 3. Relleno con lugares famosos: el que menos alarga, con ventaja para los más conocidos.
  const famous = famousPlaces(ctx)
  // Un poco de azar FIJO (sale de la semilla): dos personas con lugares distintos reciben paradas
  // distintas, y "Hacer otro paseo" (otra semilla) da otro paseo.
  const rng = createRng(seed)
  const luck = new Map(famous.map((id) => [id, rng.next() * LUCK_BLOCKS]))
  // Cada paseo recorre un SECTOR del centro: el de tu lugar de partida (visto desde la Plaza) o, si
  // empiezas en la Plaza o muy cerca, uno que elige la semilla. Lo que queda lejos de ese sector cuesta más.
  const plaza = placePt(ctx, PLAZA_ID)
  const angleOf = (id: string) => {
    const p = placePt(ctx, id)
    return Math.atan2(p.y - plaza.y, p.x - plaza.x)
  }
  const sector = cost(start, PLAZA_ID) >= NEAR_PLAZA ? angleOf(start) : rng.next() * 2 * Math.PI
  const length = () => stops.slice(1).reduce((sum, id, i) => sum + cost(stops[i], id), 0)
  while (stops.length < TOUR_SIZE.target) {
    let pick: { id: string; at: number; score: number } | null = null
    famous.forEach((id, rank) => {
      if (stops.includes(id)) return
      // Separada de TODAS las paradas (no solo de las vecinas): así el paseo se reparte por el centro.
      if (stops.some((other) => Math.min(cost(other, id), cost(id, other)) < MIN_GAP)) return
      const at = bestInsertion(id, MIN_LEG)
      if (!at || length() + at.extra > MAX_BLOCKS) return
      const offSector = (1 - Math.cos(angleOf(id) - sector)) / 2 // 0 en el sector, 1 en el lado opuesto
      const score = at.extra + FAME_STEP * rank + luck.get(id)! + SECTOR_BLOCKS * offSector
      if (!pick || score < pick.score - 1e-9) pick = { id, at: at.at, score }
    })
    if (!pick) break
    const chosen: { id: string; at: number } = pick
    stops.splice(chosen.at, 0, chosen.id)
  }
  return stops
}

// ── 3 y 4: los tramos y sus frases ──────────────────────────────────

/** Los movimientos de un tramo: la media cuadra desde la puerta (si sales de una) y cada paso. */
function movesOf(ctx: QuizContext, spot: Spot, steps: WalkStep[], endCorner: string): Move[] {
  const moves: Move[] = []
  // Desde una puerta: la media cuadra hasta la esquina (aunque ahí mismo termine el tramo, como de
  // la Catedral a la Plaza de Armas, que está cruzando la calle).
  if (spot.door && (steps.length || spot.door.side.corners.includes(endCorner))) {
    const first = steps[0]?.from ?? endCorner
    const other = spot.door.side.corners.find((c) => c !== first)!
    moves.push({
      from: mid(cornerPt(ctx, first), cornerPt(ctx, other)), to: cornerPt(ctx, first),
      streetId: spot.door.side.streetId, blocks: 0.5, corners: null, dirFrom: other, dirTo: first,
    })
  }
  for (const st of steps) {
    const [a, b] = [cornerPt(ctx, st.from), cornerPt(ctx, st.to)]
    moves.push({
      from: a, to: st.toDoor ? mid(a, b) : b, streetId: st.streetId, blocks: st.toDoor ? 0.5 : 1,
      corners: st.toDoor ? null : [st.from, st.to], dirFrom: st.from, dirTo: st.to,
    })
  }
  return moves
}

/** Arma un tramo: de qué lado te quedan los lugares, dónde doblas, el dato de tránsito y las frases. */
function buildLeg(ctx: QuizContext, from: Spot, to: string, found: { steps: WalkStep[]; door: Door | null; endCorner: string }, priority: (id: string) => number, sides: Map<string, string[]>, used: Set<string>): TourLeg {
  const { steps, door } = found
  const moves = movesOf(ctx, from, steps, found.endCorner)
  const runs: TourRun[] = []
  for (const m of moves) {
    const toward = towardOf(ctx, m.streetId, m.dirFrom, m.dirTo)
    const last = runs.at(-1)
    const heading = unit(m.from, m.to)
    if (last && last.streetId === m.streetId && last.toward === toward) {
      last.blocks += m.blocks
      last.path.push(m.to)
      last.heading = unit(last.path[0], m.to)
    } else {
      let turn: TourRun['turn'] = null
      if (last) {
        const cross = last.heading.x * heading.y - last.heading.y * heading.x
        turn = Math.abs(cross) < 0.42 ? 'straight' : sideOf(m.from, last.heading, { x: m.from.x + heading.x, y: m.from.y + heading.y })
      }
      runs.push({ streetId: m.streetId, blocks: m.blocks, toward, turn, heading, rotation: 0, path: [m.from, m.to], mentions: [], lead: '', detail: '', seen: '', text: '', traffic: null })
    }
    // Lugares a los lados de esta cuadra (no el de partida ni el de llegada).
    if (m.corners) {
      const run = runs.at(-1)!
      run.block ??= m.corners
      const key = `${m.streetId}|${[...m.corners].sort().join('|')}`
      // Los comercios (Metro, Cineplanet, bancos…) solo si no hay otro lugar en esa cuadra.
      const here = sides.get(key) ?? []
      const notShops = here.filter((id) => !isCommercial(ctx, id))
      for (const id of notShops.length ? notShops : here) {
        // Cada lugar se nombra una sola vez en todo el paseo, y las paradas no (ya tienen lo suyo).
        if (used.has(id) || run.mentions.some((x) => x.id === id)) continue
        // Si queda delante, al final de la cuadra, es "frente a ti"; si no, a un lado.
        const p = placePt(ctx, id)
        const side: Where = relativeSide(m.to, heading, p) === 'ahead' ? 'ahead' : sideOf(m.from, heading, p)
        run.mentions.push({ id, side, block: key })
      }
    }
  }
  for (const run of runs) {
    run.rotation = headingRotation(run.heading)
    // Se nombra el más importante (2 si el tramo es largo): con foto primero. Una vez por paseo.
    run.mentions = run.mentions.filter((m) => !used.has(m.id)).sort((a, b) => priority(a.id) - priority(b.id)).slice(0, run.blocks >= 3 ? 2 : 1)
    for (const m of run.mentions) used.add(m.id)
  }
  // Al llegar: la puerta (o el lugar) queda a un lado de la última dirección.
  const lastRun = runs.at(-1)
  const end = lastRun?.path.at(-1) ?? placePt(ctx, to)
  // Con puerta, la puerta queda a un lado; sin puerta (una plaza), el lugar puede quedar delante.
  const arrival = {
    side: !lastRun ? ('left' as Where) : door ? sideOf(end, lastRun.heading, placePt(ctx, to)) : relativeSide(end, lastRun.heading, placePt(ctx, to)),
    door,
  }
  const leg: TourLeg = { from: from.placeId, to, runs, blocks: runs.reduce((s, r) => s + r.blocks, 0), arrival, arrivalText: '', sentences: [] }
  runs.forEach((run, i) => Object.assign(run, runTexts(ctx, run, i === 0 ? null : runs[i - 1]), { traffic: trafficTag(ctx, run) }))
  leg.arrivalText = arrivalText(ctx, leg)
  leg.sentences = [...runs.flatMap((r) => [r.text, ...(r.traffic ? [r.traffic] : [])]), leg.arrivalText]
  return leg
}

/** Dato de los autos de un tramo, corto: va en una etiqueta pequeña. null en la Av. España o en media cuadra. */
function trafficTag(ctx: QuizContext, run: TourRun): string | null {
  if (run.streetId === RING || !run.block) return null
  const seg = segmentBetween(ctx, ...run.block)
  if (!seg) return null
  if (seg.flow === 'pedestrian') return 'Calle peatonal: sin autos'
  if (seg.flow === 'twoway') return 'En auto: doble sentido'
  const carToward = towardOf(ctx, run.streetId, seg.from, seg.to)
  return canDriveFrom(seg, run.block[0]) ? `En auto: ${carToward}, como caminas` : `En auto: ${carToward}, al revés de como caminas`
}

/**
 * Lo que dice Balú en un tramo (una calle), corto, para que el globo tenga 2 o 3 líneas:
 * "Por Colón" · "hacia el lado de Mansiche · 1 cuadra" · "a tu derecha: Coliseo Inca".
 */
function runTexts(ctx: QuizContext, run: TourRun, prev: TourRun | null): Pick<TourRun, 'lead' | 'detail' | 'seen' | 'text'> {
  const street = run.streetId === RING ? 'la Av. España' : streetName(ctx, run.streetId)
  let lead: string
  if (!prev) lead = `Por ${street}`
  else if (prev.streetId === RING) lead = `Deja la Av. España y entra por ${street}`
  else if (run.turn === 'straight') lead = `Sigue de frente por ${street}`
  else lead = `Dobla a la ${SIDE_WORD[run.turn as Side]} por ${street}`
  const detail = [run.toward, blocksPhrase(run.blocks)].filter(Boolean).join(' · ')
  const seen = run.mentions
    .map((m) => `${m.side === 'ahead' ? 'al final de la cuadra, frente a ti' : `a tu ${SIDE_WORD[m.side]}`}: ${nameOf(ctx, m.id)}`)
    .join(' · ')
  return { lead, detail, seen, text: [`${lead}${run.toward ? ` ${run.toward}` : ''}`, blocksPhrase(run.blocks), ...(seen ? [seen] : [])].join(' · ') }
}

/** La frase de llegada: "Llegaste a la Catedral: su puerta queda a tu derecha" o "…: la tienes frente a ti". */
export function arrivalText(ctx: QuizContext, leg: Pick<TourLeg, 'to' | 'arrival'>): string {
  const to = toPlace(nameOf(ctx, leg.to))
  if (isWalk(ctx, leg.to)) return `Llegaste ${to}: desde aquí, la calle es solo para caminar.`
  if (leg.arrival.side === 'ahead') return `Llegaste ${to}: la tienes frente a ti.`
  return leg.arrival.door
    ? `Llegaste ${to}: su puerta queda a tu ${SIDE_WORD[leg.arrival.side]}.`
    : `Llegaste ${to}: queda a tu ${SIDE_WORD[leg.arrival.side]}.`
}

/** Lo que se ve en un tramo: sus calles, sus dos paradas y los lugares que se nombran al pasar. */
export function legSeen(leg: TourLeg): { streets: string[]; places: string[] } {
  const streets = [...new Set(leg.runs.map((r) => r.streetId))]
  const places = [...new Set([leg.from, leg.to, ...leg.runs.flatMap((r) => r.mentions.map((m) => m.id))])]
  return { streets, places }
}

/**
 * El paseo completo, desde los lugares que la persona conoce (lista vacía: "No conozco ninguno").
 * Con otra semilla ("Hacer otro paseo"), otras paradas nuevas.
 */
export function buildTour(ctx: QuizContext, known: string[], seed = tourSeed(known)): Tour {
  const stops = planStops(ctx, known, seed)
  const knownSet = new Set(known)
  const priority = (id: string) => (knownSet.has(id) ? 0 : stops.includes(id) ? 1 : placePhoto(id, ctx.data.landmarks.find((l) => l.id === id)) ? 2 : 3)
  const sides = placesBySide(ctx)
  const used = new Set(stops)
  const legs: TourLeg[] = []
  // Salida: la puerta (o esquina) del primer lugar que queda más cerca de la segunda parada.
  let spot: Spot = firstSpot(ctx, stops[0], stops[1])
  for (const to of stops.slice(1)) {
    const found = search(ctx, to, spotStarts(spot))
    if (!found) break
    // Si la salida fue por la otra esquina de la puerta, el primer paso ya está en "steps".
    legs.push(buildLeg(ctx, spot, to, found, priority, sides, used))
    spot = found.door ? { placeId: to, door: found.door, corner: null } : { placeId: to, door: null, corner: found.endCorner }
  }
  const questionAfter = legs.map((_, i) => i + 1).filter((n) => n % QUESTION_EVERY === 0 && n < legs.length)
  const streets = [...new Set(legs.flatMap((l) => legSeen(l).streets))]
  const places = [...new Set([...stops, ...legs.flatMap((l) => legSeen(l).places)])]
  return { known: [...knownSet], stops, legs, questionAfter, streets, places }
}

/** Dónde empieza el paseo: la puerta del primer lugar más cercana a la siguiente parada (o su esquina más cercana). */
function firstSpot(ctx: QuizContext, placeId: string, next?: string): Spot {
  const doors = tourDoors(ctx, placeId)
  const options: Spot[] = doors.length
    ? doors.map((door) => ({ placeId, door, corner: null }))
    : stopCorners(ctx, placeId).map((corner) => ({ placeId, door: null, corner }))
  if (!next) return options[0]
  const costOf = (s: Spot) => search(ctx, next, spotStarts(s))?.cost ?? Infinity
  return options.reduce((best, s) => (costOf(s) < costOf(best) ? s : best))
}

// ── Mini preguntas ──────────────────────────────────────────────────

/**
 * La mini pregunta que va después del tramo n (1, 2, 3…): de los generadores de Practicar, en
 * nivel fácil y SOBRE el paseo (un lugar ya visto o una calle ya caminada). Se turnan:
 * Reconócelo por la foto, Flechas y Cruces.
 */
export function tourQuestion(ctx: QuizContext, tour: Tour, afterLeg: number, seed: number): Question | null {
  const legs = tour.legs.slice(0, afterLeg)
  const seen = new Set([tour.stops[0], ...legs.map((l) => l.to), ...legs.flatMap((l) => l.runs.flatMap((r) => r.mentions.map((m) => m.id)))])
  const walked = new Set(legs.flatMap((l) => l.runs.map((r) => r.streetId)).filter((s) => s !== RING))
  const specs: LessonQuestion[] = [
    { type: 'foto', difficulty: 'facil', accept: (q) => q.about.landmarks.some((id) => seen.has(id)) && !!q.photo && seen.has(q.photo) },
    { type: 'flechas', difficulty: 'facil', accept: (q) => q.about.streets.some((s) => walked.has(s)) },
    { type: 'cruces', difficulty: 'facil', accept: (q) => q.about.streets.length > 0 && q.about.streets.every((s) => walked.has(s) || s === RING) },
  ]
  const turn = tour.questionAfter.indexOf(afterLeg)
  const rng = createRng(seed + afterLeg)
  for (let k = 0; k < specs.length; k++) {
    const q = generateMatching(ctx, rng, specs[(Math.max(0, turn) + k) % specs.length])
    if (q) return q
  }
  return null
}
