import type { Segment } from '../../data/types.ts'
import { canDriveFrom, crossLabel, interiorCorners, nameOf, RING, segmentBetween, streetPath } from './facts.ts'
import { pick, randInt, shuffle } from './random.ts'
import type { Generator, Option, QuizContext } from './types.ts'

// FLECHAS: sentidos del tránsito.
// - Fácil: "En la cuadra de Bolívar entre Gamarra y Junín, ¿hacia dónde van los autos?"
// - Medio: "¿Puedes ir en auto por Pizarro desde Bolognesi hasta Gamarra?"
// - Difícil: "Llegas a la esquina de Bolívar con Junín. ¿Hacia dónde puedes doblar en auto por Junín?"

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export const arrows: Generator = (ctx, rng, difficulty) => {
  if (difficulty === 'facil') return blockFlow(ctx, rng, difficulty)
  if (difficulty === 'medio') return canDriveAlong(ctx, rng, difficulty)
  return turnAt(ctx, rng, difficulty)
}

/** Explicación de una cuadra: "va de X hacia Y", "es de doble sentido" o "es peatonal". */
function flowText(ctx: QuizContext, seg: Segment): string {
  const street = nameOf(ctx, seg.streetId)
  if (seg.flow === 'pedestrian') return `en esa cuadra ${street} es peatonal: no pasan autos`
  if (seg.flow === 'twoway') return `esa cuadra de ${street} es de doble sentido`
  return `en esa cuadra ${street} va de ${crossLabel(ctx, seg.from, seg.streetId)} hacia ${crossLabel(ctx, seg.to, seg.streetId)}`
}

const blockFlow: Generator = (ctx, rng) => {
  const seg = pick(rng, ctx.data.segments.filter((s) => s.streetId !== RING))
  // Se nombra primero una punta al azar, para que la respuesta no sea siempre "la segunda".
  const [p, q] = rng.next() < 0.5 ? [seg.from, seg.to] : [seg.to, seg.from]
  const [P, Q] = [crossLabel(ctx, p, seg.streetId), crossLabel(ctx, q, seg.streetId)]
  const options: Option[] = [
    { id: `hacia:${p}`, label: `Solo hacia ${P}` },
    { id: `hacia:${q}`, label: `Solo hacia ${Q}` },
    { id: 'doble', label: 'En los dos sentidos' },
    { id: 'peatonal', label: 'No pasan autos: es peatonal' },
  ]
  const answer = seg.flow === 'pedestrian' ? 'peatonal' : seg.flow === 'twoway' ? 'doble' : `hacia:${seg.to}`
  return {
    id: `flechas:cuadra:${seg.id}`,
    type: 'flechas',
    difficulty: 'facil',
    prompt: `En la cuadra de ${nameOf(ctx, seg.streetId)} entre ${P} y ${Q}, ¿hacia dónde van los autos?`,
    body: { mode: 'choice', options, answer },
    explanation: `${cap(flowText(ctx, seg))}.`,
    reveal: [{ kind: 'street', id: seg.streetId }, { kind: 'corner', id: seg.from }, { kind: 'corner', id: seg.to }],
    about: { streets: [seg.streetId], landmarks: [], corners: [seg.from, seg.to] },
    params: { segment: seg.id, first: p },
  }
}

const YES_NO: Option[] = [
  { id: 'si', label: 'Sí' },
  { id: 'no', label: 'No' },
]

