import type { Intersection } from '../../data/types.ts'
import { cornerName } from '../explore.ts'
import { DIRECTION_SIDE, inPhrase, interiorCorners, joinAnd, landmarkCorners, nameOf, placeInPhrase, quizPerspective, RING, streetById, streetsOfAxis, towardSide } from './facts.ts'
import { pick, shuffle } from './random.ts'
import type { Difficulty, Generator, QuizContext } from './types.ts'

// DETECTIVE: descubrir una ESQUINA con pistas que aparecen una por una (de la más vaga a la
// más precisa). Se responde tocando el mapa; cada pista que no usaste suma un punto extra
// (ver detectivePoints en engine.ts).
// El generador mide cuántas esquinas deja cada pista y las ordena para que cada una
// descarte algo, hasta que queda UNA sola.
// - Fácil: pistas con nombres (un lugar, una calle). Mapa con nombres.
// - Medio: se suman pistas de sentido y de ubicación; como mucho se nombra UNA de sus dos
//   calles (nunca las dos). Mapa con nombres.
// - Difícil: sin decir el nombre de sus calles. Mapa sin nombres.
// Los sentidos se dicen con los lados del óvalo ("hacia el lado de Mansiche"), que no
// cambian al girar el mapa.

export type DetectiveFact =
  | { kind: 'street'; street: string }
  | { kind: 'between'; a: string; c: string; middle: string }
  | { kind: 'landmark'; landmark: string }
  | { kind: 'direction'; direction: 'up' | 'down' | 'left' | 'right' }
  | { kind: 'edge' }
  | { kind: 'pedestrian' }
  | { kind: 'twoway' }

export interface DetectiveClue {
  text: string
  fact: DetectiveFact
}

/** ¿La esquina cumple la pista? (se calcula directo de los datos) */
export function detectiveHolds(ctx: QuizContext, fact: DetectiveFact, c: Intersection): boolean {
  const touching = ctx.data.segments.filter((s) => s.from === c.id || s.to === c.id)
  switch (fact.kind) {
    case 'street':
      return c.streets.includes(fact.street)
    case 'between':
      return c.streets.includes(fact.middle)
    case 'landmark':
      return landmarkCorners(ctx, fact.landmark).includes(c.id)
    case 'direction':
      return c.streets.some((id) => streetById(ctx, id).direction === fact.direction)
    case 'edge':
      return touching.some((s) => [s.from, s.to].some((id) => ctx.data.intersections.find((x) => x.id === id)!.streets.includes(RING)))
    case 'pedestrian':
      return touching.some((s) => s.flow === 'pedestrian')
    case 'twoway':
      return touching.some((s) => s.flow === 'twoway' && s.streetId !== RING)
  }
}

/** Todas las pistas verdaderas para una esquina. */
function cluePool(ctx: QuizContext, c: Intersection): DetectiveClue[] {
  const pool: DetectiveClue[] = []
  for (const id of c.streets) {
    const s = streetById(ctx, id)
    pool.push({ text: `Una de mis calles es ${s.name}.`, fact: { kind: 'street', street: id } })
    if (s.axis !== 'ring') {
      const all = streetsOfAxis(ctx, s.axis)
      const [a, b] = [all.find((x) => x.order === s.order - 1), all.find((x) => x.order === s.order + 1)]
      if (a && b) pool.push({ text: `Una de mis calles está entre ${a.name} y ${b.name}.`, fact: { kind: 'between', a: a.id, c: b.id, middle: id } })
    }
    if (s.direction === 'up' || s.direction === 'down' || s.direction === 'left' || s.direction === 'right') {
      pool.push({ text: `Una de mis calles va ${towardSide(DIRECTION_SIDE[s.direction])}.`, fact: { kind: 'direction', direction: s.direction } })
    }
  }
  for (const l of ctx.data.landmarks) {
    if (landmarkCorners(ctx, l.id).includes(c.id)) pool.push({ text: `En una de mis manzanas está ${placeInPhrase(l.name)}.`, fact: { kind: 'landmark', landmark: l.id } })
  }
  const facts: DetectiveClue[] = [
    { text: 'Estoy a una cuadra de la Av. España.', fact: { kind: 'edge' } },
    { text: 'Por una de mis cuadras no pasan autos: es peatonal.', fact: { kind: 'pedestrian' } },
    { text: 'Una de mis cuadras es de doble sentido.', fact: { kind: 'twoway' } },
  ]
  return [...pool, ...facts.filter((f) => detectiveHolds(ctx, f.fact, c))]
}

