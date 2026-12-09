import { entryOrientation } from '../perspective.ts'
import { canEnterByCar, firstBlock, portalType } from '../portalType.ts'
import { cornersOf, crossLabel, inPhrase, nameOf, ofPlace, RING, streetById, streetPath, streetsOfAxis, joinAnd } from './facts.ts'
import { pick } from './random.ts'
import type { Generator, Question, QuizContext, Rng } from './types.ts'

// VERDADERO O FALSO: una frase sobre el mapa. La mitad de las veces es verdadera.
// - Fácil: si dos calles se cruzan; por qué calle sigues al entrar por una avenida; si la
//   Av. España es de doble sentido; si por una portada se puede entrar en auto (entrada o salida).
// - Medio: qué calle está entre otras dos; a qué calle da la manzana de un lugar; de dónde a
//   dónde va el Paseo Peatonal Pizarro.
// - Difícil: el sentido de una cuadra; si al entrar en auto se puede cruzar todo el centro de frente.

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

/** La Av. España: de doble sentido en todas sus cuadras (se comprueba con los datos). */
function ringFlow(ctx: QuizContext, rng: Rng, wantTrue: boolean): Built | null {
  const ring = ctx.data.segments.filter((s) => s.streetId === RING)
  const twoway = ring.every((s) => s.flow === 'twoway')
  const claim = rng.next() < 0.5 ? 'doble' : 'uno'
  const truth = (claim === 'doble') === twoway
  if (truth !== wantTrue) return null
  return {
    statement: claim === 'doble'
      ? 'La Av. España es de doble sentido: los autos la recorren en las dos direcciones.'
      : 'La Av. España tiene un solo sentido, como casi todas las calles de adentro.',
    truth,
    explanation: twoway
      ? `${truth ? 'Verdadero' : 'Falso'}: la Av. España es de doble sentido en todas sus cuadras; por eso tiene dos calzadas, una para cada dirección.`
      : `${truth ? 'Verdadero' : 'Falso'}: la Av. España no es de doble sentido en todas sus cuadras.`,
    params: { fact: 'espana-sentido', claim },
    about: { streets: [RING], landmarks: [], corners: [] },
  }
}

/** El Paseo Peatonal Pizarro: de qué calle a qué calle va (a veces se corre un extremo una cuadra). */
function walkEnds(ctx: QuizContext, rng: Rng, wantTrue: boolean): Built | null {
  const walk = ctx.data.landmarks.find((l) => l.category === 'walk')
  const path = walk && ctx.model.landmarks.find((l) => l.id === walk.id)?.path
  if (!walk || !path) return null
  const [own, ...cross] = walk.streets
  const axis = streetById(ctx, cross[0]).axis
  if (axis === 'ring') return null
  const ordered = streetsOfAxis(ctx, axis)
  const [first, last] = [streetById(ctx, cross[0]), streetById(ctx, cross.at(-1)!)]
  let [a, b] = [first, last]
  if (!wantTrue) {
    // Se corre UN extremo una cuadra (hacia adentro o hacia afuera).
    const moveFirst = rng.next() < 0.5
    const base = moveFirst ? first : last
    const options = ordered.filter((s) => Math.abs(s.order - base.order) === 1 && s.id !== (moveFirst ? last : first).id)
    if (options.length === 0) return null
    const other = pick(rng, options)
    ;[a, b] = moveFirst ? [other, last] : [first, other]
  }
  return {
    statement: `${walk.name} va de ${a.name} a ${b.name}.`,
    truth: wantTrue,
    explanation: `${wantTrue ? 'Verdadero' : 'Falso'}: el tramo peatonal de ${nameOf(ctx, own)} va de ${first.name} a ${last.name}; las calles que lo cruzan sí tienen autos.`,
    params: { fact: 'paseo', a: a.id, b: b.id },
    about: { streets: [own, a.id, b.id], landmarks: [walk.id], corners: [] },
  }
}

function blockStreet(ctx: QuizContext, rng: Rng, wantTrue: boolean): Built | null {
  const l = pick(rng, ctx.data.landmarks.filter((x) => x.category !== 'walk'))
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

/** ¿Por esta portada se puede entrar en auto al centro? (Entrada o doble: sí; salida: no.) */
function carEntry(ctx: QuizContext, rng: Rng, wantTrue: boolean): Built | null {
  const candidates = ctx.data.entries.filter((e) => canEnterByCar(portalType(e, ctx.data.segments)) === wantTrue)
  if (candidates.length === 0) return null
  const e = pick(rng, candidates)
  const type = portalType(e, ctx.data.segments)
  const S = nameOf(ctx, e.continuationOf!)
  const seg = firstBlock(e, ctx.data.segments)!
  const why =
    type === 'salida'
      ? `es una salida: ${S} va hacia la Av. España, así que por ahí los autos salen del centro (a pie sí se entra).`
      : type === 'doble'
        ? `la primera cuadra de ${S} es de doble sentido: por ahí los autos entran y salen.`
        : `es una entrada: ${S} se aleja de la Av. España, así que por ahí los autos entran al centro.`
  return {
    statement: `Por ${inPhrase(e.name)} se puede entrar en auto al centro.`,
    truth: wantTrue,
    explanation: `${wantTrue ? 'Verdadero' : 'Falso'}: ${inPhrase(e.name)} ${why}`,
    params: { fact: 'portal-auto', entry: e.id },
    about: { streets: [e.continuationOf!], landmarks: [], corners: [seg.from, seg.to] },
  }
}

function entryDrive(ctx: QuizContext, rng: Rng, wantTrue: boolean): Built | null {
  // Solo portadas por donde SÍ se entra en auto: ¿se puede cruzar todo el centro de frente
  // (verdadero) o solo un tramo (falso: Larco hasta Orbegoso, Vera Enríquez hasta Zepita)?
  const candidates = ctx.data.entries.filter((e) => {
    const drive = entryOrientation(e.id, ctx.data, ctx.model)?.canDrive
    return wantTrue ? drive === 'yes' : drive === 'partial'
  })
  if (candidates.length === 0) return null
  const e = pick(rng, candidates)
  const o = entryOrientation(e.id, ctx.data, ctx.model)!
  return {
    statement: `Entrando en auto por ${inPhrase(e.name)}, puedes seguir de frente por ${o.streetName} hasta cruzar todo el centro.`,
    truth: wantTrue,
    explanation: `${wantTrue ? 'Verdadero' : 'Falso'}. ${o.sentences.at(-1)}`,
    params: { fact: 'entrar-en-auto', entry: e.id },
    about: { streets: [o.streetId], landmarks: [], corners: [e.intersectionId] },
  }
}

const FAMILIES = {
  facil: [crosses, entryStreet, ringFlow, carEntry],
  medio: [between, blockStreet, walkEnds],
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
