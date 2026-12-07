import { entryOrientation } from '../perspective.ts'
import { cornersOf, crossLabel, inPhrase, nameOf, ofPlace, RING, streetById, streetPath, streetsOfAxis, joinAnd } from './facts.ts'
import { pick } from './random.ts'
import type { Generator, Question, QuizContext, Rng } from './types.ts'

// VERDADERO O FALSO: una frase sobre el mapa. La mitad de las veces es verdadera.
// - Fácil: si dos calles se cruzan; por qué calle sigues al entrar por una avenida.
// - Medio: qué calle está entre otras dos; a qué calle da la manzana de un lugar.
// - Difícil: el sentido de una cuadra; si se puede seguir de frente en auto al entrar.

type Built = { statement: string; truth: boolean; explanation: string; params: Record<string, string>; about: Question['about'] }

const interiorEnds = (ctx: QuizContext, streetId: string) => {
  const crosses = streetPath(ctx, streetId)
    .map((c) => crossLabel(ctx, c, streetId))
    .filter((name) => name !== inPhrase(nameOf(ctx, RING)))
  return `${crosses[0]} y ${crosses.at(-1)}`
}

function crosses(ctx: QuizContext, rng: Rng, wantTrue: boolean): Built | null {
  const v = pick(rng, streetsOfAxis(ctx, 'vertical'))
  const candidates = streetsOfAxis(ctx, 'horizontal').filter((h) => (cornersOf(ctx, v.id, h.id).length > 0) === wantTrue)
  if (candidates.length === 0) return null
  const h = pick(rng, candidates)
  return {
    statement: `${v.name} cruza ${h.name}.`,
    truth: wantTrue,
    explanation: wantTrue
      ? `Verdadero: se cruzan en la esquina ${v.name} × ${h.name}.`
      : `Falso: ${v.name} va entre ${interiorEnds(ctx, v.id)}, y ${h.name} entre ${interiorEnds(ctx, h.id)}; no llegan a cruzarse.`,
    params: { fact: 'cruza', a: v.id, b: h.id },
    about: { streets: [v.id, h.id], landmarks: [], corners: cornersOf(ctx, v.id, h.id) },
  }
}

function entryStreet(ctx: QuizContext, rng: Rng, wantTrue: boolean): Built | null {
  const e = pick(rng, ctx.data.entries)
  const real = streetById(ctx, e.continuationOf!)
  if (real.axis === 'ring') return null
  const others = streetsOfAxis(ctx, real.axis).filter((s) => Math.abs(s.order - real.order) === 1)
  const said = wantTrue ? real : pick(rng, others)
  return {
    statement: `Si entras por ${inPhrase(e.name)}, sigues por ${said.name}.`,
    truth: wantTrue,
    explanation: `${wantTrue ? 'Verdadero' : 'Falso'}: ${inPhrase(e.name)} llega a la Av. España y sigue como ${real.name}.`,
    params: { fact: 'entrada', entry: e.id, street: said.id },
    about: { streets: [real.id], landmarks: [], corners: [e.intersectionId] },
  }
}

function between(ctx: QuizContext, rng: Rng, wantTrue: boolean): Built | null {
  const axis = pick(rng, ['horizontal', 'vertical'] as const)
  const all = streetsOfAxis(ctx, axis)
  const i = 1 + Math.floor(rng.next() * (all.length - 2))
  const [a, mid, c] = [all[i - 1], all[i], all[i + 1]]
  const b = wantTrue ? mid : pick(rng, all.filter((s) => ![a.id, mid.id, c.id].includes(s.id)))
  return {
    statement: `${b.name} está entre ${a.name} y ${c.name}.`,
    truth: wantTrue,
    explanation: `${wantTrue ? 'Verdadero' : 'Falso'}: entre ${a.name} y ${c.name} está ${mid.name}.`,
    params: { fact: 'entre', a: a.id, b: b.id, c: c.id },
    about: { streets: [a.id, b.id, c.id], landmarks: [], corners: [] },
  }
}