const ALLOWED: Record<Difficulty, DetectiveFact['kind'][]> = {
  facil: ['direction', 'edge', 'landmark', 'street'],
  medio: ['direction', 'edge', 'pedestrian', 'twoway', 'landmark', 'between', 'street'],
  dificil: ['direction', 'edge', 'pedestrian', 'twoway', 'landmark', 'between'],
}

/** Un detective necesita al menos 3 pistas. */
const MIN_CLUES = 3

export const detective: Generator = (ctx, rng, difficulty) => {
  const corners = interiorCorners(ctx)
  const target = pick(rng, corners)
  // "Una de mis calles es X" y "una de mis calles está entre A y C" dicen lo mismo:
  // de cada calle se usa una sola forma (fácil: el nombre; difícil: "entre"; medio: al azar).
  // En medio, solo UNA de sus dos calles se puede nombrar (o decir "entre qué calles está").
  const namable = difficulty === 'medio' ? pick(rng, target.streets) : null
  const named = new Set<string>()
  const pool = shuffle(rng, cluePool(ctx, target).filter((c) => ALLOWED[difficulty].includes(c.fact.kind))).filter((c) => {
    const street = c.fact.kind === 'street' ? c.fact.street : c.fact.kind === 'between' ? c.fact.middle : null
    if (!street) return true
    if (namable && street !== namable) return false
    if (named.has(street)) return false
    named.add(street)
    return true
  })
  // De la más vaga (la que deja más esquinas) a la más precisa.
  const count = (c: DetectiveClue) => corners.filter((x) => detectiveHolds(ctx, c.fact, x)).length
  pool.sort((a, b) => count(b) - count(a))
  const clues: DetectiveClue[] = []
  let left = corners
  for (const clue of pool) {
    const next = left.filter((x) => detectiveHolds(ctx, clue.fact, x))
    if (next.length === left.length) continue // no descarta nada: no suma
    clues.push(clue)
    left = next
    if (left.length === 1) break
  }
  if (left.length !== 1 || clues.length < MIN_CLUES) return null
  const name = cornerName(target.id, ctx.data)
  return {
    id: `detective:${target.id}:${clues.map((c) => c.fact.kind).join('+')}`,
    type: 'detective',
    difficulty,
    prompt: '¿Qué esquina es? Las pistas aparecen una por una. Toca la esquina cuando lo tengas claro.',
    clues: clues.map((c) => c.text),
    body: { mode: 'map', accept: 'corner', answer: { kind: 'corner', id: target.id } },
    explanation: `Es la esquina ${name}: allí se cruzan ${joinAnd(target.streets.map((id) => inPhrase(nameOf(ctx, id))))}, y es la única que cumple todas las pistas.`,
    reveal: [{ kind: 'corner', id: target.id }],
    map: { perspective: quizPerspective(ctx, rng), names: difficulty !== 'dificil', places: true },
    about: { streets: target.streets, landmarks: clues.flatMap((c) => (c.fact.kind === 'landmark' ? [c.fact.landmark] : [])), corners: [target.id] },
    params: { corner: target.id },
  }
}

/** Las pistas de una pregunta ya armada, en datos (para las pruebas). */
export function detectiveClues(ctx: QuizContext, cornerId: string, texts: string[]): DetectiveClue[] {
  const c = ctx.data.intersections.find((x) => x.id === cornerId)!
  const pool = cluePool(ctx, c)
  return texts.map((t) => pool.find((x) => x.text === t)!)
}
