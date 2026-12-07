import { cornerName } from '../explore.ts'
import { corner, cornersOf, quizPerspective, crossStreetsAt, inPhrase, interiorCorners, nameOf, RING, streetPath, streetById, streetsOfAxis } from './facts.ts'
import { pick, randInt, sample, shuffle } from './random.ts'
import type { Generator, QuizContext, Rng } from './types.ts'

// CRUCES: qué calle cruza a otra entre dos calles, o tocar una esquina en el mapa.
// - Fácil: "¿Qué calle cruza Pizarro entre Orbegoso y Junín?" (elegir).
// - Medio: "Toca la esquina de Bolívar con Junín." (mapa sin nombres).
// - Difícil: "Toca la esquina donde Bolívar cruza la calle que está entre Gamarra y Colón."

/** Tres esquinas seguidas de una calle, todas de adentro: A, B y C. */
function triple(ctx: QuizContext, rng: Rng) {
  const s = pick(rng, ctx.data.streets.filter((x) => x.axis !== 'ring'))
  const path = streetPath(ctx, s.id)
  const starts = path.map((_, i) => i).filter((i) => i + 2 < path.length && path.slice(i, i + 3).every((c) => !corner(ctx, c).streets.includes(RING)))
  if (starts.length === 0) return null
  const i = pick(rng, starts)
  const [a, b, c] = path.slice(i, i + 3).map((id) => ({ corner: id, street: crossStreetsAt(ctx, id, s.id)[0] }))
  return { s, a, b, c }
}

export const crossings: Generator = (ctx, rng, difficulty) => {
  if (difficulty === 'facil') return between(ctx, rng, difficulty)
  if (difficulty === 'medio') return tapCorner(ctx, rng, difficulty)
  return tapBetween(ctx, rng, difficulty)
}

const between: Generator = (ctx, rng) => {
  const t = triple(ctx, rng)
  if (!t) return null
  const { s, a, b, c } = t
  const axis = streetById(ctx, b.street).axis as 'horizontal' | 'vertical'
  // Opciones falsas: otras calles del mismo eje (primero las que también cruzan a esta calle).
  const crossed = new Set(streetPath(ctx, s.id).flatMap((id) => crossStreetsAt(ctx, id, s.id)))
  const pool = streetsOfAxis(ctx, axis).map((x) => x.id).filter((id) => ![a.street, b.street, c.street].includes(id))
  const distractors = [...sample(rng, pool.filter((id) => crossed.has(id)), 3), ...sample(rng, pool.filter((id) => !crossed.has(id)), 3)].slice(0, 3)
  if (distractors.length < 3) return null
  const options = shuffle(rng, [b.street, ...distractors]).map((id) => ({ id, label: nameOf(ctx, id) }))
  const [S, A, B, C] = [s.name, nameOf(ctx, a.street), nameOf(ctx, b.street), nameOf(ctx, c.street)]
  return {
    id: `cruces:entre:${s.id}:${a.street}:${c.street}`,
    type: 'cruces',
    difficulty: 'facil',
    prompt: `¿Qué calle cruza ${S} entre ${A} y ${C}?`,
    body: { mode: 'choice', options, answer: b.street },
    explanation: `Por ${S}, después de ${A} viene ${B} y luego ${C}.`,
    reveal: [{ kind: 'street', id: s.id }, { kind: 'corner', id: b.corner }],
    about: { streets: [s.id, b.street], landmarks: [], corners: [b.corner] },
    params: { street: s.id, a: a.street, c: c.street },
  }
}

const tapCorner: Generator = (ctx, rng) => {
  const target = pick(rng, interiorCorners(ctx))
  const [x, y] = target.streets
  if (cornersOf(ctx, x, y).length !== 1) return null
  const name = cornerName(target.id, ctx.data) // "Bolívar × Junín": primero la vertical
  const [v, h] = name.split(' × ')
  return {
    id: `cruces:toca:${target.id}`,
    type: 'cruces',
    difficulty: 'medio',
    prompt: `Toca en el mapa la esquina de ${v} con ${h}.`,
    body: { mode: 'map', accept: 'corner', answer: { kind: 'corner', id: target.id } },
    explanation: `Es la esquina resaltada: ahí se cruzan ${v} y ${h}.`,
    reveal: [{ kind: 'corner', id: target.id }, { kind: 'street', id: x }, { kind: 'street', id: y }],
    map: { perspective: quizPerspective(ctx, rng), names: false, places: true },
    about: { streets: [x, y], landmarks: [], corners: [target.id] },
    params: { a: x, b: y },
  }
}

const tapBetween: Generator = (ctx, rng) => {
  // La calle "del medio" sale de una terna (A, B, C) de otra calle; luego se cruza con una calle T.
  const t = triple(ctx, rng)
  if (!t) return null
  const { s, a, b, c } = t
  // "La calle que está entre A y C" debe ser única en todo el mapa: A y C a dos lugares de distancia.
  const [oa, ob, oc] = [a.street, b.street, c.street].map((id) => streetById(ctx, id).order)
  if (Math.abs(oa - oc) !== 2 || ob !== (oa + oc) / 2) return null
  // T: una calle del mismo eje que "s" que también cruce a B (puede ser la propia s).
  const options = streetPath(ctx, b.street).flatMap((id) => crossStreetsAt(ctx, id, b.street)).filter((id) => id !== RING)
  const other = options[randInt(rng, options.length)]
  if (!other) return null
  const hits = cornersOf(ctx, other, b.street)
  if (hits.length !== 1) return null
  const [T, A, B, C] = [nameOf(ctx, other), nameOf(ctx, a.street), nameOf(ctx, b.street), nameOf(ctx, c.street)]
  return {
    id: `cruces:toca-entre:${other}:${a.street}:${c.street}`,
    type: 'cruces',
    difficulty: 'dificil',
    prompt: `Toca la esquina donde ${T} cruza la calle que está entre ${A} y ${C}.`,
    body: { mode: 'map', accept: 'corner', answer: { kind: 'corner', id: hits[0] } },
    explanation: `La calle entre ${A} y ${C} es ${B}; la esquina es ${inPhrase(T)} con ${B}.`,
    reveal: [{ kind: 'corner', id: hits[0] }, { kind: 'street', id: b.street }],
    map: { perspective: quizPerspective(ctx, rng), names: false, places: true },
    about: { streets: [other, b.street], landmarks: [], corners: [hits[0]] },
    params: { street: other, a: a.street, c: c.street, middle: b.street, via: s.id },
  }
}
