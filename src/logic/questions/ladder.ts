import type { Street } from '../../data/types.ts'
import { AXIS_ENDS, cornerAt, entryFrame, inPhrase, joinAnd, LEFT_HINT, lateral, quizPerspective, SIDE_NAME, SIDE_PLACE, streetPath, streetsOfAxis } from './facts.ts'
import { pick, randInt, sample, shuffleNotSorted } from './random.ts'
import type { Generator, Question } from './types.ts'

// ESCALERA: ordenar calles paralelas arrastrándolas.
// - Fácil: 3 calles seguidas, desde la más cercana a un lado del óvalo hasta la más cercana al de enfrente.
// - Medio: 4 calles salteadas, igual.
// - Difícil: 5 calles, de tu izquierda a tu derecha, entrando por una avenida.
// El mapa de la pregunta siempre se ve desde una entrada (con "Norte arriba" las calles
// quedan en diagonal y cuesta compararlas).

export const ladder: Generator = (ctx, rng, difficulty) => {
  if (difficulty === 'dificil') return fromEntry(ctx, rng, difficulty)
  const axis = pick(rng, ['horizontal', 'vertical'] as const)
  const all = streetsOfAxis(ctx, axis)
  let chosen: Street[]
  if (difficulty === 'facil') {
    const start = randInt(rng, all.length - 2)
    chosen = all.slice(start, start + 3)
  } else {
    chosen = sample(rng, all, 4).sort((a, b) => a.order - b.order)
  }
  const answer = chosen.map((s) => s.id)
  // Las calles se suceden del lado de los números menores al de los mayores.
  const [from, to] = AXIS_ENDS[axis]
  const q: Question = {
    id: `escalera:${axis}:${answer.join('+')}`,
    type: 'escalera',
    difficulty,
    prompt: `Ordena estas calles desde la más cercana a ${SIDE_PLACE[from]} hasta la más cercana a ${SIDE_PLACE[to]}.`,
    body: {
      mode: 'order',
      items: shuffleNotSorted(rng, chosen).map((s) => ({ id: s.id, label: s.name })),
      answer,
      ends: [`Más cerca de ${SIDE_PLACE[from]}`, `Más cerca de ${SIDE_PLACE[to]}`],
    },
    explanation: `Desde el lado de ${SIDE_NAME[from]} hasta el de ${SIDE_NAME[to]}: ${joinAnd(chosen.map((s) => s.name))}.`,
    reveal: answer.map((id) => ({ kind: 'street', id })),
    // Se mira desde una entrada donde estas calles se ven de frente, una al lado de la otra.
    map: { perspective: quizPerspective(ctx, rng, axis), names: false, places: true },
    about: { streets: answer, landmarks: [], corners: [] },
    params: { axis },
  }
  return q
}

/** Difícil: entras por una avenida y ordenas las paralelas a tu calle, de tu izquierda a tu derecha. */
const fromEntry: Generator = (ctx, rng) => {
  const entry = pick(rng, ctx.data.entries)
  const frame = entryFrame(ctx, entry.id)
  const own = ctx.data.streets.find((s) => s.id === frame.streetId)!
  if (own.axis === 'ring') return null
  // Posición lateral de cada calle paralela: el promedio de sus esquinas de adentro.
  const parallels = streetsOfAxis(ctx, own.axis).map((s) => {
    const corners = streetPath(ctx, s.id).filter((id) => !id.startsWith('espana-'))
    const side = corners.reduce((sum, id) => sum + lateral(frame, cornerAt(ctx, id)), 0) / Math.max(corners.length, 1)
    return { s, side }
  })
  const chosen = sample(rng, parallels, 5).sort((a, b) => a.side - b.side)
  // Dos calles casi en la misma línea no se pueden ordenar con seguridad.
  if (chosen.some((c, i) => i > 0 && c.side - chosen[i - 1].side < 25)) return null
  const answer = chosen.map((c) => c.s.id)
  const entryText = inPhrase(entry.name)
  return {
    id: `escalera:entrada:${entry.id}:${answer.join('+')}`,
    type: 'escalera',
    difficulty: 'dificil',
    prompt: `Entras por ${entryText} mirando hacia el centro. Ordena estas calles desde la que te queda más a la izquierda hasta la que te queda más a la derecha.`,
    body: {
      mode: 'order',
      items: shuffleNotSorted(rng, chosen.map((c) => c.s)).map((s) => ({ id: s.id, label: s.name })),
      answer,
      ends: ['Más a tu izquierda', 'Más a tu derecha'],
    },
    hint: LEFT_HINT(own.name),
    explanation: `Entrando por ${entryText} sigues por ${own.name}. De izquierda a derecha: ${joinAnd(chosen.map((c) => c.s.name))}.`,
    reveal: answer.map((id) => ({ kind: 'street', id })),
    map: { perspective: `entry:${entry.id}`, names: false, places: true, fixedView: true },
    about: { streets: answer, landmarks: [], corners: [] },
    params: { entry: entry.id, perspective: `entry:${entry.id}` },
  }
}