const canDriveAlong: Generator = (ctx, rng) => {
  const s = pick(rng, ctx.data.streets.filter((x) => x.axis !== 'ring'))
  const path = streetPath(ctx, s.id)
  const blocks = 2 + randInt(rng, 2) // 2 o 3 cuadras
  if (path.length < blocks + 1) return null
  const i = randInt(rng, path.length - blocks)
  let stretch = path.slice(i, i + blocks + 1)
  if (rng.next() < 0.5) stretch = [...stretch].reverse()
  const [start, end] = [stretch[0], stretch.at(-1)!]
  // ¿Todas las cuadras dejan avanzar en esa dirección?
  const blocked = stretch.slice(0, -1).map((c, k) => ({ from: c, seg: segmentBetween(ctx, c, stretch[k + 1])! })).find(({ seg, from }) => !canDriveFrom(seg, from))
  const [A, C] = [crossLabel(ctx, start, s.id), crossLabel(ctx, end, s.id)]
  const explanation = blocked
    ? `No: ${flowText(ctx, blocked.seg)}${blocked.seg.flow === 'oneway' ? ', al revés de como querías ir' : ''}.`
    : `Sí: en esas ${blocks} cuadras ${s.name} deja avanzar de ${A} hacia ${C}.`
  return {
    id: `flechas:auto:${s.id}:${start}:${end}`,
    type: 'flechas',
    difficulty: 'medio',
    prompt: `¿Puedes ir en auto por ${s.name} desde ${A} hasta ${C}, siguiendo de frente?`,
    body: { mode: 'choice', options: YES_NO, answer: blocked ? 'no' : 'si' },
    explanation,
    reveal: [{ kind: 'street', id: s.id }, { kind: 'corner', id: start }, { kind: 'corner', id: end }],
    about: { streets: [s.id], landmarks: [], corners: [start, end] },
    params: { street: s.id, from: start, to: end },
  }
}

const turnAt: Generator = (ctx, rng) => {
  const c = pick(rng, interiorCorners(ctx))
  // Calle por la que vas (s) y calle por la que quieres doblar (x).
  const [s, x] = shuffle(rng, c.streets)
  const path = streetPath(ctx, x)
  const k = path.indexOf(c.id)
  if (k <= 0 || k >= path.length - 1) return null // x tiene que seguir hacia los dos lados
  const sides = [path[k - 1], path[k + 1]].map((n) => ({ n, ok: canDriveFrom(segmentBetween(ctx, c.id, n)!, c.id), label: crossLabel(ctx, n, x) }))
  const [X, S] = [nameOf(ctx, x), nameOf(ctx, s)]
  const options: Option[] = shuffle(rng, sides).map((side) => ({ id: `hacia:${side.n}`, label: `Solo hacia ${side.label}` }))
  options.push({ id: 'ambos', label: 'Hacia los dos lados' }, { id: 'ninguno', label: `No puedes doblar por ${X}` })
  const ok = sides.filter((side) => side.ok)
  const answer = ok.length === 2 ? 'ambos' : ok.length === 1 ? `hacia:${ok[0].n}` : 'ninguno'
  // Primero lo que no se puede (con el porqué) y después lo que sí:
  // "No puedes hacia Colón: esa cuadra de Bolívar viene de Colón hacia ti. Sí puedes hacia Gamarra."
  const why = [...sides.filter((side) => !side.ok), ...sides.filter((side) => side.ok)]
    .map((side) => {
      const seg = segmentBetween(ctx, c.id, side.n)!
      if (side.ok) return `Sí puedes hacia ${side.label}${seg.flow === 'twoway' ? ` (esa cuadra de ${X} es de doble sentido)` : ''}.`
      return seg.flow === 'pedestrian'
        ? `No puedes hacia ${side.label}: esa cuadra de ${X} es peatonal.`
        : `No puedes hacia ${side.label}: esa cuadra de ${X} viene de ${side.label} hacia ti.`
    })
    .join(' ')
  return {
    id: `flechas:doblar:${c.id}:${x}`,
    type: 'flechas',
    difficulty: 'dificil',
    prompt: `Vas en auto por ${S} y llegas a la esquina con ${X}. ¿Hacia dónde puedes doblar por ${X}?`,
    body: { mode: 'choice', options, answer },
    explanation: why,
    reveal: [{ kind: 'corner', id: c.id }, { kind: 'street', id: x }],
    about: { streets: [s, x], landmarks: [], corners: [c.id] },
    params: { corner: c.id, street: x },
  }
}
