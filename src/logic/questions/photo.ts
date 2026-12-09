import { descriptions } from '../../data/descriptions.ts'
import type { Landmark, LandmarkCategory } from '../../data/types.ts'
import { blockSentence } from '../describe.ts'
import { placePhoto, PHOTO_IN_DOUBT } from '../placePhotos.ts'
import { capitalize, landmarkBlock, placeInPhrase, quizPerspective } from './facts.ts'
import { pick, sample, shuffle } from './random.ts'
import type { Generator, QuizContext } from './types.ts'

// RECONÓCELO POR LA FOTO (Fase 5, Paso B, punto 9): ves la foto de un lugar, sin su nombre.
// Solo entran lugares con foto (src/data/photos.ts); su crédito va debajo de la foto.
// - Fácil: eliges su nombre entre 4 lugares del mismo tipo (4 iglesias, 4 casonas…).
// - Medio: eliges entre qué calles está su manzana (4 manzanas distintas).
// - Difícil: tocas su manzana en el mapa (sin íconos).

/**
 * Tipos "parecidos", para completar las 4 opciones cuando no hay 4 del mismo tipo
 * (por ejemplo: 3 plazas + el paseo peatonal; 1 universidad + colegios).
 */
const FAMILY: Partial<Record<LandmarkCategory, LandmarkCategory[]>> = {
  square: ['walk'],
  walk: ['square'],
  government: ['justice'],
  justice: ['government'],
  university: ['school'],
  school: ['university'],
  culture: ['museum'],
  museum: ['culture'],
}

/** Lugares que pueden salir en la pregunta: con foto y sin dudas sobre ella. */
export const photoPlaces = (ctx: QuizContext): Landmark[] =>
  ctx.data.landmarks.filter((l) => placePhoto(l.id, l) && !PHOTO_IN_DOUBT.has(l.id))

/** Opciones falsas del mismo tipo (y, si faltan, de un tipo parecido). */
export function sameKind(ctx: QuizContext, target: Landmark, rng: Parameters<Generator>[1]): Landmark[] | null {
  const others = ctx.data.landmarks.filter((l) => l.id !== target.id)
  const same = shuffle(rng, others.filter((l) => l.category === target.category))
  const close = shuffle(rng, others.filter((l) => (FAMILY[target.category] ?? []).includes(l.category)))
  const picked = [...same, ...close].slice(0, 3)
  return picked.length === 3 ? picked : null
}

const blockLabel = (ctx: QuizContext, l: Landmark) => blockSentence(l.streets, ctx.data.streets).replace(/\.$/, '')
const lowerFirst = (s: string) => s[0].toLowerCase() + s.slice(1)

/** "Es la Catedral de Trujillo. Fíjate en esto: fachada amarilla…" */
function explain(ctx: QuizContext, l: Landmark, withBlock: boolean): string {
  const recognize = descriptions[l.id]?.recognize
  return [
    `Es ${placeInPhrase(l.name)}.`,
    recognize ? `Fíjate en esto: ${lowerFirst(recognize)}` : '',
    withBlock ? `Su manzana: ${lowerFirst(blockSentence(l.streets, ctx.data.streets))}` : '',
  ].filter(Boolean).join(' ')
}

export const photo: Generator = (ctx, rng, difficulty) => {
  // El paseo peatonal es una calle: entra en fácil, pero no tiene una manzana propia.
  const pool = photoPlaces(ctx).filter((l) => difficulty === 'facil' || l.category !== 'walk')
  if (!pool.length) return null
  const target = pick(rng, pool)
  const base = { type: 'foto' as const, difficulty, photo: target.id, about: { streets: target.streets, landmarks: [target.id], corners: [] }, params: { landmark: target.id } }

  if (difficulty === 'facil') {
    const others = sameKind(ctx, target, rng)
    if (!others) return null
    return {
      ...base,
      id: `foto:nombre:${target.id}`,
      prompt: '¿Qué lugar es el de la foto?',
      body: { mode: 'choice', options: shuffle(rng, [target, ...others]).map((l) => ({ id: l.id, label: l.name })), answer: target.id },
      explanation: explain(ctx, target, false),
      reveal: [{ kind: 'landmark', id: target.id }],
    }
  }

  if (difficulty === 'medio') {
    // Manzanas distintas: primero de lugares del mismo tipo, luego de cualquiera.
    const label = blockLabel(ctx, target)
    const seen = new Set([label])
    const options = [{ id: target.id, label }]
    const candidates = [
      ...shuffle(rng, ctx.data.landmarks.filter((l) => l.category === target.category)),
      ...sample(rng, ctx.data.landmarks, ctx.data.landmarks.length),
    ]
    for (const l of candidates) {
      if (options.length === 4) break
      if (l.category === 'walk') continue
      const text = blockLabel(ctx, l)
      if (seen.has(text)) continue
      seen.add(text)
      options.push({ id: l.id, label: text })
    }
    if (options.length !== 4) return null
    return {
      ...base,
      id: `foto:entre:${target.id}`,
      prompt: '¿Entre qué calles está el lugar de la foto?',
      body: { mode: 'choice', options: shuffle(rng, options), answer: target.id },
      explanation: explain(ctx, target, true),
      reveal: [{ kind: 'landmark', id: target.id }],
    }
  }

  const block = landmarkBlock(ctx, target.id)
  if (!block) return null
  return {
    ...base,
    id: `foto:manzana:${target.id}`,
    prompt: 'Toca en el mapa la manzana del lugar de la foto.',
    body: { mode: 'map', accept: 'block', answer: { kind: 'block', id: block } },
    explanation: capitalize(explain(ctx, target, true)),
    reveal: [{ kind: 'block', id: block }, { kind: 'landmark', id: target.id }],
    // Con los íconos prendidos bastaría buscar el ícono de su tipo.
    map: { perspective: quizPerspective(ctx, rng), names: true, places: false },
  }
}
