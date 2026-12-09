import { ahead, blockSide, LEFT_HINT, capitalize, entryFrame, inPhrase, landmarkAt, lateral, leftIsLower, nameOf, placeInPhrase, streetsOfAxis } from './facts.ts'
import { canEnterByCar, portalType } from '../portalType.ts'
import { pick, sample, shuffle } from './random.ts'
import type { Generator, Option, Question, QuizContext } from './types.ts'

// BRÚJULA: izquierda y derecha desde una perspectiva (entrando por una avenida).
// El mapa gira como si entraras caminando hacia el centro.
// - Fácil: "Entras en auto por la Av. Perú (es una entrada)… ¿La Catedral te queda a la izquierda o a la derecha?"
//   Si la portada es una salida, se entra a pie: "Entras a pie por la Av. Mansiche (es una salida…)"
// - Medio: "Entras por la Av. Perú. ¿Cuál es la calle paralela de tu derecha?"
// - Difícil: "Entras por la Av. Perú. ¿Cuál de estos lugares te queda a la izquierda?" (uno solo)

/** Un lugar está claramente de un lado si queda a más de 40 m de tu línea y delante de ti. */
const CLEAR = 40

/**
 * Lugares que quedan claramente a un lado. Se exigen DOS cosas que tienen que coincidir:
 * la geometría (a más de 40 m de la línea de tu calle, y delante de ti) y el lado de su
 * manzana según los datos. Si no coinciden, el lugar no se usa en la pregunta.
 */
function placesAround(ctx: QuizContext, entryId: string) {
  const frame = entryFrame(ctx, entryId)
  const entry = ctx.data.entries.find((e) => e.id === entryId)!
  const lowerIsLeft = leftIsLower(entry.side)
  return ctx.data.landmarks
    .filter((l) => l.category !== 'walk')
    .map((l) => ({ l, side: lateral(frame, landmarkAt(ctx, l.id)), front: ahead(frame, landmarkAt(ctx, l.id)), block: blockSide(ctx, l.id, frame.streetId) }))
    .filter((x) => Math.abs(x.side) > CLEAR && x.front > 0 && x.block !== null)
    .filter((x) => (x.side < 0) === (x.block === 'lower' ? lowerIsLeft : !lowerIsLeft))
}

const SIDE_OPTIONS: Option[] = [
  { id: 'izquierda', label: 'A la izquierda' },
  { id: 'derecha', label: 'A la derecha' },
]

