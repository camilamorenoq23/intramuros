import type { Street } from '../../data/types.ts'
import { cornerAt, entryFrame, inPhrase, lateral, streetPath, streetsOfAxis } from './facts.ts'
import { pick, randInt, sample, shuffleNotSorted } from './random.ts'
import type { Generator, Question } from './types.ts'

// ESCALERA: ordenar calles paralelas arrastrándolas.
// - Fácil: 3 calles seguidas, en la vista clásica (de arriba hacia abajo o de izquierda a derecha).
// - Medio: 4 calles salteadas, en la vista clásica.
// - Difícil: 5 calles, de tu izquierda a tu derecha, entrando por una avenida.

const AXIS_TEXT = {
  horizontal: {
    order: 'de arriba hacia abajo',
    tip: 'En la vista clásica, las calles horizontales van desde el lado de la Av. Larco (arriba) hasta el de la Av. Perú (abajo).',
  },
  vertical: {
    order: 'de izquierda a derecha',
    tip: 'En la vista clásica, las calles verticales van desde el lado de la Av. Moche (izquierda) hasta el de la Av. Mansiche (derecha).',
  },
} as const

const list = (names: string[]) => names.join(', ')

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
  const text = AXIS_TEXT[axis]
  const q: Question = {
    id: `escalera:${axis}:${answer.join('+')}`,
    type: 'escalera',
    difficulty,
    prompt: `Ordena estas calles ${text.order}, como se ven en la vista clásica del mapa.`,
    body: { mode: 'order', items: shuffleNotSorted(rng, chosen).map((s) => ({ id: s.id, label: s.name })), answer },
    explanation: `${text.order[0].toUpperCase()}${text.order.slice(1)}: ${list(chosen.map((s) => s.name))}. ${text.tip}`,
    reveal: answer.map((id) => ({ kind: 'street', id })),
    map: { perspective: 'classic', names: false, places: true },
    about: { streets: answer, landmarks: [], corners: [] },
    params: { axis, perspective: 'classic' },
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
    body: { mode: 'order', items: shuffleNotSorted(rng, chosen.map((c) => c.s)).map((s) => ({ id: s.id, label: s.name })), answer },
    explanation: `Entrando por ${entryText} sigues por ${own.name}. De izquierda a derecha: ${list(chosen.map((c) => c.s.name))}.`,
    reveal: answer.map((id) => ({ kind: 'street', id })),
    map: { perspective: `entry:${entry.id}`, names: false, places: true },
    about: { streets: answer, landmarks: [], corners: [] },
    params: { entry: entry.id, perspective: `entry:${entry.id}` },
  }
}
