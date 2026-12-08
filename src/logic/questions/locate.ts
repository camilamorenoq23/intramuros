import type { Street } from '../../data/types.ts'
import { blockSentence } from '../describe.ts'
import { AXIS_ENDS, capitalize, joinAnd, landmarkBlock, ofPlace, placeInPhrase, quizPerspective, SIDE_PLACE, streetsOfAxis } from './facts.ts'
import { pick, sample, shuffle } from './random.ts'
import type { Generator, QuizContext } from './types.ts'

// UBÍCALO: reconocer dónde está cada cosa en el mapa.
// - Fácil: una calle aparece resaltada y eliges su nombre.
// - Medio: te dan un nombre y tocas esa calle en el mapa (sin nombres).
// - Difícil: te dan un lugar y tocas su manzana (sin íconos).
// El mapa se ve desde una entrada al azar.

export const locate: Generator = (ctx, rng, difficulty) => {
  if (difficulty === 'dificil') return tapBlock(ctx, rng, difficulty)
  const street = pick(rng, ctx.data.streets.filter((s) => s.axis !== 'ring'))
  const perspective = quizPerspective(ctx, rng)
  const where = streetWhere(ctx, street)
  if (difficulty === 'facil') {
    // Opciones falsas: calles paralelas (las que se le parecen en el mapa).
    const distractors = sample(rng, streetsOfAxis(ctx, street.axis as 'horizontal' | 'vertical').filter((s) => s.id !== street.id), 3)
    return {
      id: `ubicalo:nombre:${street.id}`,
      type: 'ubicalo',
      difficulty,
      prompt: '¿Cómo se llama la calle resaltada en el mapa?',
      body: { mode: 'choice', options: shuffle(rng, [street, ...distractors]).map((s) => ({ id: s.id, label: s.name })), answer: street.id },
      explanation: `Es ${street.name}, ${where}.`,
      reveal: [{ kind: 'street', id: street.id }],
      map: { perspective, names: false, places: true, highlight: { kind: 'street', id: street.id } },
      about: { streets: [street.id], landmarks: [], corners: [] },
      params: { street: street.id },
    }
  }
  return {
    id: `ubicalo:toca-calle:${street.id}`,
    type: 'ubicalo',
    difficulty,
    prompt: `Toca en el mapa la calle ${street.name}.`,
    body: { mode: 'map', accept: 'street', answer: { kind: 'street', id: street.id } },
    explanation: `${street.name} es la calle resaltada, ${where}.`,
    reveal: [{ kind: 'street', id: street.id }],
    map: { perspective, names: false, places: true },
    about: { streets: [street.id], landmarks: [], corners: [] },
    params: { street: street.id },
  }
}

/** Dónde queda una calle entre sus paralelas: "entre Ayacucho y Pizarro" o "la más cercana a la Av. Moche". */
function streetWhere(ctx: QuizContext, street: Street): string {
  const axis = street.axis as 'horizontal' | 'vertical'
  const all = streetsOfAxis(ctx, axis)
  const [lower, higher] = [all.find((s) => s.order === street.order - 1), all.find((s) => s.order === street.order + 1)]
  const [from, to] = AXIS_ENDS[axis]
  if (lower && higher) return `entre ${joinAnd([lower.name, higher.name])}`
  return `la más cercana a ${SIDE_PLACE[lower ? to : from]}`
}

/** "Entre A y B" → "entre A y B" (para seguir una frase). */
const lowerFirst = (s: string) => s[0].toLowerCase() + s.slice(1)

/** Difícil: tocar la manzana de un lugar, con los íconos apagados. */
const tapBlock: Generator = (ctx, rng, difficulty) => {
  const l = pick(rng, ctx.data.landmarks.filter((x) => x.category !== 'walk'))
  const block = landmarkBlock(ctx, l.id)
  if (!block) return null
  return {
    id: `ubicalo:manzana:${l.id}`,
    type: 'ubicalo',
    difficulty,
    prompt: `Toca la manzana ${ofPlace(l.name)}.`,
    body: { mode: 'map', accept: 'block', answer: { kind: 'block', id: block } },
    explanation: `${capitalize(placeInPhrase(l.name))} está en la manzana resaltada: ${lowerFirst(blockSentence(l.streets, ctx.data.streets))}`,
    reveal: [{ kind: 'block', id: block }, { kind: 'landmark', id: l.id }],
    // Con los íconos prendidos bastaría tocar el ícono.
    map: { perspective: quizPerspective(ctx, rng), names: true, places: false },
    about: { streets: l.streets, landmarks: [l.id], corners: [] },
    params: { landmark: l.id },
  }
}