export const compass: Generator = (ctx, rng, difficulty): Question | null => {
  const entry = pick(rng, ctx.data.entries)
  const frame = entryFrame(ctx, entry.id)
  const E = inPhrase(entry.name)
  const S = nameOf(ctx, frame.streetId)
  // Mientras respondes, el mapa (girado como si entraras) no muestra nombres ni íconos:
  // si los mostrara, bastaría mirar de qué lado quedan.
  const map = { perspective: `entry:${entry.id}` as const, names: false, places: false, fixedView: true }
  // Si la portada es una salida, en auto no se puede entrar: entras a pie (Fase 4, Ajustes).
  const type = portalType(entry, ctx.data.segments)
  const intro = canEnterByCar(type)
    ? `Entras en auto por ${E} (${type === 'doble' ? 'es de doble sentido' : 'es una entrada'}) y sigues por ${S} hacia el centro.`
    : `Entras a pie por ${E} (es una salida: en auto no se puede entrar) y sigues por ${S} hacia el centro.`
  // Qué es "a tu izquierda" se explica UNA vez, junto al enunciado (no en cada frase).
  const hint = LEFT_HINT(S)

  if (difficulty === 'facil') {
    // Preferimos los lugares principales: son los que más se usan para orientarse.
    const around = placesAround(ctx, entry.id)
    const major = around.filter((x) => x.l.major)
    const x = pick(rng, major.length ? major : around)
    if (!x) return null
    const side = x.side > 0 ? 'derecha' : 'izquierda'
    return {
      id: `brujula:lado:${entry.id}:${x.l.id}`,
      type: 'brujula',
      difficulty,
      prompt: `${intro} ¿${capitalize(placeInPhrase(x.l.name))} te queda a la izquierda o a la derecha?`,
      body: { mode: 'choice', options: SIDE_OPTIONS, answer: side },
      explanation: `Entrando por ${E}, ${placeInPhrase(x.l.name)} queda a tu ${side}.`,
      reveal: [{ kind: 'landmark', id: x.l.id }, { kind: 'entry', id: entry.id }],
      map,
      hint,
      about: { streets: [frame.streetId], landmarks: [x.l.id], corners: [entry.intersectionId] },
      params: { entry: entry.id, landmark: x.l.id },
    }
  }

  if (difficulty === 'medio') {
    // Las paralelas vecinas de tu calle: la de número de orden menor y la de mayor.
    const own = ctx.data.streets.find((s) => s.id === frame.streetId)!
    if (own.axis === 'ring') return null
    const parallels = streetsOfAxis(ctx, own.axis)
    const lower = parallels.find((s) => s.order === own.order - 1)
    const higher = parallels.find((s) => s.order === own.order + 1)
    const lowerIsLeft = leftIsLower(entry.side)
    const [leftStreet, rightStreet] = lowerIsLeft ? [lower, higher] : [higher, lower]
    const side = pick(rng, (['izquierda', 'derecha'] as const).filter((x) => (x === 'izquierda' ? leftStreet : rightStreet)))
    if (!side) return null
    const answer = side === 'izquierda' ? leftStreet! : rightStreet!
    const distractors = sample(rng, parallels.filter((s) => s.id !== answer.id && s.id !== own.id), 3)
    return {
      id: `brujula:paralela:${entry.id}:${side}`,
      type: 'brujula',
      difficulty,
      prompt: `${intro} ¿Cuál es la calle paralela de tu ${side}?`,
      body: { mode: 'choice', options: shuffle(rng, [answer, ...distractors]).map((s) => ({ id: s.id, label: s.name })), answer: answer.id },
      explanation: `Desde ${E} sigues por ${S}: ${[leftStreet && `a tu izquierda va ${leftStreet.name}`, rightStreet && `a tu derecha va ${rightStreet.name}`].filter(Boolean).join(' y ')}.`,
      reveal: [{ kind: 'street', id: answer.id }, { kind: 'entry', id: entry.id }],
      map,
      hint,
      about: { streets: [frame.streetId, answer.id], landmarks: [], corners: [entry.intersectionId] },
      params: { entry: entry.id, side, street: answer.id },
    }
  }

  // Difícil: uno solo de los cuatro lugares queda del lado pedido.
  const side = pick(rng, ['izquierda', 'derecha'] as const)
  const around = placesAround(ctx, entry.id)
  const onSide = around.filter((x) => (x.side > 0) === (side === 'derecha'))
  const otherSide = around.filter((x) => (x.side > 0) !== (side === 'derecha'))
  if (onSide.length === 0 || otherSide.length < 3) return null
  const answer = pick(rng, onSide)
  const options = shuffle(rng, [answer, ...sample(rng, otherSide, 3)]).map((x) => ({ id: x.l.id, label: x.l.name }))
  const otherWord = side === 'izquierda' ? 'derecha' : 'izquierda'
  return {
    id: `brujula:cual:${entry.id}:${side}:${answer.l.id}`,
    type: 'brujula',
    difficulty,
    prompt: `${intro} ¿Cuál de estos lugares te queda a la ${side}?`,
    body: { mode: 'choice', options, answer: answer.l.id },
    explanation: `${capitalize(placeInPhrase(answer.l.name))} queda a tu ${side}; los otros tres, a tu ${otherWord}.`,
    reveal: options.map((o) => ({ kind: 'landmark' as const, id: o.id })),
    map,
    hint,
    about: { streets: [frame.streetId], landmarks: options.map((o) => o.id), corners: [entry.intersectionId] },
    params: { entry: entry.id, side, landmark: answer.l.id },
  }
}