function blockStreet(ctx: QuizContext, rng: Rng, wantTrue: boolean): Built | null {
  const l = pick(rng, ctx.data.landmarks)
  const inner = l.streets.filter((id) => id !== RING)
  const near = ctx.data.streets.filter((s) => s.axis !== 'ring' && !l.streets.includes(s.id) && inner.some((id) => {
    const t = streetById(ctx, id)
    return t.axis === s.axis && Math.abs(t.order - s.order) === 1
  }))
  if (!wantTrue && near.length === 0) return null
  const s = wantTrue ? streetById(ctx, pick(rng, l.streets)) : pick(rng, near)
  return {
    statement: `La manzana ${ofPlace(l.name)} da a ${inPhrase(s.name)}.`,
    truth: wantTrue,
    explanation: `${wantTrue ? 'Verdadero' : 'Falso'}: la manzana ${ofPlace(l.name)} da a ${joinAnd(l.streets.map((id) => inPhrase(nameOf(ctx, id))))}.`,
    params: { fact: 'manzana', landmark: l.id, street: s.id },
    about: { streets: [s.id], landmarks: [l.id], corners: [] },
  }
}

function blockFlow(ctx: QuizContext, rng: Rng, wantTrue: boolean): Built | null {
  const seg = pick(rng, ctx.data.segments.filter((s) => s.streetId !== RING && s.flow === 'oneway'))
  const [from, to] = wantTrue ? [seg.from, seg.to] : [seg.to, seg.from]
  const S = nameOf(ctx, seg.streetId)
  const [A, B] = [crossLabel(ctx, from, seg.streetId), crossLabel(ctx, to, seg.streetId)]
  return {
    statement: `En la cuadra de ${S} entre ${A} y ${B}, los autos van de ${A} hacia ${B}.`,
    truth: wantTrue,
    explanation: `${wantTrue ? 'Verdadero' : 'Falso'}: en esa cuadra ${S} va de ${crossLabel(ctx, seg.from, seg.streetId)} hacia ${crossLabel(ctx, seg.to, seg.streetId)}.`,
    params: { fact: 'sentido', segment: seg.id, from },
    about: { streets: [seg.streetId], landmarks: [], corners: [seg.from, seg.to] },
  }
}

function entryDrive(ctx: QuizContext, rng: Rng, wantTrue: boolean): Built | null {
  // Solo entradas donde la respuesta es clara: o se puede toda la calle, o ni una cuadra.
  const candidates = ctx.data.entries.filter((e) => {
    const drive = entryOrientation(e.id, ctx.data, ctx.model)?.canDrive
    return wantTrue ? drive === 'yes' : drive === 'no'
  })
  if (candidates.length === 0) return null
  const e = pick(rng, candidates)
  const o = entryOrientation(e.id, ctx.data, ctx.model)!
  return {
    statement: `Entrando en auto por ${inPhrase(e.name)}, puedes seguir de frente por ${o.streetName}.`,
    truth: wantTrue,
    explanation: `${wantTrue ? 'Verdadero' : 'Falso'}. ${o.sentences.at(-1)}`,
    params: { fact: 'entrar-en-auto', entry: e.id },
    about: { streets: [o.streetId], landmarks: [], corners: [e.intersectionId] },
  }
}

const FAMILIES = {
  facil: [crosses, entryStreet],
  medio: [between, blockStreet],
  dificil: [blockFlow, entryDrive],
} as const

export const trueFalse: Generator = (ctx, rng, difficulty) => {
  const wantTrue = rng.next() < 0.5
  const built = pick(rng, FAMILIES[difficulty])(ctx, rng, wantTrue)
  if (!built) return null
  return {
    id: `vf:${Object.values(built.params).join(':')}`,
    type: 'verdadero-falso',
    difficulty,
    prompt: built.statement,
    body: { mode: 'truefalse', answer: built.truth },
    explanation: built.explanation,
    reveal: [...built.about.streets.map((id) => ({ kind: 'street' as const, id })), ...built.about.landmarks.map((id) => ({ kind: 'landmark' as const, id }))],
    about: built.about,
    params: built.params,
  }
}
