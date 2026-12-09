import { arrows } from './arrows.ts'
import { compass } from './compass.ts'
import { crossings } from './crossings.ts'
import { detective } from './detective.ts'
import { ladder } from './ladder.ts'
import { locate } from './locate.ts'
import { photo } from './photo.ts'
import { createRng, shuffle } from './random.ts'
import { trueFalse } from './trueFalse.ts'
import { QUESTION_TYPES, type Answer, type Difficulty, type Generator, type Question, type QuestionType, type QuizContext, type Rng } from './types.ts'
import { whoAmI } from './whoAmI.ts'

// Motor de preguntas: elige generadores, arma rondas de 10 y corrige respuestas.

export const GENERATORS: Record<QuestionType, Generator> = {
  escalera: ladder,
  cruces: crossings,
  flechas: arrows,
  'quien-soy': whoAmI,
  'verdadero-falso': trueFalse,
  detective,
  brujula: compass,
  ubicalo: locate,
  foto: photo,
}

/**
 * Una pregunta de un tipo y dificultad. Un sorteo puede no servir (por ejemplo, un
 * lugar que no se distingue de su vecino): entonces se sortea de nuevo.
 */
export function generate(ctx: QuizContext, rng: Rng, type: QuestionType, difficulty: Difficulty, avoid: Set<string> = new Set()): Question | null {
  for (let tries = 0; tries < 200; tries++) {
    const q = GENERATORS[type](ctx, rng, difficulty)
    if (q && !avoid.has(q.id)) return q
  }
  return null
}

/** Nivel de una ronda: una sola dificultad o "mezcla" (de fácil a difícil). */
export type SessionLevel = Difficulty | 'mezcla'

export const LEVEL_LABELS: Record<SessionLevel, string> = { facil: 'Fácil', medio: 'Medio', dificil: 'Difícil', mezcla: 'Mezcla' }

export const SESSION_SIZE = 10

/** Dificultad de cada una de las 10 preguntas según el nivel. */
export const SESSION_MIX: Record<SessionLevel, Difficulty[]> = {
  facil: Array(SESSION_SIZE).fill('facil'),
  medio: Array(SESSION_SIZE).fill('medio'),
  dificil: Array(SESSION_SIZE).fill('dificil'),
  mezcla: ['facil', 'facil', 'facil', 'medio', 'medio', 'medio', 'medio', 'dificil', 'dificil', 'dificil'],
}

/** Qué se practica: una ronda mezclada (todos los tipos) o un solo tipo. */
export interface SessionConfig {
  type: QuestionType | 'mezcla'
  level: SessionLevel
}

/**
 * Una ronda de 10 preguntas. Mezclada: los 9 tipos aparecen al menos una vez (y 1 se
 * repite). De un tipo: 10 de ese tipo. Nunca se repite una pregunta, y en "mezcla" van
 * de más fácil a más difícil.
 */
export function buildSession(ctx: QuizContext, seed: number, config: SessionConfig = { type: 'mezcla', level: 'mezcla' }): Question[] {
  const rng = createRng(seed)
  const types: QuestionType[] =
    config.type === 'mezcla'
      ? [...shuffle(rng, QUESTION_TYPES), ...shuffle(rng, QUESTION_TYPES).slice(0, SESSION_SIZE - QUESTION_TYPES.length)]
      : Array(SESSION_SIZE).fill(config.type)
  const questions: Question[] = []
  const used = new Set<string>()
  SESSION_MIX[config.level].forEach((difficulty, i) => {
    const q = generate(ctx, rng, types[i], difficulty, used)
    if (q) {
      used.add(q.id)
      questions.push(q)
    }
  })
  return questions
}

/**
 * Puntos de una respuesta: 1 si es correcta. En Detective, además, 1 punto extra por
 * cada pista que no necesitaste ver (con 4 pistas, acertar viendo 2 da 1 + 2 = 3).
 */
export function questionPoints(q: Question, correct: boolean, cluesSeen?: number): number {
  if (!correct) return 0
  if (!q.clues) return 1
  const seen = Math.min(Math.max(cluesSeen ?? q.clues.length, 1), q.clues.length)
  return 1 + (q.clues.length - seen)
}

/** ¿La respuesta es correcta? */
export function isCorrect(q: Question, answer: Answer): boolean {
  const body = q.body
  switch (body.mode) {
    case 'choice':
      return answer === body.answer
    case 'truefalse':
      return answer === body.answer
    case 'order':
      return Array.isArray(answer) && answer.length === body.answer.length && answer.every((id, i) => id === body.answer[i])
    case 'map':
      return typeof answer === 'object' && !Array.isArray(answer) && answer.kind === body.answer.kind && answer.id === body.answer.id
  }
}
