import type { Landmark, LandmarkCategory } from '../../data/types.ts'
import { andBefore, blockSentence } from '../describe.ts'
import { inPhrase, nameOf, placeInPhrase, streetById } from './facts.ts'
import { pick, sample, shuffle } from './random.ts'
import type { Generator, QuizContext } from './types.ts'

// ¿QUIÉN SOY?: adivinar un lugar con pistas que se ven todas juntas.
// Las pistas salen de los datos del lugar: su categoría y las calles de su manzana.
// El generador elige pistas hasta que UN SOLO lugar de todo el mapa las cumple.
// - Fácil: categoría + las dos parejas de calles; opciones de cualquier parte.
// - Medio: categoría + una calle (+ lo que falte); opciones que comparten alguna calle.
// - Difícil: solo calles (la categoría, si hace falta, al final); opciones de la misma zona.

export const WHAT: Record<LandmarkCategory, string> = {
  church: 'una iglesia',
  school: 'un colegio',
  university: 'una universidad',
  square: 'una plaza',
  walk: 'un paseo peatonal',
  shop: 'un comercio',
  bank: 'un banco',
  service: 'un servicio',
  culture: 'un lugar de cultura',
  museum: 'un museo',
  casona: 'una casona',
  government: 'una oficina de gobierno',
  justice: 'un lugar de justicia',
  health: 'un lugar de salud',
  sport: 'un lugar de deporte',
}

/** Una pista: su texto y qué lugares la cumplen. */
export interface Clue {
  text: string
  /** Qué dice, en datos (para comprobarla en las pruebas). */
  fact: { kind: 'category'; category: LandmarkCategory } | { kind: 'streets'; streets: string[] }
}

export const clueHolds = (clue: Clue, l: Landmark) =>
  clue.fact.kind === 'category' ? l.category === clue.fact.category : clue.fact.streets.every((s) => l.streets.includes(s))

const both = (names: string[]) => `${names[0]} ${andBefore(names[1])} ${names[1]}`

/** Pistas posibles para un lugar: categoría, cada pareja de calles paralelas y cada calle sola. */
function cluePool(ctx: QuizContext, l: Landmark) {
  const axis = (id: string) => streetById(ctx, id).axis
  const byOrder = (ids: string[]) => [...ids].sort((a, b) => streetById(ctx, a).order - streetById(ctx, b).order)
  const pairs = (['horizontal', 'vertical'] as const)
    .map((ax) => byOrder(l.streets.filter((id) => axis(id) === ax)))
    .filter((ids) => ids.length === 2)
    .map((ids): Clue => ({ text: `Mi manzana está entre ${both(ids.map((id) => inPhrase(nameOf(ctx, id))))}.`, fact: { kind: 'streets', streets: ids } }))
  const singles = l.streets.map((id): Clue => ({ text: `Mi manzana da a ${inPhrase(nameOf(ctx, id))}.`, fact: { kind: 'streets', streets: [id] } }))
  const category: Clue = { text: `Soy ${WHAT[l.category]}.`, fact: { kind: 'category', category: l.category } }
  return { category, pairs, singles }
}

export const whoAmI: Generator = (ctx, rng, difficulty) => {
  // Las pistas hablan de "mi manzana": un paseo (que es una calle) no entra.
  const all = ctx.data.landmarks.filter((l) => l.category !== 'walk')
  const target = pick(rng, all)
  const { category, pairs, singles } = cluePool(ctx, target)
  // Orden en que se van agregando pistas, según la dificultad.
  // En medio, la pareja que se agrega no repite la calle ya dicha.
  const single = pick(rng, singles)
  const repeats = (c: Clue) => c.fact.kind === 'streets' && single.fact.kind === 'streets' && c.fact.streets.includes(single.fact.streets[0])
  const order: Clue[] =
    difficulty === 'facil'
      ? [category, ...pairs]
      : difficulty === 'medio'
        ? [category, single, ...shuffle(rng, pairs.filter((c) => !repeats(c))), ...singles]
        : [...sample(rng, singles, 2), ...shuffle(rng, singles), category]
  const clues: Clue[] = []
  let left = all
  for (const clue of order) {
    if (clues.some((c) => c.text === clue.text)) continue
    const next = left.filter((l) => clueHolds(clue, l))
    // En fácil se dan todas; en medio y difícil solo las que sirven para descartar.
    if (difficulty !== 'facil' && next.length === left.length && clues.length >= (difficulty === 'medio' ? 1 : 2)) continue
    clues.push(clue)
    left = next
    if (left.length === 1 && difficulty !== 'facil') break
  }
  if (left.length !== 1 || left[0].id !== target.id) return null

  // Opciones falsas: en fácil, de cualquier parte; si no, lugares que comparten alguna calle.
  const others = all.filter((l) => l.id !== target.id)
  const near = others.filter((l) => l.streets.some((s) => target.streets.includes(s)))
  const pool = difficulty === 'facil' ? others : near.length >= 3 ? near : others
  const options = shuffle(rng, [target, ...sample(rng, pool, 3)]).map((l) => ({ id: l.id, label: l.name }))
  return {
    id: `quien-soy:${target.id}:${clues.map((c) => (c.fact.kind === 'category' ? 'cat' : c.fact.streets.join('+'))).join(':')}`,
    type: 'quien-soy',
    difficulty,
    prompt: '¿Quién soy? Lee las pistas y elige el lugar.',
    clues: clues.map((c) => c.text),
    body: { mode: 'choice', options, answer: target.id },
    explanation: `Es ${placeInPhrase(target.name)}, ${WHAT[target.category]}. Su manzana: ${blockSentence(target.streets, ctx.data.streets).replace(/^./, (c) => c.toLowerCase())}`,
    reveal: [{ kind: 'landmark', id: target.id }],
    about: { streets: target.streets, landmarks: [target.id], corners: [] },
    params: { landmark: target.id },
  }
}

/** Pistas de una pregunta ya armada, en datos (para las pruebas). */
export function cluesOf(ctx: QuizContext, landmarkId: string, texts: string[]): Clue[] {
  const l = ctx.data.landmarks.find((x) => x.id === landmarkId)!
  const { category, pairs, singles } = cluePool(ctx, l)
  return texts.map((t) => [category, ...pairs, ...singles].find((c) => c.text === t)!)
}
